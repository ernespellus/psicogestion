/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  MessageSquare,
  Calendar as CalendarIcon,
  Clock,
  Link as LinkIcon,
  Mic,
  Mail,
  AlertCircle,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  Trash2,
  ShieldAlert,
  Sparkles,
  Pencil,
  UserX,
  Repeat,
  LayoutGrid,
  Rows3,
  FileText,
  CalendarPlus,
  ArrowUpCircle,
  ClipboardList,
  Play,
  Copy,
  Users,
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { Appointment, Patient, SessionNote } from "../types";
import { findAppointmentConflict, conflictMessage, analyzePatientTendencies, calculateAdherence, findPullForwardCandidates, PatientTendency } from "../utils/scheduling";
import { createInvoiceForCompletedAppointment, toISODateLocal } from "../utils/billing";
import { sendAppointmentReminder, ReminderChannel } from "../lib/notifications";
import { encryptText } from "../utils/crypto";
import { downloadAppointmentICS } from "../utils/ics";
import VoiceSchedulerAssistant from "./VoiceSchedulerAssistant";
import MiniMonthCalendar from "./MiniMonthCalendar";
import SessionBriefing from "./SessionBriefing";
import SessionTimer from "./SessionTimer";
import WaitlistManager from "./WaitlistManager";

interface ProfessionalAgendaProps {
  cryptoKey: CryptoKey | null;
}

const STATUS_LABEL: Record<Appointment["status"], string> = {
  scheduled: "Programada",
  in_progress: "En curso",
  completed: "Realizada",
  canceled: "Cancelada",
  no_show: "No presentado",
};

// Suma días a una fecha sin mutar el original.
function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Lunes de la semana que contiene la fecha dada.
function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=domingo
  const diff = day === 0 ? -6 : 1 - day; // retrocede hasta el lunes
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

const WEEKDAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export default function ProfessionalAgenda({ cryptoKey }: ProfessionalAgendaProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<"day" | "week" | "waitlist">("day");
  const [now, setNow] = useState(new Date());

  // Ajustes de la consulta: horario laboral y duración por defecto.
  const settings = localDB.getSettings();
  const dayStart = settings.workDayStartHour ?? 9;
  const dayEnd = settings.workDayEndHour ?? 20;
  const workDays = settings.workDays ?? [1, 2, 3, 4, 5];
  const HOURS = useMemo(() => Array.from({ length: Math.max(1, dayEnd - dayStart) }, (_, i) => i + dayStart), [dayStart, dayEnd]);

  // Estados del modal de creación.
  const [showModal, setShowModal] = useState(false);
  const [showVoiceAssistant, setShowVoiceAssistant] = useState(false);
  const [selectedTime, setSelectedTime] = useState("10:00");
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(settings.sessionDurationMin || 50);
  const [notes, setNotes] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyWhatsApp, setNotifyWhatsApp] = useState(true);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [createdAppointment, setCreatedAppointment] = useState<Appointment | null>(null);
  const [suggestion, setSuggestion] = useState<PatientTendency | null>(null);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatWeeks, setRepeatWeeks] = useState(4);
  const [recurrenceSkipped, setRecurrenceSkipped] = useState<string[]>([]);

  // Estado del modal de edición/reprogramación.
  const [editingApp, setEditingApp] = useState<Appointment | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editDuration, setEditDuration] = useState(50);
  const [editNotes, setEditNotes] = useState("");
  const [editConflictError, setEditConflictError] = useState<string | null>(null);

  // Modal posterior a completar una cita: nota clínica rápida + siguiente sesión.
  const [postComplete, setPostComplete] = useState<{ app: Appointment; invoiceMsg: string | null; tendency: PatientTendency | null } | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteScore, setNoteScore] = useState(5);
  const [noteTags, setNoteTags] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  // Envío real de recordatorios (respeta consentimiento vía backend).
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [reminderMsg, setReminderMsg] = useState<{ id: string; text: string; ok: boolean } | null>(null);

  // Drag & drop para reprogramar citas arrastrándolas a otro hueco.
  const [dragAppId, setDragAppId] = useState<string | null>(null);
  const [agendaMsg, setAgendaMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // Hueco liberado al cancelar: sugerencia de pacientes que podrían adelantarse.
  const [freedSlot, setFreedSlot] = useState<{ app: Appointment; candidates: Appointment[] } | null>(null);

  // Briefing pre-sesión (PSI-29): paciente para el que se está mostrando el modal "Preparar sesión".
  const [briefingPatientId, setBriefingPatientId] = useState<string | null>(null);

  // Sesión activa con temporizador (PSI-31): cita en curso + marca de tiempo de inicio.
  const [activeSession, setActiveSession] = useState<{ app: Appointment; startMs: number } | null>(null);

  // Notificación 5-min: solo se muestra una vez por sesión.
  const [fiveMinWarningShown, setFiveMinWarningShown] = useState(false);

  // El aviso general de agenda desaparece solo a los pocos segundos.
  useEffect(() => {
    if (!agendaMsg) return;
    const t = setTimeout(() => setAgendaMsg(null), 5000);
    return () => clearTimeout(t);
  }, [agendaMsg]);

  useEffect(() => {
    loadData();
  }, []);

  // Refresca la línea de "ahora" cada minuto.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  // Sugerencia predictiva del próximo hueco según el historial del paciente.
  useEffect(() => {
    setSuggestion(selectedPatientId ? analyzePatientTendencies(selectedPatientId, appointments) : null);
  }, [selectedPatientId, appointments]);

  const loadData = () => {
    setAppointments(localDB.getAppointments());
    setPatients(localDB.getPatients());
  };

  const dateString = toISODateLocal(selectedDate);
  const todaysAppointments = appointments.filter(a => a.date === dateString);
  const selectedPatient = patients.find(p => p.id === selectedPatientId);
  const isToday = dateString === toISODateLocal(new Date());

  // Citas que ocupan agenda (no canceladas/realizadas/no presentadas), para el bloqueo de huecos.
  const isSlotOccupying = (a: Appointment) => a.status === "scheduled" || a.status === "in_progress";
  const activeToday = todaysAppointments.filter(isSlotOccupying);

  // ¿Está el tramo [hour:00, hour+1:00) cubierto por una cita activa que empezó antes?
  const isHourCoveredOn = (dayApps: Appointment[], hour: number): boolean => {
    const slotStart = hour * 60;
    const slotEnd = slotStart + 60;
    return dayApps.filter(isSlotOccupying).some(a => {
      const [h, m] = a.time.split(":").map(Number);
      if (Number.isNaN(h) || Number.isNaN(m)) return false;
      const start = h * 60 + m;
      const end = start + (a.durationMinutes || 0);
      return start < slotEnd && slotStart < end;
    });
  };
  const isHourCovered = (hour: number) => isHourCoveredOn(activeToday, hour);

  // Recalcula y persiste la adherencia del paciente tras cerrar una cita.
  const refreshAdherence = (patientId: string, allApps: Appointment[]) => {
    const adherence = calculateAdherence(patientId, allApps);
    if (!adherence) return;
    const patient = localDB.getPatients().find(p => p.id === patientId);
    if (patient && !patient.adherenceManual && patient.adherence !== adherence) {
      localDB.savePatient({ ...patient, adherence });
    }
  };

  const resetModal = () => {
    setShowModal(false);
    setShowVoiceAssistant(false);
    setCreatedAppointment(null);
    setConflictError(null);
    setSelectedPatientId("");
    setDurationMinutes(settings.sessionDurationMin || 50);
    setNotes("");
    setNotifyEmail(true);
    setNotifyWhatsApp(true);
    setRepeatWeekly(false);
    setRepeatWeeks(4);
    setRecurrenceSkipped([]);
  };

  const openSlot = (dateForSlot: Date, timeString: string) => {
    setSelectedDate(dateForSlot);
    setSelectedTime(timeString);
    setCreatedAppointment(null);
    setConflictError(null);
    setShowModal(true);
  };

  const handleCreateAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !selectedTime) return;

    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;

    const recurrenceId = repeatWeekly ? `rec-${Date.now()}` : undefined;
    const occurrences = repeatWeekly ? Math.max(1, Math.min(24, repeatWeeks)) : 1;

    let workingSet = localDB.getAppointments();
    const created: Appointment[] = [];
    const skipped: string[] = [];

    for (let i = 0; i < occurrences; i++) {
      const occDate = toISODateLocal(addDays(new Date(`${dateString}T00:00:00`), i * 7));
      const candidate: Appointment = {
        id: `app-${Date.now()}-${i}`,
        patientId: selectedPatientId,
        patientName: patient.name,
        date: occDate,
        time: selectedTime,
        durationMinutes: Number(durationMinutes),
        status: "scheduled",
        notificationSent: false,
        patientNotificationEmail: notifyEmail,
        patientNotificationWhatsApp: notifyWhatsApp,
        notes,
        recurrenceId,
      };

      const conflict = findAppointmentConflict(candidate, workingSet);
      if (conflict) {
        if (i === 0) {
          setConflictError(conflictMessage(conflict));
          return; // la primera ocurrencia debe poder agendarse siempre
        }
        skipped.push(`${new Date(occDate).toLocaleDateString("es-ES")} (${conflictMessage(conflict)})`);
        continue;
      }

      localDB.saveAppointment(candidate);
      workingSet = [...workingSet, candidate];
      created.push(candidate);
    }

    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "cita_agendada",
      details: recurrenceId
        ? `Serie de ${created.length} citas semanales agendada desde ${dateString} a las ${selectedTime} (${durationMinutes} min).`
        : `Cita agendada para el ${dateString} a las ${selectedTime} (${durationMinutes} min) desde la Agenda Clínica.`,
    });

    setCreatedAppointment(created[0]);
    setRecurrenceSkipped(skipped);
    setConflictError(null);
    loadData();
  };

  /** Marca una cita como "in_progress" e inicia el temporizador (PSI-31). */
  const handleStartSession = (app: Appointment) => {
    const updated: Appointment = { ...app, status: "in_progress" };
    localDB.saveAppointment(updated);
    setActiveSession({ app: updated, startMs: Date.now() });
    setFiveMinWarningShown(false);
    loadData();
    setAgendaMsg({ text: `Sesión con ${app.patientName} iniciada — ${app.durationMinutes} min.`, ok: true });
  };

  const handleUpdateStatus = (app: Appointment, status: "completed" | "canceled" | "no_show" | "in_progress") => {
    // Si se marca como completed/canceled/no_show una sesión que estaba en curso, limpiar el timer
    if (activeSession?.app.id === app.id) {
      setActiveSession(null);
      setFiveMinWarningShown(false);
    }
    localDB.saveAppointment({ ...app, status });
    const freshApps = localDB.getAppointments();

    if (status === "completed") {
      const invoice = createInvoiceForCompletedAppointment(app);
      const tendency = analyzePatientTendencies(app.patientId, freshApps);
      refreshAdherence(app.patientId, freshApps);
      setNoteTitle(`Sesión del ${new Date(app.date).toLocaleDateString("es-ES")}`);
      setNoteContent("");
      setNoteScore(5);
      setNoteTags("");
      setNoteSaved(false);
      setPostComplete({
        app,
        invoiceMsg: invoice ? `Factura ${invoice.invoiceNumber} (${invoice.total.toFixed(2)}€) generada automáticamente.` : null,
        tendency,
      });
    } else if (status === "no_show") {
      refreshAdherence(app.patientId, freshApps);
    } else if (status === "canceled") {
      // Lista de espera: propone adelantar a pacientes con cita futura en franja similar.
      const candidates = findPullForwardCandidates(app, freshApps);
      if (candidates.length > 0) setFreedSlot({ app, candidates });
    }

    loadData();
  };

  // Adelanta la cita de un candidato al hueco liberado por una cancelación.
  const handlePullForward = (candidate: Appointment) => {
    if (!freedSlot) return;
    const moved: Appointment = { ...candidate, date: freedSlot.app.date, time: freedSlot.app.time };
    const conflict = findAppointmentConflict(moved, localDB.getAppointments());
    if (conflict) {
      setAgendaMsg({ text: `No se pudo adelantar: ${conflictMessage(conflict)}`, ok: false });
      return;
    }
    localDB.saveAppointment(moved);
    localDB.addAuditLog({
      patientId: moved.patientId,
      patientName: moved.patientName,
      action: "cita_agendada",
      details: `Cita adelantada al hueco liberado del ${moved.date} a las ${moved.time} (antes: ${candidate.date} ${candidate.time}).`,
    });
    setAgendaMsg({ text: `Cita de ${moved.patientName} adelantada al ${new Date(moved.date).toLocaleDateString("es-ES")} a las ${moved.time}. Recuerda avisar al paciente.`, ok: true });
    setFreedSlot(null);
    loadData();
  };

  /** Duplica una cita existente como serie semanal (PSI-31).
   *  Abre el modal de creación pre-rellenado con la cita original para
   *  que el profesional ajuste fecha inicial y número de semanas. */
  const handleDuplicateAsRecurringSeries = (app: Appointment) => {
    setSelectedPatientId(app.patientId);
    setSelectedTime(app.time);
    setDurationMinutes(app.durationMinutes);
    setNotes(app.notes ?? "");
    setNotifyEmail(app.patientNotificationEmail);
    setNotifyWhatsApp(app.patientNotificationWhatsApp);
    setRepeatWeekly(true);
    setRepeatWeeks(4);
    // Abrir el modal de creación con la fecha del día siguiente
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setSelectedDate(tomorrow);
    setShowModal(true);
    setAgendaMsg({ text: `Serie semanal basada en la cita de ${app.patientName} del ${new Date(app.date).toLocaleDateString("es-ES")}. Ajusta fecha y semanas.`, ok: true });
  };

  // Suelta una cita arrastrada sobre un hueco (fecha + hora) y la reprograma.
  const handleDrop = (targetDate: string, targetTime: string) => {
    if (!dragAppId) return;
    const app = localDB.getAppointments().find(a => a.id === dragAppId);
    setDragAppId(null);
    if (!app || app.status !== "scheduled") return;
    if (app.date === targetDate && app.time === targetTime) return;

    const moved: Appointment = { ...app, date: targetDate, time: targetTime };
    const conflict = findAppointmentConflict(moved, localDB.getAppointments());
    if (conflict) {
      setAgendaMsg({ text: `No se pudo reprogramar: ${conflictMessage(conflict)}`, ok: false });
      return;
    }
    localDB.saveAppointment(moved);
    localDB.addAuditLog({
      patientId: moved.patientId,
      patientName: moved.patientName,
      action: "cita_agendada",
      details: `Cita reprogramada (arrastrar y soltar) al ${targetDate} a las ${targetTime}.`,
    });
    setAgendaMsg({ text: `Cita de ${moved.patientName} movida al ${new Date(targetDate).toLocaleDateString("es-ES")} a las ${targetTime}.`, ok: true });
    loadData();
  };

  const handleAcceptSuggestion = (tendency: PatientTendency, app: Appointment) => {
    const nextApp: Appointment = {
      id: `app-${Date.now()}`,
      patientId: app.patientId,
      patientName: app.patientName,
      date: toISODateLocal(tendency.suggestedDate),
      time: tendency.suggestedTime,
      durationMinutes: app.durationMinutes || settings.sessionDurationMin || 50,
      status: "scheduled",
      notificationSent: false,
      patientNotificationEmail: app.patientNotificationEmail,
      patientNotificationWhatsApp: app.patientNotificationWhatsApp,
    };
    const conflict = findAppointmentConflict(nextApp, localDB.getAppointments());
    if (conflict) {
      setReminderMsg({ id: app.id, text: `No se pudo agendar automáticamente: ${conflictMessage(conflict)}`, ok: false });
      return;
    }
    localDB.saveAppointment(nextApp);
    localDB.addAuditLog({
      patientId: app.patientId,
      patientName: app.patientName,
      action: "cita_agendada",
      details: `Cita agendada automáticamente (sugerencia predictiva) para el ${nextApp.date} a las ${nextApp.time}.`,
    });
    loadData();
    setPostComplete(null);
  };

  const handleSaveQuickNote = async () => {
    if (!postComplete || !cryptoKey || !noteTitle.trim() || !noteContent.trim()) return;
    setSavingNote(true);
    try {
      const { ciphertext, iv } = await encryptText(noteContent, cryptoKey);
      localDB.learnFromText(noteContent);
      const note: SessionNote = {
        id: `note-${Date.now()}`,
        patientId: postComplete.app.patientId,
        date: postComplete.app.date,
        durationMinutes: postComplete.app.durationMinutes || 50,
        title: noteTitle,
        encrypted: true,
        content: ciphertext,
        iv,
        evolutionScore: Number(noteScore) || 5,
        tags: noteTags ? noteTags.split(",").map(t => t.trim()).filter(Boolean) : [],
      };
      localDB.saveSessionNote(note);
      localDB.saveAppointment({ ...postComplete.app, clinicalNoteId: note.id });
      localDB.addAuditLog({
        patientId: postComplete.app.patientId,
        patientName: postComplete.app.patientName,
        action: "nota_guardada",
        details: `Nota clínica registrada desde la Agenda para la sesión del ${postComplete.app.date}.`,
      });
      setNoteSaved(true);
      loadData();
    } finally {
      setSavingNote(false);
    }
  };

  const handleDelete = (app: Appointment) => {
    if (!confirm("¿Estás seguro de que deseas eliminar esta cita?")) return;
    localDB.deleteAppointment(app.id);
    loadData();
  };

  const openEdit = (app: Appointment) => {
    setEditingApp(app);
    setEditDate(app.date);
    setEditTime(app.time);
    setEditDuration(app.durationMinutes);
    setEditNotes(app.notes || "");
    setEditConflictError(null);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    const candidate: Appointment = { ...editingApp, date: editDate, time: editTime, durationMinutes: Number(editDuration), notes: editNotes };
    const conflict = findAppointmentConflict(candidate, localDB.getAppointments());
    if (conflict) {
      setEditConflictError(conflictMessage(conflict));
      return;
    }
    localDB.saveAppointment(candidate);
    localDB.addAuditLog({
      patientId: candidate.patientId,
      patientName: candidate.patientName,
      action: "cita_agendada",
      details: `Cita reprogramada al ${candidate.date} a las ${candidate.time} (${candidate.durationMinutes} min).`,
    });
    setEditingApp(null);
    loadData();
  };

  // Envía recordatorios REALES por los canales activos de la cita.
  const handleSendReminder = async (app: Appointment) => {
    const patient = patients.find(p => p.id === app.patientId);
    if (!patient) return;
    setSendingId(app.id);
    setReminderMsg(null);

    const channels: ReminderChannel[] = [];
    if (app.patientNotificationEmail) channels.push("email");
    if (app.patientNotificationWhatsApp) channels.push("whatsapp");
    if (channels.length === 0) channels.push("email");

    const results = [];
    for (const ch of channels) results.push(await sendAppointmentReminder(app, patient, ch));

    setSendingId(null);
    loadData();

    const allBlocked = results.every(r => r.status === "blocked_no_consent");
    const anyFail = results.some(r => r.status === "failed");
    const text = allBlocked
      ? "Sin consentimiento del paciente: no se envió ningún recordatorio."
      : anyFail
        ? "Algún envío falló. Revisa el proveedor o los datos de contacto."
        : "Recordatorio(s) enviado(s) correctamente.";
    setReminderMsg({ id: app.id, text, ok: !allBlocked && !anyFail });
  };

  const handleShareWhatsApp = (app: Appointment, patient: Patient) => {
    const dateStr = new Date(app.date).toLocaleDateString("es-ES");
    const message =
      `Hola ${patient.name}, te confirmo tu sesión clínica para el ${dateStr} a las ${app.time}. ` +
      `Si necesitas cancelar o cambiar la cita, por favor contáctanos directamente.`;
    const phone = (patient.phone || "").replace(/[^\d]/g, "");
    const base = phone ? `https://wa.me/${phone}` : "https://wa.me/";
    window.open(`${base}?text=${encodeURIComponent(message)}`, "_blank");
    resetModal();
  };

  const weekDays = useMemo(() => {
    const monday = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }, [selectedDate]);

  const statusStyles = (app: Appointment) => {
    if (app.status === "canceled") return "bg-red-500/5 border-red-500/20 opacity-70";
    if (app.status === "no_show") return "bg-amber-500/10 border-amber-500/30";
    if (app.status === "completed") return "bg-emerald-500/5 border-emerald-500/20";
    return "bg-teal-500/10 dark:bg-teal-500/20 border-teal-500/30";
  };
  const statusBadge = (app: Appointment) => {
    if (app.status === "canceled") return "bg-red-500 text-white";
    if (app.status === "no_show") return "bg-amber-500 text-white";
    if (app.status === "completed") return "bg-emerald-500 text-white";
    return "bg-teal-500 text-white";
  };

  // Posición (en %) de la línea de "ahora" dentro de la rejilla horaria visible.
  const nowOffsetPct = ((now.getHours() + now.getMinutes() / 60) - dayStart) / (dayEnd - dayStart) * 100;
  const showNowLine = isToday && viewMode === "day" && nowOffsetPct >= 0 && nowOffsetPct <= 100;

  return (
    <div className="space-y-4 font-sans h-full flex flex-col">
      {/* Cabecera del Calendario */}
      <div className="flex flex-wrap justify-between items-center gap-3 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md p-4 rounded-2xl border border-white/20 dark:border-slate-800/50 shadow-sm">
        {/* Sesión activa con temporizador (PSI-31) */}
        {activeSession && (
          <div className="w-full flex items-center gap-3 px-3 py-2 mb-2 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 rounded-xl">
            <Play className="h-4 w-4 text-teal-600 shrink-0" />
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              Sesión activa: <span className="font-bold">{activeSession.app.patientName}</span>
            </span>
            <SessionTimer
              durationMinutes={activeSession.app.durationMinutes}
              startTimeMs={activeSession.startMs}
              onFiveMinutesLeft={() => {
                if (!fiveMinWarningShown) {
                  setFiveMinWarningShown(true);
                  setAgendaMsg({ text: `⏰ ¡Quedan 5 minutos en la sesión con ${activeSession.app.patientName}!`, ok: false });
                }
              }}
            />
            <button
              onClick={() => {
                setActiveSession(null);
                setFiveMinWarningShown(false);
              }}
              className="ml-auto p-1 text-teal-400 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
              title="Ocultar temporizador"
            >
              <XCircle className="h-4 w-4" />
            </button>
          </div>
        )}
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarIcon className="h-6 w-6 text-teal-600" />
            Agenda Clínica
          </h1>
          <p className="text-sm text-slate-500 capitalize">
            {viewMode === "day"
              ? selectedDate.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })
              : `Semana del ${weekDays[0].toLocaleDateString("es-ES", { day: "numeric", month: "short" })} al ${weekDays[6].toLocaleDateString("es-ES", { day: "numeric", month: "short" })}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Toggle de vista día / semana */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-full p-1">
            <button
              onClick={() => setViewMode("day")}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${viewMode === "day" ? "bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-300 shadow-sm" : "text-slate-500"}`}
            >
              <Rows3 className="h-3.5 w-3.5" /> Día
            </button>
            <button
              onClick={() => setViewMode("week")}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${viewMode === "week" ? "bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-300 shadow-sm" : "text-slate-500"}`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Semana
            </button>
            <button
              onClick={() => setViewMode("waitlist")}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${viewMode === "waitlist" ? "bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-300 shadow-sm" : "text-slate-500"}`}
            >
              <Users className="h-3.5 w-3.5" /> Espera
            </button>
          </div>

          <button
            onClick={() => setSelectedDate(prev => addDays(prev, viewMode === "day" ? -1 : -7))}
            className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
            title="Anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={() => setSelectedDate(new Date())}
            className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
          >
            Hoy
          </button>
          <button
            onClick={() => setSelectedDate(prev => addDays(prev, viewMode === "day" ? 1 : 7))}
            className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-full transition-colors cursor-pointer"
            title="Siguiente"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Aviso general de agenda (drag & drop, adelantos, errores) */}
      {agendaMsg && (
        <div className={`px-4 py-2.5 rounded-xl text-xs font-semibold border animate-fadeIn ${
          agendaMsg.ok
            ? "bg-emerald-50/80 text-emerald-700 border-emerald-200/60 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/40"
            : "bg-red-50/80 text-red-700 border-red-200/60 dark:bg-red-950/30 dark:text-red-300 dark:border-red-900/40"
        }`}>
          {agendaMsg.text}
        </div>
      )}

      <div className="flex-1 flex gap-4 min-h-0">
      {/* Mini-calendario mensual con densidad de citas */}
      <aside className="w-60 shrink-0 hidden xl:block overflow-y-auto">
        <MiniMonthCalendar
          selectedDate={selectedDate}
          onSelect={(d) => setSelectedDate(d)}
          appointments={appointments}
          workDays={workDays}
        />
        <p className="mt-2 px-1 text-[10px] text-slate-400 leading-snug">
          Arrastra una cita programada a otro hueco para reprogramarla.
        </p>
      </aside>

      {/* Vista de Día (Time-Blocking) */}
      {viewMode === "day" && (
        <div className="flex-1 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md rounded-2xl border border-white/20 dark:border-slate-800/50 shadow-sm overflow-y-auto p-4 relative">
          {!workDays.includes(selectedDate.getDay()) && (
            <div className="mb-3 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-500 font-medium">
              Día no laborable según los ajustes de la consulta. Puedes agendar igualmente si lo necesitas.
            </div>
          )}
          <div className="space-y-0 relative">
            {showNowLine && (
              <div
                className="absolute left-16 right-0 z-10 flex items-center pointer-events-none"
                style={{ top: `${nowOffsetPct}%` }}
              >
                <div className="w-2 h-2 rounded-full bg-rose-500 -ml-1" />
                <div className="flex-1 h-px bg-rose-500" />
              </div>
            )}
            {HOURS.map(hour => {
              const timeString = `${hour.toString().padStart(2, "0")}:00`;
              const slotAppointments = todaysAppointments.filter(a => parseInt(a.time, 10) === hour);

              return (
                <div key={hour} className="flex relative group">
                  <div className="w-16 py-4 text-xs font-mono text-slate-400 text-right pr-4 border-r border-slate-200 dark:border-slate-800">
                    {timeString}
                  </div>

                  <div
                    className="flex-1 min-h-[80px] p-2 relative border-b border-slate-100 dark:border-slate-800/50"
                    onDragOver={(e) => { if (dragAppId) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }}
                    onDrop={(e) => { e.preventDefault(); handleDrop(dateString, timeString); }}
                  >
                    {slotAppointments.length > 0 ? (
                      <div className="space-y-2">
                        {slotAppointments.map(app => {
                          const patient = patients.find(p => p.id === app.patientId);
                          const hasConsent = patient?.notificationConsent === true;
                          const isOpen = app.status === "scheduled";

                          return (
                            <div
                              key={app.id}
                              draggable={isOpen}
                              onDragStart={(e) => { setDragAppId(app.id); e.dataTransfer.effectAllowed = "move"; }}
                              onDragEnd={() => setDragAppId(null)}
                              className={`border rounded-xl p-3 flex flex-col gap-2 backdrop-blur-sm transition-all ${statusStyles(app)} ${isOpen ? "cursor-grab active:cursor-grabbing" : ""} ${dragAppId === app.id ? "opacity-50" : ""}`}
                            >
                              <div className="flex justify-between items-start gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEdit(app)}
                                  className="min-w-0 text-left cursor-pointer group/name"
                                  title="Ver / editar cita"
                                >
                                  <span className="font-bold text-slate-800 dark:text-teal-200 block truncate group-hover/name:underline">{app.patientName}</span>
                                  {app.notes && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate" title={app.notes}>
                                      {app.notes}
                                    </span>
                                  )}
                                  {app.recurrenceId && (
                                    <span className="text-[10px] text-indigo-500 flex items-center gap-1 mt-0.5"><Repeat className="h-2.5 w-2.5" /> Serie recurrente</span>
                                  )}
                                </button>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${statusBadge(app)}`}>
                                  {STATUS_LABEL[app.status]}
                                </span>
                              </div>

                              <div className="flex items-center gap-3 text-[11px] text-teal-700/70 dark:text-teal-400/70">
                                <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {app.time} · {app.durationMinutes} min</span>
                                {hasConsent ? (
                                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400" title="El paciente consiente recibir notificaciones">
                                    <LinkIcon className="h-3 w-3" /> Notif. permitidas
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400" title="Sin consentimiento de notificaciones">
                                    <ShieldAlert className="h-3 w-3" /> Sin consentimiento
                                  </span>
                                )}
                                {app.status === "completed" && (
                                  app.clinicalNoteId ? (
                                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><FileText className="h-3 w-3" /> Nota registrada</span>
                                  ) : (
                                    <span className="flex items-center gap-1 text-red-500"><FileText className="h-3 w-3" /> Sin nota</span>
                                  )
                                )}
                              </div>

                              {reminderMsg && reminderMsg.id === app.id && (
                                <p className={`text-[10px] font-semibold ${reminderMsg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                                  {reminderMsg.text}
                                </p>
                              )}

                              {/* Acciones rápidas */}
                              <div className="flex items-center gap-1 pt-1 border-t border-slate-200/40 dark:border-slate-700/40">
                                {isToday && (
                                  <button
                                    onClick={() => setBriefingPatientId(app.patientId)}
                                    className="p-1.5 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg cursor-pointer transition-all"
                                    title="Preparar sesión (briefing pre-sesión)"
                                  >
                                    <ClipboardList className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {isOpen && (
                                  <>
                                    {/* PSI-31 — Iniciar sesión (solo citas programadas de hoy) */}
                                    {isToday && (
                                      <button
                                        onClick={() => handleStartSession(app)}
                                        className="p-1.5 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg cursor-pointer transition-all"
                                        title="Iniciar sesión (arranca el temporizador)"
                                      >
                                        <Play className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    {/* PSI-31 — Duplicar como serie semanal */}
                                    <button
                                      onClick={() => handleDuplicateAsRecurringSeries(app)}
                                      className="p-1.5 text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg cursor-pointer transition-all"
                                      title="Duplicar como serie semanal"
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleSendReminder(app)}
                                      disabled={sendingId === app.id}
                                      className="p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg cursor-pointer transition-all disabled:opacity-50"
                                      title="Enviar recordatorio real (respeta el consentimiento)"
                                    >
                                      {sendingId === app.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                                    </button>
                                    <button
                                      onClick={() => openEdit(app)}
                                      className="p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-all"
                                      title="Reprogramar cita"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleUpdateStatus(app, "completed")}
                                      className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg cursor-pointer transition-all"
                                      title="Marcar como realizada"
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleUpdateStatus(app, "no_show")}
                                      className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg cursor-pointer transition-all"
                                      title="Marcar como no presentado"
                                    >
                                      <UserX className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      onClick={() => handleUpdateStatus(app, "canceled")}
                                      className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer transition-all"
                                      title="Marcar como cancelada"
                                    >
                                      <XCircle className="h-3.5 w-3.5" />
                                    </button>
                                  </>
                                )}
                                <button
                                  onClick={() => handleDelete(app)}
                                  className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition-all ml-auto"
                                  title="Eliminar cita"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : isHourCovered(hour) ? (
                      <div className="absolute inset-2 rounded-xl bg-slate-200/30 dark:bg-slate-800/30 border border-slate-200/50 dark:border-slate-800/50 flex items-center justify-center text-[11px] font-semibold text-slate-400 italic select-none">
                        Ocupado
                      </div>
                    ) : (
                      <button
                        onClick={() => openSlot(selectedDate, timeString)}
                        className="absolute inset-2 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 text-slate-400 hover:text-teal-500 hover:border-teal-500/50 hover:bg-teal-50/50 dark:hover:bg-teal-900/20 transition-all cursor-pointer"
                      >
                        <Plus className="h-5 w-5" />
                        <span className="font-semibold">Bloquear y Agendar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Vista de Lista de Espera (PSI-49) */}
      {viewMode === "waitlist" && (
        <div className="flex-1 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md rounded-2xl border border-white/20 dark:border-slate-800/50 shadow-sm overflow-hidden">
          <WaitlistManager />
        </div>
      )}

      {/* Vista de Semana */}
      {viewMode === "week" && (
        <div className="flex-1 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md rounded-2xl border border-white/20 dark:border-slate-800/50 shadow-sm overflow-auto p-2">
          <div className="min-w-[840px]">
            <div className="grid sticky top-0 z-10 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm" style={{ gridTemplateColumns: "56px repeat(7, 1fr)" }}>
              <div />
              {weekDays.map(d => {
                const isTodayCol = toISODateLocal(d) === toISODateLocal(new Date());
                const isWorkDay = workDays.includes(d.getDay());
                return (
                  <div
                    key={d.toISOString()}
                    className={`text-center py-2 border-b border-slate-200 dark:border-slate-800 cursor-pointer ${isTodayCol ? "text-teal-600 font-bold" : isWorkDay ? "text-slate-600 dark:text-slate-300" : "text-slate-300 dark:text-slate-600"}`}
                    onClick={() => { setSelectedDate(d); setViewMode("day"); }}
                    title="Ver día"
                  >
                    <div className="text-[10px] uppercase tracking-wider">{WEEKDAY_NAMES[d.getDay()].slice(0, 3)}</div>
                    <div className="text-sm">{d.getDate()}</div>
                  </div>
                );
              })}
            </div>

            {HOURS.map(hour => {
              const timeString = `${hour.toString().padStart(2, "0")}:00`;
              return (
                <div key={hour} className="grid" style={{ gridTemplateColumns: "56px repeat(7, 1fr)" }}>
                  <div className="text-[10px] font-mono text-slate-400 text-right pr-2 pt-1 border-r border-slate-200 dark:border-slate-800">
                    {timeString}
                  </div>
                  {weekDays.map(d => {
                    const dStr = toISODateLocal(d);
                    const dayApps = appointments.filter(a => a.date === dStr);
                    const slotApps = dayApps.filter(a => parseInt(a.time, 10) === hour);
                    const covered = isHourCoveredOn(dayApps, hour);

                    return (
                      <div
                        key={dStr}
                        className="min-h-[54px] border-b border-r border-slate-100 dark:border-slate-800/50 p-1 relative group"
                        onDragOver={(e) => { if (dragAppId) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }}
                        onDrop={(e) => { e.preventDefault(); handleDrop(dStr, timeString); }}
                      >
                        {slotApps.length > 0 ? (
                          <div className="space-y-1">
                            {slotApps.map(app => (
                              <button
                                key={app.id}
                                draggable={app.status === "scheduled"}
                                onDragStart={(e) => { setDragAppId(app.id); e.dataTransfer.effectAllowed = "move"; }}
                                onDragEnd={() => setDragAppId(null)}
                                onClick={() => openEdit(app)}
                                title={`${app.patientName} · ${app.time} (${app.durationMinutes} min) · ${STATUS_LABEL[app.status]}`}
                                className={`w-full text-left px-1.5 py-1 rounded-md border text-[10px] font-semibold truncate cursor-pointer transition-all ${statusStyles(app)} ${dragAppId === app.id ? "opacity-50" : ""}`}
                              >
                                {app.time} {app.patientName}
                              </button>
                            ))}
                          </div>
                        ) : covered ? (
                          <div className="absolute inset-1 rounded-md bg-slate-200/30 dark:bg-slate-800/30" />
                        ) : (
                          <button
                            onClick={() => openSlot(d, timeString)}
                            className="absolute inset-1 rounded-md border border-dashed border-slate-200 dark:border-slate-800 opacity-0 group-hover:opacity-100 flex items-center justify-center text-slate-400 hover:text-teal-500 hover:border-teal-500/50 hover:bg-teal-50/50 dark:hover:bg-teal-900/20 transition-all cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>

      {/* Modal Glassmorphism para Agendar */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border border-white/30 dark:border-slate-700/50 p-6 rounded-3xl shadow-2xl w-full max-w-md animate-scaleIn max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                Reservar: {new Date(dateString).toLocaleDateString("es-ES")} {selectedTime}h
              </h3>
              {!createdAppointment && (
                <button
                  type="button"
                  onClick={() => setShowVoiceAssistant(v => !v)}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                    showVoiceAssistant
                      ? "bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/30"
                      : "bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-800 hover:bg-teal-100"
                  }`}
                >
                  <Mic className="h-3 w-3" />
                  <span>{showVoiceAssistant ? "Cerrar Dictado" : "Agendar por Voz"}</span>
                </button>
              )}
            </div>

            {!createdAppointment ? (
              <>
                {showVoiceAssistant && (
                  <div className="mb-4">
                    <VoiceSchedulerAssistant
                      patients={patients}
                      onParsedResult={(result) => {
                        setSelectedPatientId(result.patientId);
                        if (result.date) setSelectedDate(new Date(`${result.date}T00:00:00`));
                        if (result.time) setSelectedTime(result.time);
                        setNotes(result.notes);
                        setShowVoiceAssistant(false);
                        setConflictError(null);
                      }}
                      onClose={() => setShowVoiceAssistant(false)}
                    />
                  </div>
                )}

                <form onSubmit={handleCreateAppointment} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Paciente</label>
                    <select
                      required
                      value={selectedPatientId}
                      onChange={(e) => { setSelectedPatientId(e.target.value); setConflictError(null); }}
                      className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none backdrop-blur-sm text-slate-900 dark:text-white"
                    >
                      <option value="">-- Seleccionar expediente --</option>
                      {patients.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Sugerencia predictiva basada en el historial del paciente */}
                  {suggestion && (
                    <div className="p-3 bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/30 rounded-xl backdrop-blur-md animate-fadeIn">
                      <div className="flex items-start gap-3">
                        <Sparkles className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 uppercase tracking-wider mb-1">
                            Patrón de asistencia ({suggestion.intervalLabel})
                          </p>
                          <p className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                            Su próxima cita ideal sería el <strong>{suggestion.suggestedDate.toLocaleDateString("es-ES")}</strong> a las <strong>{suggestion.suggestedTime}</strong>.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDate(suggestion.suggestedDate);
                              setSelectedTime(suggestion.suggestedTime);
                              setConflictError(null);
                            }}
                            className="mt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Aplicar sugerencia y saltar a esa fecha →
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Hora</label>
                      <input
                        type="time"
                        required
                        value={selectedTime}
                        onChange={(e) => { setSelectedTime(e.target.value); setConflictError(null); }}
                        className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none backdrop-blur-sm text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Duración</label>
                      <select
                        value={durationMinutes}
                        onChange={(e) => { setDurationMinutes(Number(e.target.value)); setConflictError(null); }}
                        className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none backdrop-blur-sm text-slate-900 dark:text-white"
                      >
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={50}>50 min</option>
                        <option value={60}>60 min</option>
                        <option value={90}>90 min</option>
                        <option value={120}>120 min</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Nota / Detalle de sesión</label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ej: Sesión 3 de TCC, revisar registros de pensamientos..."
                      className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none backdrop-blur-sm text-slate-900 dark:text-white font-sans"
                    />
                  </div>

                  <div className="p-3 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-700/40 space-y-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={repeatWeekly} onChange={(e) => setRepeatWeekly(e.target.checked)} className="accent-indigo-600 rounded" />
                      <Repeat className="h-3.5 w-3.5 text-indigo-500" />
                      <span>Repetir semanalmente</span>
                    </label>
                    {repeatWeekly && (
                      <div className="flex items-center gap-2 pl-6">
                        <span className="text-xs text-slate-500">Durante</span>
                        <input
                          type="number"
                          min={2}
                          max={24}
                          value={repeatWeeks}
                          onChange={(e) => setRepeatWeeks(Number(e.target.value))}
                          className="w-16 px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-center"
                        />
                        <span className="text-xs text-slate-500">semanas</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Recordatorios automáticos</span>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} className="accent-teal-600 rounded" />
                      <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5 text-blue-500" /> Recordatorio por Email</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={notifyWhatsApp} onChange={(e) => setNotifyWhatsApp(e.target.checked)} className="accent-teal-600 rounded" />
                      <span className="flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5 text-emerald-500" /> Recordatorio por WhatsApp</span>
                    </label>
                  </div>

                  {selectedPatient && selectedPatient.notificationConsent !== true && (
                    <div className="p-3 bg-amber-50/70 dark:bg-amber-950/20 rounded-xl flex gap-2 text-[11px] text-amber-800 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/40">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>Este paciente no ha dado su consentimiento de notificaciones. La cita se agenda, pero no se enviarán recordatorios automáticos hasta registrarlo.</span>
                    </div>
                  )}

                  {conflictError && (
                    <div className="p-3 bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl flex gap-2 text-[11px] text-red-700 dark:text-red-300">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span className="leading-snug"><strong>Solapamiento de citas.</strong> {conflictError} Cambia la hora o la duración.</span>
                    </div>
                  )}

                  <div className="pt-2 flex justify-end gap-3">
                    <button type="button" onClick={resetModal} className="px-5 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer">
                      Cancelar
                    </button>
                    <button type="submit" className="px-5 py-2.5 text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-lg shadow-teal-500/30 transition-all cursor-pointer">
                      Agendar Cita
                    </button>
                  </div>
                </form>
              </>
            ) : (
              /* Pantalla de éxito con acción rápida de compartir */
              <div className="text-center space-y-6">
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-500 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="font-bold text-lg text-slate-900 dark:text-white">¡Cita agendada!</h4>
                  <p className="text-sm text-slate-500 mt-2">
                    {createdAppointment.patientName} · {new Date(createdAppointment.date).toLocaleDateString("es-ES")} a las {createdAppointment.time}h
                  </p>
                  {createdAppointment.recurrenceId && (
                    <p className="text-xs text-indigo-500 mt-1 flex items-center justify-center gap-1"><Repeat className="h-3 w-3" /> Serie semanal creada</p>
                  )}
                  {recurrenceSkipped.length > 0 && (
                    <div className="mt-3 p-3 bg-amber-50/70 dark:bg-amber-950/20 rounded-xl text-left text-[11px] text-amber-800 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/40">
                      <p className="font-bold mb-1">No se pudieron agendar {recurrenceSkipped.length} ocurrencia(s) por solapamiento:</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {recurrenceSkipped.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                {selectedPatient?.notificationConsent === true ? (
                  <button
                    onClick={() => handleShareWhatsApp(createdAppointment, selectedPatient)}
                    className="w-full py-3.5 bg-[#25D366] hover:bg-[#20bd5a] text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#25D366]/30 transition-all cursor-pointer"
                  >
                    <MessageSquare className="h-5 w-5" />
                    Enviar confirmación por WhatsApp
                  </button>
                ) : (
                  <div className="p-3 bg-amber-50/70 dark:bg-amber-950/20 rounded-xl flex gap-2 text-[11px] text-amber-800 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/40 text-left">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>No se puede compartir por WhatsApp: el paciente no ha consentido recibir notificaciones (RGPD). Registra el consentimiento en su ficha.</span>
                  </div>
                )}

                <button
                  onClick={() => downloadAppointmentICS(createdAppointment)}
                  className="w-full py-2.5 border border-indigo-200 dark:border-indigo-900/50 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  title="Descargar archivo de calendario para Google/Apple/Outlook"
                >
                  <CalendarPlus className="h-4 w-4" />
                  Añadir al calendario (.ics)
                </button>

                <button onClick={resetModal} className="text-sm font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
                  Cerrar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de edición / reprogramación de cita existente */}
      {editingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border border-white/30 dark:border-slate-700/50 p-6 rounded-3xl shadow-2xl w-full max-w-md animate-scaleIn max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">{editingApp.patientName}</h3>
                <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${statusBadge(editingApp)}`}>{STATUS_LABEL[editingApp.status]}</span>
              </div>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Fecha</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => { setEditDate(e.target.value); setEditConflictError(null); }}
                    className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Hora</label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => { setEditTime(e.target.value); setEditConflictError(null); }}
                    className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Duración</label>
                <select
                  value={editDuration}
                  onChange={(e) => { setEditDuration(Number(e.target.value)); setEditConflictError(null); }}
                  className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none text-slate-900 dark:text-white"
                >
                  <option value={30}>30 min</option>
                  <option value={45}>45 min</option>
                  <option value={50}>50 min</option>
                  <option value={60}>60 min</option>
                  <option value={90}>90 min</option>
                  <option value={120}>120 min</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Nota / Detalle de sesión</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-4 py-3 bg-white/50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 outline-none text-slate-900 dark:text-white font-sans"
                />
              </div>

              {editConflictError && (
                <div className="p-3 bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl flex gap-2 text-[11px] text-red-700 dark:text-red-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="leading-snug"><strong>Solapamiento de citas.</strong> {editConflictError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center gap-3">
                <button type="button" onClick={() => setEditingApp(null)} className="px-5 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer">
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => downloadAppointmentICS({ ...editingApp, date: editDate, time: editTime, durationMinutes: Number(editDuration) })}
                  className="px-3 py-2.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Descargar archivo de calendario (.ics) para Google/Apple/Outlook"
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> .ics
                </button>
                <button type="submit" className="ml-auto px-5 py-2.5 text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-lg shadow-teal-500/30 transition-all cursor-pointer">
                  Guardar cambios
                </button>
              </div>
            </form>

            {editingApp.status === "scheduled" && (
              <div className="mt-4 pt-4 border-t border-slate-200/60 dark:border-slate-700/40 flex flex-wrap gap-2">
                <button
                  onClick={() => { handleUpdateStatus(editingApp, "completed"); setEditingApp(null); }}
                  className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 rounded-lg cursor-pointer flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Realizada
                </button>
                <button
                  onClick={() => { handleUpdateStatus(editingApp, "no_show"); setEditingApp(null); }}
                  className="px-3 py-1.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-300 rounded-lg cursor-pointer flex items-center gap-1.5"
                >
                  <UserX className="h-3.5 w-3.5" /> No presentado
                </button>
                <button
                  onClick={() => { handleUpdateStatus(editingApp, "canceled"); setEditingApp(null); }}
                  className="px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:text-red-300 rounded-lg cursor-pointer flex items-center gap-1.5"
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancelada
                </button>
                <button
                  onClick={() => { handleDelete(editingApp); setEditingApp(null); }}
                  className="ml-auto px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer flex items-center gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal posterior a completar una cita: factura, nota clínica y siguiente sesión */}
      {postComplete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-white/30 dark:border-slate-700/50 p-6 rounded-3xl shadow-2xl w-full max-w-md animate-scaleIn max-h-[92vh] overflow-y-auto space-y-5">
            <div className="text-center">
              <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-500 rounded-full flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h4 className="font-bold text-lg text-slate-900 dark:text-white">Sesión completada</h4>
              <p className="text-sm text-slate-500">{postComplete.app.patientName}</p>
              {postComplete.invoiceMsg && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-2">{postComplete.invoiceMsg}</p>
              )}
            </div>

            {/* Nota clínica rápida (E2EE) */}
            <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 rounded-2xl border border-slate-200/60 dark:border-slate-700/40 space-y-3">
              <h5 className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" /> Nota clínica de la sesión
              </h5>
              {!cryptoKey ? (
                <p className="text-[11px] text-slate-400 italic">Desbloquea la consulta con la clave maestra para registrar notas cifradas.</p>
              ) : noteSaved ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" /> Nota guardada y enlazada a la cita.</p>
              ) : (
                <>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Título de la sesión"
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                  <textarea
                    rows={3}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Contenido de la sesión (se cifrará antes de guardar)..."
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                  <div className="flex items-center gap-3">
                    <label className="text-[10px] text-slate-500 flex items-center gap-2 flex-1">
                      Evolución
                      <input type="range" min={1} max={10} value={noteScore} onChange={(e) => setNoteScore(Number(e.target.value))} className="flex-1 accent-teal-600" />
                      <span className="font-bold text-slate-700 dark:text-slate-200">{noteScore}</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    value={noteTags}
                    onChange={(e) => setNoteTags(e.target.value)}
                    placeholder="Etiquetas separadas por coma (opcional)"
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    disabled={!noteTitle.trim() || !noteContent.trim() || savingNote}
                    onClick={handleSaveQuickNote}
                    className="w-full py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {savingNote ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
                    Guardar nota cifrada
                  </button>
                </>
              )}
            </div>

            {/* Sugerencia de siguiente sesión */}
            {postComplete.tendency && (
              <div className="p-4 bg-indigo-500/10 dark:bg-indigo-500/20 border border-indigo-500/30 rounded-2xl">
                <div className="flex items-start gap-3">
                  <Sparkles className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300 uppercase tracking-wider mb-1">
                      Siguiente sesión sugerida ({postComplete.tendency.intervalLabel})
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                      <strong>{postComplete.tendency.suggestedDate.toLocaleDateString("es-ES")}</strong> a las <strong>{postComplete.tendency.suggestedTime}</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleAcceptSuggestion(postComplete.tendency!, postComplete.app)}
                      className="mt-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      Agendar automáticamente →
                    </button>
                  </div>
                </div>
              </div>
            )}

            <button onClick={() => setPostComplete(null)} className="w-full text-sm font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Modal de hueco liberado: sugerencia de adelantar a otros pacientes */}
      {freedSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-white/30 dark:border-slate-700/50 p-6 rounded-3xl shadow-2xl w-full max-w-md animate-scaleIn space-y-4">
            <div className="text-center">
              <div className="w-14 h-14 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-500 rounded-full flex items-center justify-center mx-auto mb-2">
                <ArrowUpCircle className="h-7 w-7" />
              </div>
              <h4 className="font-bold text-lg text-slate-900 dark:text-white">Hueco liberado</h4>
              <p className="text-sm text-slate-500 mt-1">
                Se ha liberado el <strong>{new Date(freedSlot.app.date).toLocaleDateString("es-ES")}</strong> a las <strong>{freedSlot.app.time}</strong>.
                Estos pacientes tienen cita posterior en una franja similar y podrían adelantarse:
              </p>
            </div>

            <div className="space-y-2">
              {freedSlot.candidates.map(c => (
                <div key={c.id} className="flex items-center justify-between gap-3 p-3 bg-slate-50/70 dark:bg-slate-800/40 rounded-xl border border-slate-200/60 dark:border-slate-700/40">
                  <div className="min-w-0">
                    <span className="font-bold text-sm text-slate-800 dark:text-slate-200 block truncate">{c.patientName}</span>
                    <span className="text-[11px] text-slate-500">
                      Cita actual: {new Date(c.date).toLocaleDateString("es-ES")} a las {c.time}
                    </span>
                  </div>
                  <button
                    onClick={() => handlePullForward(c)}
                    className="shrink-0 px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer flex items-center gap-1.5"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5" /> Adelantar
                  </button>
                </div>
              ))}
            </div>

            <p className="text-[10px] text-slate-400 text-center">
              Al adelantar una cita, recuerda comunicárselo al paciente (o envíale un recordatorio desde la agenda).
            </p>

            <button onClick={() => setFreedSlot(null)} className="w-full text-sm font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer">
              No adelantar a nadie
            </button>
          </div>
        </div>
      )}

      {/* Briefing pre-sesión (PSI-29): última nota, tendencia, objetivos, evaluaciones y avisos */}
      {briefingPatientId && (
        <SessionBriefing
          patientId={briefingPatientId}
          cryptoKey={cryptoKey}
          onClose={() => setBriefingPatientId(null)}
        />
      )}
    </div>
  );
}
