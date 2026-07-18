import React, { useState } from "react";
import { Calendar } from "lucide-react";
import { localDB } from "../../utils/localDB";
import { toISODateLocal } from "../../utils/billing";
import { Patient, Appointment } from "../../types";

interface ScheduleModalProps {
  patient: Patient;
  onClose: () => void;
  onAppointmentScheduled: (app: Appointment) => void;
}

export default function ScheduleModal({ patient, onClose, onAppointmentScheduled }: ScheduleModalProps) {
  const [scheduleForm, setScheduleForm] = useState({
    date: toISODateLocal(),
    time: "10:00",
    durationMinutes: 60,
    title: "Sesión de Psicoterapia Individual",
    notes: "",
    patientNotificationEmail: true,
    patientNotificationWhatsApp: true
  });

  const handleScheduleAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleForm.date || !scheduleForm.time) return;

    const newApp: Appointment = {
      id: `app-${Date.now()}`,
      patientId: patient.id,
      patientName: patient.name,
      date: scheduleForm.date,
      time: scheduleForm.time,
      durationMinutes: Number(scheduleForm.durationMinutes) || 60,
      status: "scheduled",
      notificationSent: false,
      patientNotificationEmail: scheduleForm.patientNotificationEmail,
      patientNotificationWhatsApp: scheduleForm.patientNotificationWhatsApp,
      notes: scheduleForm.notes
    };

    localDB.saveAppointment(newApp);
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "cita_agendada",
      details: `Nueva cita agendada para el ${scheduleForm.date} a las ${scheduleForm.time}: ${scheduleForm.title}`
    });

    onAppointmentScheduled(newApp);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-modal-title"
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
    >
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
          <Calendar className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h3 id="schedule-modal-title" className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider font-display">
            Agendar Nueva Cita para {patient.name.split(" ")[0]}
          </h3>
        </div>

        <form onSubmit={handleScheduleAppointment} className="space-y-3 text-xs">
          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Título / Motivo Principal</label>
            <input
              type="text"
              required
              value={scheduleForm.title}
              onChange={(e) => setScheduleForm({ ...scheduleForm, title: e.target.value })}
              placeholder="Ej. Sesión de Terapia de Aceptación y Compromiso"
              className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Fecha</label>
              <input
                type="date"
                required
                value={scheduleForm.date}
                onChange={(e) => setScheduleForm({ ...scheduleForm, date: e.target.value })}
                className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Hora</label>
              <input
                type="time"
                required
                value={scheduleForm.time}
                onChange={(e) => setScheduleForm({ ...scheduleForm, time: e.target.value })}
                className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Duración (Minutos)</label>
              <select
                value={scheduleForm.durationMinutes}
                onChange={(e) => setScheduleForm({ ...scheduleForm, durationMinutes: Number(e.target.value) })}
                className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
              >
                <option value={30}>30 minutos</option>
                <option value={45}>45 minutos</option>
                <option value={60}>60 minutos (1 hora)</option>
                <option value={90}>90 minutos</option>
                <option value={120}>120 minutos (2 horas)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Modo de Consulta</label>
              <span className="text-[10px] font-mono text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-1.5 py-1 rounded block text-center border border-emerald-100/50 dark:border-emerald-900/20 mt-1 font-bold uppercase">
                Presencial / Online
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Notas de Preparación / Objetivos</label>
            <textarea
              value={scheduleForm.notes}
              onChange={(e) => setScheduleForm({ ...scheduleForm, notes: e.target.value })}
              placeholder="Ej. Revisar el autorregistro cognitivo de la semana pasada y trabajar reestructuración..."
              rows={2}
              className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="bg-slate-50 dark:bg-slate-950/45 p-2 rounded border border-slate-200 dark:border-slate-850/60 space-y-2">
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Notificaciones Recordatorias Sanitarias</p>
            <div className="space-y-1">
              <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                <input
                  type="checkbox"
                  checked={scheduleForm.patientNotificationEmail}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, patientNotificationEmail: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Enviar confirmación y recordatorio automático por Email</span>
              </label>
              <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                <input
                  type="checkbox"
                  checked={scheduleForm.patientNotificationWhatsApp}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, patientNotificationWhatsApp: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Notificar automáticamente mediante plantilla segura de WhatsApp</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-semibold cursor-pointer transition-all flex items-center gap-1"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Agendar Cita</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
