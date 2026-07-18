import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  User,
  FileText,
  Activity,
  ShieldCheck,
  Calendar,
  PlusCircle,
  Sliders,
  AlertCircle,
  Sparkles,
  Check,
  AlertTriangle,
  Book,
  X,
  FolderOpen,
  Download,
  Archive,
  RotateCcw,
  ShieldAlert,
  Star,
  Target,
  Phone
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { decryptText } from "../utils/crypto";
import { createInvoiceForCompletedAppointment, toISODateLocal } from "../utils/billing";
import { saveEncryptedNote, addEncryptedAddendum } from "../utils/clinicalNotes";
import { calculateAdherence } from "../utils/scheduling";
import { exportPatientDossier } from "../utils/patientDossier";
import { Patient, SessionNote, PastEvaluation, Genogram, Appointment, AuditLogEntry, PatientDiagnosis, Invoice, ClinicalReport, LinkedContact, TreatmentObjective, RISK_FLAGS, TriageResult } from "../types";
import { isValidDNI, looksLikeDNI, findDuplicateByDNI } from "../utils/dni";
import { findDiagnosesValidatedByEvaluation, getPassedInstrumentDetails, getInstrumentSeries, detectPsychometricDecline } from "../utils/evaluations";
import { INSTRUMENTS } from "../utils/instruments";
import { CIE11_DIAGNOSES, searchCIE11 } from "../utils/cie11";
import EvaluationWizard from "./EvaluationWizard";
import GenogramWorkspace from "./GenogramWorkspace";
import InteractiveNoteWriter from "./InteractiveNoteWriter";
import InvoicePrintModal from "./patient-details/InvoicePrintModal";
import ReportPreviewModal from "./patient-details/ReportPreviewModal";
import DocumentsTab from "./patient-details/DocumentsTab";
import PatientAppointmentsTable from "./patient-details/PatientAppointmentsTable";
import PatientEvaluationsTable from "./patient-details/PatientEvaluationsTable";
import ClinicalNotesList from "./patient-details/ClinicalNotesList";
import PatientAuditLog from "./patient-details/PatientAuditLog";
import PsychometricChart from "./patient-details/PsychometricChart";
import SendScaleLinkModal from "./patient-details/SendScaleLinkModal";
import { DecisionFlowAssistant, MotivoConsultaTriage, EvaluationHub } from "../features/evaluaciones";
import { createAssessmentLink } from "../lib/assessmentApi";

interface PatientDetailsPageProps {
  patientId: string;
  cryptoKey: CryptoKey;
  masterKey: string;
  onBack: () => void;
  onPatientUpdated: () => void;
}

export default function PatientDetailsPage({
  patientId,
  cryptoKey,
  masterKey,
  onBack,
  onPatientUpdated
}: PatientDetailsPageProps) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [notes, setNotes] = useState<SessionNote[]>([]);
  const [decryptedNotes, setDecryptedNotes] = useState<Record<string, string>>({});
  const [decryptingIds, setDecryptingIds] = useState<Record<string, boolean>>({});
  const [decryptedAddenda, setDecryptedAddenda] = useState<Record<string, string>>({});

  // Tab views within patient: "ficha", "evaluacion", "genograma" or "documentos"
  const [activeSubTab, setActiveSubTab] = useState<"ficha" | "evaluacion" | "genograma" | "documentos">("ficha");

  // Document states
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [reports, setReports] = useState<ClinicalReport[]>([]);
  const [printingInvoice, setPrintingInvoice] = useState<Invoice | null>(null);
  const [previewingReport, setPreviewingReport] = useState<ClinicalReport | null>(null);

  // Form editing state
  const [isEditingPatient, setIsEditingPatient] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDni, setEditDni] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editAdherence, setEditAdherence] = useState<"Alta" | "Media" | "Baja">("Alta");
  const [editAdherenceManual, setEditAdherenceManual] = useState(false);
  const [editMotivo, setEditMotivo] = useState("");
  const emptyContact: LinkedContact = { name: "", phone: "", relationship: "" };
  const [editEmergency, setEditEmergency] = useState<LinkedContact>(emptyContact);
  const [editGuardian, setEditGuardian] = useState<LinkedContact>(emptyContact);

  // Plan de tratamiento: alta de nuevos objetivos.
  const [newObjectiveText, setNewObjectiveText] = useState("");

  // Modals and Wizard states
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [showEvaluationWizard, setShowEvaluationWizard] = useState(false);
  const [selectedEvaluation, setSelectedEvaluation] = useState<PastEvaluation | null>(null);
  // "Marcar como aplicada" (PSI-19): abre el wizard directamente en el paso de resultados.
  const [wizardInitialStep, setWizardInitialStep] = useState<number | undefined>(undefined);
  // Confirmación de borrado de evaluación (modal propio, con aviso de diagnósticos vinculados).
  const [deletingEvaluation, setDeletingEvaluation] = useState<PastEvaluation | null>(null);
  // Envío de escala autoadministrable vía portal (PSI-26): estado del modal.
  const [sendingScale, setSendingScale] = useState<{ instrument: string; link: string | null; loading: boolean; error: string | null } | null>(null);
  // Asistente de evaluación guiada (PSI-21c): flujo de decisión clínica determinista.
  const [showDecisionFlowAssistant, setShowDecisionFlowAssistant] = useState(false);
  // Triaje de motivo de consulta (PSI-48): flujo + triaje que precargan el asistente
  // cuando se abre desde "Abrir cribado de {flujo}" en vez del botón genérico.
  const [flowAssistantInitialFlowId, setFlowAssistantInitialFlowId] = useState<string | undefined>(undefined);
  const [flowAssistantTriage, setFlowAssistantTriage] = useState<TriageResult | undefined>(undefined);

  // New session state
  const [newSession, setNewSession] = useState({
    title: "",
    content: "",
    date: toISODateLocal(),
    durationMinutes: 60,
    evolutionScore: 5,
    tags: ""
  });

  // Appointments, Audit Logs and Scheduling states
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Export RGPD (ficha completa) y ciclo de vida del paciente
  const [exporting, setExporting] = useState(false);
  const [rgpdMsg, setRgpdMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [activeAppForNote, setActiveAppForNote] = useState<Appointment | null>(null);
  const [showAnonymizeConfirm, setShowAnonymizeConfirm] = useState(false);
  const [anonymizeInput, setAnonymizeInput] = useState("");

  // Adenda a una nota clínica ya guardada.
  const [addendumNoteId, setAddendumNoteId] = useState<string | null>(null);
  const [addendumText, setAddendumText] = useState("");
  const [savingAddendum, setSavingAddendum] = useState(false);

  const [scheduleForm, setScheduleForm] = useState({
    date: new Date().toISOString().split("T")[0],
    time: "10:00",
    durationMinutes: 60,
    title: "Sesión de Psicoterapia Individual",
    notes: "",
    patientNotificationEmail: true,
    patientNotificationWhatsApp: true
  });

  // Genogram data
  const [genogram, setGenogram] = useState<Genogram | null>(null);

  // CIE-11 Diagnosis Form States inside Session note modal
  const [addDiagnosis, setAddDiagnosis] = useState(false);
  const [diagnosticSearch, setDiagnosticSearch] = useState("");
  const [diagnosticCode, setDiagnosticCode] = useState("");
  const [diagnosticName, setDiagnosticName] = useState("");
  const [validatedWithTests, setValidatedWithTests] = useState(false);
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [diagnosticError, setDiagnosticError] = useState("");

  // Inline validation for existing diagnostics on left column
  const [validatingDiagId, setValidatingDiagId] = useState<string | null>(null);
  const [inlineSelectedTests, setInlineSelectedTests] = useState<string[]>([]);

  const getPatientPassedInstrumentDetails = () => {
    if (!patient || !patient.pastEvaluations) return [];
    return getPassedInstrumentDetails(patient.pastEvaluations);
  };

  const handleInlineValidate = (diagId: string) => {
    if (!patient || !patient.diagnoses) return;
    if (inlineSelectedTests.length === 0) {
      alert("Por favor, selecciona al menos una de las pruebas administradas para validar el diagnóstico.");
      return;
    }
    
    const updatedDiagnoses = patient.diagnoses.map(d => {
      if (d.id === diagId) {
        return {
          ...d,
          validatedWithTests: true,
          testsAdministered: inlineSelectedTests
        };
      }
      return d;
    });

    const updatedPatient: Patient = {
      ...patient,
      diagnoses: updatedDiagnoses
    };

    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);
    setValidatingDiagId(null);
    setInlineSelectedTests([]);

    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "nota_modificada",
      details: `Diagnóstico verificado y validado con pruebas: ${inlineSelectedTests.join(", ")}`
    });
  };

  // Cambia el estado del ciclo de vida de un diagnóstico (activo/remisión/resuelto).
  const handleSetDiagnosisStatus = (diagId: string, status: "activo" | "remision" | "resuelto") => {
    if (!patient || !patient.diagnoses) return;
    const diag = patient.diagnoses.find(d => d.id === diagId);
    if (!diag) return;
    const updatedPatient: Patient = {
      ...patient,
      diagnoses: patient.diagnoses.map(d => d.id === diagId
        ? { ...d, status, closedDate: status === "activo" ? undefined : toISODateLocal() }
        : d),
    };
    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "nota_modificada",
      details: `Diagnóstico ${diag.code} (${diag.name}) marcado como "${status}".`,
    });
  };

  // Edad actual del paciente a partir de su fecha de nacimiento (null si no consta).
  const getAge = (dob: string): number | null => {
    if (!dob) return null;
    const birth = new Date(dob);
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const beforeBirthday = today.getMonth() < birth.getMonth() ||
      (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate());
    if (beforeBirthday) age--;
    return age;
  };

  // Activa/desactiva una alerta de riesgo clínico (guardado inmediato + auditoría).
  const handleToggleRiskFlag = (flag: string) => {
    if (!patient) return;
    const current = patient.riskFlags || [];
    const active = current.includes(flag);
    const updated: Patient = {
      ...patient,
      riskFlags: active ? current.filter(f => f !== flag) : [...current, flag],
    };
    localDB.savePatient(updated);
    setPatient(updated);
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "nota_modificada",
      details: active ? `Alerta de riesgo retirada: ${flag}.` : `Alerta de riesgo activada: ${flag}.`,
    });
  };

  // Plan de tratamiento: añade un objetivo nuevo (estado inicial: pendiente).
  const handleAddObjective = () => {
    if (!patient || !newObjectiveText.trim()) return;
    const objective: TreatmentObjective = {
      id: `obj-${Date.now()}`,
      text: newObjectiveText.trim(),
      status: "pendiente",
      createdDate: toISODateLocal(),
    };
    const updated: Patient = { ...patient, treatmentObjectives: [...(patient.treatmentObjectives || []), objective] };
    localDB.savePatient(updated);
    setPatient(updated);
    setNewObjectiveText("");
  };

  // Avanza el estado de un objetivo: pendiente → en curso → logrado → pendiente.
  const handleCycleObjective = (objId: string) => {
    if (!patient) return;
    const NEXT: Record<TreatmentObjective["status"], TreatmentObjective["status"]> = {
      pendiente: "en_curso", en_curso: "logrado", logrado: "pendiente",
    };
    const updated: Patient = {
      ...patient,
      treatmentObjectives: (patient.treatmentObjectives || []).map(o => o.id === objId
        ? { ...o, status: NEXT[o.status], achievedDate: NEXT[o.status] === "logrado" ? toISODateLocal() : undefined }
        : o),
    };
    localDB.savePatient(updated);
    setPatient(updated);
  };

  const handleDeleteObjective = (objId: string) => {
    if (!patient) return;
    const updated: Patient = {
      ...patient,
      treatmentObjectives: (patient.treatmentObjectives || []).filter(o => o.id !== objId),
    };
    localDB.savePatient(updated);
    setPatient(updated);
  };

  // Marca/desmarca un diagnóstico como principal (uno solo a la vez, útil en informes de prórroga).
  const handleTogglePrimaryDiagnosis = (diagId: string) => {
    if (!patient || !patient.diagnoses) return;
    const willBePrimary = !patient.diagnoses.find(d => d.id === diagId)?.isPrimary;
    const updatedPatient: Patient = {
      ...patient,
      diagnoses: patient.diagnoses.map(d => ({ ...d, isPrimary: d.id === diagId ? willBePrimary : false })),
    };
    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);
  };

  useEffect(() => {
    loadPatientData();
  }, [patientId, activeSubTab]);

  const loadPatientData = () => {
    const list = localDB.getPatients();
    const found = list.find(p => p.id === patientId);
    if (found) {
      setPatient(found);
      setEditName(found.name);
      setEditDni(found.dni || "");
      setEditDob(found.dateOfBirth || "");
      setEditPhone(found.phone || "");
      setEditEmail(found.email || "");
      setEditAdherence(found.adherence || "Alta");
      setEditAdherenceManual(found.adherenceManual ?? false);
      setEditEmergency(found.emergencyContact || { name: "", phone: "", relationship: "" });
      setEditGuardian(found.legalGuardian || { name: "", phone: "", relationship: "" });
      setEditMotivo(found.customFields?.["Motivo de Consulta"] || "");

      // Load patient notes
      const allNotes = localDB.getSessionNotes();
      const patientNotes = allNotes
        .filter(n => n.patientId === patientId)
        .sort((a, b) => b.date.localeCompare(a.date));
      setNotes(patientNotes);

      // Decrypt notes client-side
      patientNotes.forEach(note => {
        if (note.encrypted) {
          triggerDecryption(note);
        }
      });

      // Load genogram
      const patientGenogram = localDB.getGenogram(patientId);
      setGenogram(patientGenogram);

      // Load patient appointments
      const allApps = localDB.getAppointments();
      const patientApps = allApps
        .filter(a => a.patientId === patientId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
      setAppointments(patientApps);

      // Load patient audit logs
      const allLogs = localDB.getAuditLogs();
      const patientLogs = allLogs
        .filter(l => l.patientId === patientId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      setAuditLogs(patientLogs);

      // Load patient invoices
      const allInvoices = localDB.getInvoices();
      const patientInvoices = allInvoices
        .filter(i => i.patientId === patientId)
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate));
      setInvoices(patientInvoices);

      // Load patient clinical reports
      const allReports = localDB.getReports();
      const patientReports = allReports
        .filter(r => r.patientId === patientId)
        .sort((a, b) => b.date.localeCompare(a.date));
      setReports(patientReports);
    }
  };

  const triggerDecryption = async (note: SessionNote) => {
    if (!note.encrypted || decryptedNotes[note.id] || decryptingIds[note.id]) return;

    setDecryptingIds(prev => ({ ...prev, [note.id]: true }));
    try {
      if (note.iv) {
        const decrypted = await decryptText(note.content, note.iv, cryptoKey);
        setDecryptedNotes(prev => ({ ...prev, [note.id]: decrypted }));
      }
    } catch (err) {
      console.error("Decryption failed for note " + note.id, err);
      setDecryptedNotes(prev => ({ ...prev, [note.id]: "[ERROR: No se pudo descifrar. Clave maestra incorrecta]" }));
    } finally {
      setDecryptingIds(prev => ({ ...prev, [note.id]: false }));
    }

    // Descifra también las adendas de la nota (correcciones/ampliaciones fechadas).
    for (const addendum of note.addenda || []) {
      if (!addendum.encrypted || !addendum.iv || decryptedAddenda[addendum.id]) continue;
      try {
        const decrypted = await decryptText(addendum.content, addendum.iv, cryptoKey);
        setDecryptedAddenda(prev => ({ ...prev, [addendum.id]: decrypted }));
      } catch {
        setDecryptedAddenda(prev => ({ ...prev, [addendum.id]: "[ERROR: No se pudo descifrar]" }));
      }
    }
  };

  // Exporta la ficha completa (derecho de acceso RGPD) en PDF + Excel protegidos.
  const handleExportDossier = async () => {
    if (!patient) return;
    setExporting(true);
    setRgpdMsg(null);
    try {
      const res = await exportPatientDossier(patientId, cryptoKey);
      if (res.ok) {
        localDB.addAuditLog({
          patientId,
          patientName: patient.name,
          action: "ficha_exportada",
          details: "Exportada ficha completa (PDF + Excel protegidos) — derecho de acceso RGPD.",
        });
        loadPatientData();
        setRgpdMsg({ type: "success", text: "Ficha exportada en PDF y Excel protegidos. Contraseña: 3 últimos dígitos del DNI + iniciales del paciente." });
      } else {
        setRgpdMsg({ type: "error", text: res.error || "No se pudo exportar la ficha." });
      }
    } catch (e: any) {
      setRgpdMsg({ type: "error", text: "Error al exportar: " + (e?.message || e) });
    } finally {
      setExporting(false);
    }
  };

  // Baja lógica / reactivación (reversible). Nunca borra: el historial se conserva.
  const handleToggleStatus = () => {
    if (!patient) return;
    const newStatus = patient.status === "active" ? "inactive" : "active";
    if (newStatus === "inactive" && !confirm("¿Dar de baja a este paciente? Su historial clínico se conserva íntegro y podrás reactivarlo cuando quieras.")) return;
    localDB.savePatient({ ...patient, status: newStatus });
    localDB.addAuditLog({
      patientId,
      patientName: patient.name,
      action: newStatus === "inactive" ? "paciente_baja" : "paciente_reactivado",
      details: newStatus === "inactive"
        ? "Paciente dado de baja (baja lógica). Historial conservado."
        : "Paciente reactivado.",
    });
    loadPatientData();
    onPatientUpdated();
    setRgpdMsg({
      type: "success",
      text: newStatus === "inactive" ? "Paciente dado de baja. El historial se conserva." : "Paciente reactivado.",
    });
  };

  // Anonimización irreversible (RGPD Art. 17): elimina los datos identificativos
  // pero CONSERVA el registro clínico (no se borra nada de forma definitiva).
  // Propaga el nombre anonimizado a todas las colecciones relacionadas, incluido
  // el histórico de audit logs (que hasta ahora conservaba el nombre real).
  const handleAnonymize = () => {
    if (!patient) return;

    const ANON_NAME = "Paciente anonimizado";
    const originalName = patient.name;

    const anon: Patient = {
      ...patient,
      name: ANON_NAME,
      dni: "",
      email: "",
      phone: "",
      dateOfBirth: "",
      customFields: {},
      notificationConsent: false,
      notificationConsentDate: undefined,
      aiProcessingConsent: false,
      aiProcessingConsentDate: undefined,
      treatmentConsent: false,
      treatmentConsentDate: undefined,
      // Datos de terceros vinculados: también son PII y deben eliminarse.
      emergencyContact: undefined,
      legalGuardian: undefined,
      status: "inactive",
    };
    localDB.savePatient(anon);

    // Propagar a citas
    localDB.getAppointments()
      .filter(a => a.patientId === patientId)
      .forEach(a => localDB.saveAppointment({ ...a, patientName: ANON_NAME }));

    // Propagar a facturas
    localDB.getInvoices()
      .filter(i => i.patientId === patientId)
      .forEach(i => localDB.saveInvoice({ ...i, patientName: ANON_NAME }));

    // Propagar a informes
    localDB.getReports()
      .filter(r => r.patientId === patientId)
      .forEach(r => localDB.saveReport({ ...r, patientName: ANON_NAME }));

    // Propagar a notificaciones (filtradas por nombre, ya que no llevan patientId)
    localDB.getNotifications()
      .filter(n => n.recipientName === originalName)
      .forEach(n => localDB.saveNotification({
        ...n,
        recipientName: ANON_NAME,
        message: n.message.replaceAll(originalName, ANON_NAME),
      }));

    // Limpiar el nodo del paciente índice en el genograma
    const genogram = localDB.getGenogram(patientId);
    if (genogram.nodes.length > 0) {
      localDB.saveGenogram({
        ...genogram,
        nodes: genogram.nodes.map(nd => nd.isIndex ? { ...nd, name: ANON_NAME } : nd),
      });
    }

    // Reescribe el histórico de audit logs: el nombre real no debe seguir
    // filtrado en logs anteriores a la anonimización.
    localDB.scrubAuditLogsForPatient(patientId, originalName, ANON_NAME);

    localDB.addAuditLog({
      patientId,
      patientName: ANON_NAME,
      action: "paciente_anonimizado",
      details: "Datos identificativos eliminados (anonimización irreversible, RGPD Art. 17). Historial clínico conservado.",
    });
    setShowAnonymizeConfirm(false);
    setAnonymizeInput("");
    loadPatientData();
    onPatientUpdated();
    setRgpdMsg({ type: "success", text: "Paciente anonimizado: datos identificativos eliminados de todas las colecciones. El historial clínico se conserva." });
  };

  // Save general patient profile details
  const handleSavePatientDetails = () => {
    if (!patient) return;

    const updatedPatient: Patient = {
      ...patient,
      name: editName,
      dni: editDni,
      dateOfBirth: editDob,
      phone: editPhone,
      email: editEmail,
      adherence: editAdherence,
      adherenceManual: editAdherenceManual,
      emergencyContact: editEmergency.name.trim() ? editEmergency : undefined,
      legalGuardian: editGuardian.name.trim() ? editGuardian : undefined,
      customFields: {
        ...patient.customFields,
        "Motivo de Consulta": editMotivo
      }
    };

    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);
    setIsEditingPatient(false);
    onPatientUpdated();
  };

  // Add a new session clinical note (E2EE)
  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !newSession.title || !newSession.content) return;

    if (addDiagnosis) {
      if (!diagnosticCode) {
        setDiagnosticError("Por favor, selecciona un diagnóstico CIE-11 de la lista o introduce un código oficial.");
        return;
      }

      const matchingDiag = CIE11_DIAGNOSES.find(
        d => d.code.toLowerCase() === diagnosticCode.toLowerCase().trim()
      );

      if (!matchingDiag) {
        const suggestions = searchCIE11(diagnosticCode);
        const sugList = suggestions.map(s => `'${s.code}' (${s.name})`).slice(0, 2).join(" o ");
        const suggestionText = sugList ? `. ¿Quisiste decir ${sugList}?` : "";
        
        setDiagnosticError(`El código de diagnóstico "${diagnosticCode}" no es un código oficial CIE-11 reconocido${suggestionText}. Por favor, selecciona una sugerencia o introduce un código oficial.`);
        return;
      }

      if (validatedWithTests && selectedTests.length === 0) {
        setDiagnosticError("Has marcado que el diagnóstico se ha validado con pruebas. Por favor, selecciona al menos una de las pruebas que se han administrado.");
        return;
      }
    }

    try {
      const sessionToSave = await saveEncryptedNote({
        patientId: patient.id,
        title: newSession.title,
        content: newSession.content,
        date: newSession.date,
        durationMinutes: newSession.durationMinutes,
        evolutionScore: newSession.evolutionScore,
        tags: newSession.tags,
      }, cryptoKey);

      setDecryptedNotes(prev => ({ ...prev, [sessionToSave.id]: newSession.content }));

      // Save diagnosis to patient if applicable
      if (addDiagnosis) {
        const matchingDiag = CIE11_DIAGNOSES.find(
          d => d.code.toLowerCase() === diagnosticCode.toLowerCase().trim()
        )!;

        const newDiag: PatientDiagnosis = {
          id: `diag-${Date.now()}`,
          code: matchingDiag.code,
          name: matchingDiag.name,
          validatedWithTests: validatedWithTests,
          testsAdministered: validatedWithTests ? selectedTests : [],
          date: toISODateLocal(),
          status: "activo",
          sessionNoteId: sessionToSave.id
        };

        const updatedPatient: Patient = {
          ...patient,
          diagnoses: [...(patient.diagnoses || []), newDiag]
        };

        localDB.savePatient(updatedPatient);
        setPatient(updatedPatient);
      }

      if (activeAppForNote) {
        // Link to existing appointment and change status to completed
        const updatedApp: Appointment = {
          ...activeAppForNote,
          status: "completed",
          clinicalNoteId: sessionToSave.id
        };
        localDB.saveAppointment(updatedApp);
        // Facturación automática al completar la sesión (idempotente).
        createInvoiceForCompletedAppointment(updatedApp);

        // Adherencia automática: recalcula tras cerrar la cita como realizada.
        const adherence = calculateAdherence(patient.id, localDB.getAppointments());
        if (adherence && !patient.adherenceManual && patient.adherence !== adherence) {
          localDB.savePatient({ ...patient, adherence });
        }

        // Save audit log
        localDB.addAuditLog({
          patientId: patient.id,
          patientName: patient.name,
          action: "nota_guardada",
          details: `Nota clínica redactada y cifrada (E2EE) vinculada a la sesión: ${newSession.title}${addDiagnosis ? ` con diagnóstico CIE-11 ${diagnosticCode}` : ""}`
        });

        // Limpia la notificación pendiente de nota para esta sesión (vía localDB, sincronizable).
        const pendingNotif = localDB.getNotifications().find(n => n.id === `notif-pending-${activeAppForNote.id}`);
        if (pendingNotif) {
          localDB.saveNotification({ ...pendingNotif, status: "sent", message: `[COMPLETADA] ${pendingNotif.message}` });
        }

        setActiveAppForNote(null);
      } else {
        // Generic / Manual clinical note
        localDB.addAuditLog({
          patientId: patient.id,
          patientName: patient.name,
          action: "nota_guardada",
          details: `Nota clínica manual registrada y cifrada (E2EE): ${newSession.title}${addDiagnosis ? ` con diagnóstico CIE-11 ${diagnosticCode}` : ""}`
        });
      }
      
      // Reset diagnosis form states
      setAddDiagnosis(false);
      setDiagnosticCode("");
      setDiagnosticName("");
      setDiagnosticSearch("");
      setValidatedWithTests(false);
      setSelectedTests([]);
      setDiagnosticError("");

      // Reload
      loadPatientData();
      setShowSessionModal(false);
      setNewSession({
        title: "",
        content: "",
        date: toISODateLocal(),
        durationMinutes: 60,
        evolutionScore: 5,
        tags: ""
      });
    } catch (err) {
      console.error(err);
      alert("Error al cifrar y guardar la nota clínica.");
    }
  };

  // Schedule appointment
  const handleScheduleAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !scheduleForm.date || !scheduleForm.time) return;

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

    // Save audit log
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "cita_agendada",
      details: `Nueva cita agendada para el ${scheduleForm.date} a las ${scheduleForm.time}: ${scheduleForm.title}`
    });

    // Reset schedule form & reload
    setShowScheduleModal(false);
    setScheduleForm({
      date: new Date().toISOString().split("T")[0],
      time: "10:00",
      durationMinutes: 60,
      title: "Sesión de Psicoterapia Individual",
      notes: "",
      patientNotificationEmail: true,
      patientNotificationWhatsApp: true
    });
    loadPatientData();
  };

  // Start appointment session (Transitions status to "in_progress")
  const handleStartSession = (app: Appointment) => {
    if (!patient) return;

    const updatedApp: Appointment = {
      ...app,
      status: "in_progress"
    };

    localDB.saveAppointment(updatedApp);

    // Save audit log
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "sesion_iniciada",
      details: `Sesión de psicoterapia iniciada en curso a las ${new Date().toLocaleTimeString("es-ES")}. Cita del ${app.date} ${app.time}.`
    });

    loadPatientData();
  };

  // End appointment session (Transitions status to "completed" and alerts pending note)
  const handleEndSession = (app: Appointment) => {
    if (!patient) return;

    const updatedApp: Appointment = {
      ...app,
      status: "completed"
    };

    localDB.saveAppointment(updatedApp);
    // Facturación automática al completar la sesión (idempotente).
    createInvoiceForCompletedAppointment(updatedApp);

    // Save audit log
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "sesion_finalizada",
      details: `Sesión finalizada. Notificación de nota clínica obligatoria enviada para la cita del ${app.date} ${app.time}.`
    });

    // Register pending notification in localDB (sincronizable)
    localDB.saveNotification({
      id: `notif-pending-${app.id}`,
      recipientType: "doctor",
      recipientName: "Terapeuta",
      message: `[PENDIENTE] Nota clínica pendiente para la sesión de ${patient.name} del ${app.date}.`,
      type: "session_evolution",
      date: new Date().toISOString(),
      channel: "system",
      status: "pending",
    });

    // Reload first to update states
    loadPatientData();

    // Auto-open Session Modal to force the writing
    setActiveAppForNote(updatedApp);
    setNewSession({
      title: `Notas de Sesión: ${app.notes || "Psicoterapia Individual"} (${app.date})`,
      content: "",
      date: app.date,
      durationMinutes: app.durationMinutes,
      evolutionScore: 5,
      tags: ""
    });
    setShowSessionModal(true);
  };

  // Abre el modal de nota clínica vinculada a una cita (en curso u obligatoria).
  const openNoteForAppointment = (app: Appointment) => {
    setActiveAppForNote(app);
    setNewSession({
      title: app.status === "in_progress"
        ? `Notas de Sesión en Curso: ${app.notes || "Psicoterapia Individual"} (${app.date})`
        : `Notas de Sesión: ${app.notes || "Psicoterapia Individual"} (${app.date})`,
      content: "",
      date: app.date,
      durationMinutes: app.durationMinutes,
      evolutionScore: 5,
      tags: ""
    });
    setShowSessionModal(true);
  };

  // Cancel appointment
  const handleCancelAppointment = (app: Appointment) => {
    if (!patient || !window.confirm("¿Seguro que deseas cancelar esta cita?")) return;

    const updatedApp: Appointment = {
      ...app,
      status: "canceled"
    };

    localDB.saveAppointment(updatedApp);

    // Save audit log
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "cita_cancelada",
      details: `Cita cancelada para el ${app.date} ${app.time}.`
    });

    loadPatientData();
  };

  // Save evaluations from Wizard
  const handleSaveEvaluation = (evalData: Partial<PastEvaluation>) => {
    if (!patient) return;

    const existingEvals = patient.pastEvaluations || [];
    let updatedEvals: PastEvaluation[] = [];
    const isEdit = !!evalData.id;

    if (evalData.id) {
      // Edit existing
      updatedEvals = existingEvals.map(e =>
        e.id === evalData.id ? { ...e, ...evalData } as PastEvaluation : e
      );
    } else {
      // Add new
      const newEval: PastEvaluation = {
        id: `eval-${Date.now()}`,
        patientId: patient.id,
        date: evalData.date || toISODateLocal(),
        tests: evalData.tests || "",
        status: evalData.status || "pendiente",
        observations: evalData.observations,
        description: evalData.description,
        scores: evalData.scores,
        results: evalData.results,
        flowRun: evalData.flowRun
      };
      updatedEvals = [...existingEvals, newEval];
    }

    // Alerta de deterioro psicométrico (PSI-18): si la evaluación se guarda
    // "pasada" con resultados, comparar cada instrumento con su aplicación
    // anterior del mismo paciente. Id determinista (par de evaluaciones +
    // instrumento) para no duplicar la notificación al re-guardar.
    if (evalData.status === "pasado" && evalData.results && evalData.results.length > 0) {
      const currentEvalId = evalData.id || updatedEvals[updatedEvals.length - 1].id;
      const priorEvals = existingEvals.filter(e => e.id !== currentEvalId);
      evalData.results.forEach(result => {
        const instrument = INSTRUMENTS[result.instrument];
        if (!instrument) return;
        const series = getInstrumentSeries(priorEvals, result.instrument);
        const previous = series[series.length - 1];
        if (!previous) return;
        if (detectPsychometricDecline(previous, result, instrument)) {
          const alertId = `notif-psicho-decline-${previous.date}-${currentEvalId}-${result.instrument}`;
          if (!localDB.getNotifications().some(n => n.id === alertId)) {
            localDB.saveNotification({
              id: alertId,
              recipientType: "doctor",
              recipientName: "Terapeuta",
              message: `Alerta clínica: en ${result.instrument}, ${patient.name} ha pasado de "${previous.severity || previous.rawScore}" a "${result.severity || result.rawScore}" entre aplicaciones. Revisa el caso.`,
              type: "psychometric_decline",
              date: new Date().toISOString(),
              channel: "system",
              status: "pending",
            });
          }
        }
      });
    }

    const updatedPatient: Patient = {
      ...patient,
      pastEvaluations: updatedEvals
    };

    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);

    // Auditoría (datos de salud): las evaluaciones también dejan rastro.
    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: isEdit ? "evaluacion_modificada" : "evaluacion_creada",
      details: `Evaluación ${isEdit ? "modificada" : "registrada"} (${evalData.status === "pasado" ? "aplicada" : "pendiente"}) del ${evalData.date}: ${evalData.tests || "sin instrumentos"}.`,
    });

    onPatientUpdated();
  };

  // Delete past evaluation: abre el modal de confirmación (con aviso de
  // diagnósticos cuya validación se apoya en esta evaluación).
  const handleDeleteEvaluation = (evalId: string) => {
    if (!patient) return;
    const ev = (patient.pastEvaluations || []).find(e => e.id === evalId);
    if (ev) setDeletingEvaluation(ev);
  };

  const confirmDeleteEvaluation = () => {
    if (!patient || !deletingEvaluation) return;

    const updatedPatient: Patient = {
      ...patient,
      pastEvaluations: (patient.pastEvaluations || []).filter(e => e.id !== deletingEvaluation.id)
    };

    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);

    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "evaluacion_eliminada",
      details: `Evaluación eliminada (${deletingEvaluation.status}) del ${deletingEvaluation.date}: ${deletingEvaluation.tests}.`,
    });

    setDeletingEvaluation(null);
    onPatientUpdated();
  };

  // Enviar escala autoadministrable (PSI-26): pide primero el token al backend
  // (el id de la evaluación pendiente va en el body, `crypto.randomUUID()` —
  // patrón client-owned del proyecto) y SOLO si responde OK crea/encola la
  // `PastEvaluation` pendiente. Si el backend falla (401/503, p. ej. modo
  // solo-local sin Supabase), no debe quedar ninguna evaluación huérfana que
  // luego aparezca como "vencida" (PSI-19).
  const handleSendScale = async (instrument: string) => {
    if (!patient) return;

    const evalId = crypto.randomUUID();

    setSendingScale({ instrument, link: null, loading: true, error: null });
    const result = await createAssessmentLink(patient.id, evalId, instrument);
    if (!result.ok || !result.link) {
      setSendingScale({ instrument, link: null, loading: false, error: result.error || "No se pudo generar el enlace." });
      return;
    }
    setSendingScale({ instrument, link: result.link, loading: false, error: null });

    const pendingEval: PastEvaluation = {
      id: evalId,
      patientId: patient.id,
      date: toISODateLocal(),
      tests: instrument,
      status: "pendiente",
    };
    const updatedPatient: Patient = {
      ...patient,
      pastEvaluations: [...(patient.pastEvaluations || []), pendingEval],
    };
    localDB.savePatient(updatedPatient);
    setPatient(updatedPatient);

    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "escala_enviada",
      details: `Escala ${instrument} enviada al paciente vía portal (evaluación pendiente ${evalId}).`,
    });

    onPatientUpdated();
  };

  // Save Genogram Data
  const handleSaveGenogram = (gen: Genogram) => {
    localDB.saveGenogram(gen);
    setGenogram(gen);
  };

  if (!patient) {
    return (
      <div className="p-8 text-center bg-white rounded-lg shadow-sm">
        <p className="text-sm text-slate-500">Cargando expediente del paciente...</p>
      </div>
    );
  }

  // Header quick details
  return (
    <div className="space-y-4">
      
      {/* Header profile info */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4 print:hidden">
        <div className="space-y-1">
          <div className="flex items-center gap-1 text-slate-400">
            <button 
              onClick={onBack}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded mr-1 text-slate-600 dark:text-slate-300 font-bold transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="text-[10px] font-bold uppercase tracking-wider">Volver a Expedientes</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white leading-tight font-display">
              {patient.name}
            </h1>
            <span className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide ${
              editAdherence === "Alta"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/35 dark:text-emerald-300"
                : editAdherence === "Media"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/35 dark:text-amber-300"
                : "bg-red-100 text-red-800 dark:bg-red-950/35 dark:text-red-300"
            }`}>
              Adherencia {editAdherence}
            </span>
            {(() => {
              const age = getAge(patient.dateOfBirth);
              return age !== null && age < 18 ? (
                <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-indigo-100 text-indigo-800 dark:bg-indigo-950/35 dark:text-indigo-300">
                  Menor · {age} años
                </span>
              ) : null;
            })()}
            {(patient.riskFlags || []).map(flag => (
              <span key={flag} className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-red-600 text-white flex items-center gap-1">
                <ShieldAlert className="h-2.5 w-2.5" /> {flag}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 font-mono">
            Expediente: #{patient.id} • Alta: {new Date(patient.createdAt).toLocaleDateString("es-ES")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          <button
            onClick={() => setShowScheduleModal(true)}
            className="flex-1 md:flex-none px-3 py-1.5 bg-indigo-600 hover:bg-indigo-750 text-white rounded-md text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Agendar Cita</span>
          </button>

          <button
            onClick={() => {
              setActiveAppForNote(null);
              setNewSession({ title: "", content: "", date: toISODateLocal(), durationMinutes: 60, evolutionScore: 5, tags: "" });
              setShowSessionModal(true);
            }}
            className="flex-1 md:flex-none px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Registrar Sesión</span>
          </button>

          <button
            onClick={handleExportDossier}
            disabled={exporting}
            className="flex-1 md:flex-none px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Exportar ficha completa protegida (derecho de acceso RGPD)"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exporting ? "Exportando…" : "Exportar ficha (RGPD)"}</span>
          </button>

          <button
            onClick={handleToggleStatus}
            className={`flex-1 md:flex-none px-3 py-1.5 rounded-md text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer border ${
              patient.status === "active"
                ? "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/25 dark:hover:bg-amber-900/35 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/40"
                : "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/25 dark:hover:bg-emerald-900/35 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/40"
            }`}
            title={patient.status === "active" ? "Dar de baja (reversible, conserva historial)" : "Reactivar paciente"}
          >
            {patient.status === "active" ? <Archive className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
            <span>{patient.status === "active" ? "Dar de baja" : "Reactivar"}</span>
          </button>

          <button
            onClick={() => { setShowAnonymizeConfirm(true); setAnonymizeInput(""); }}
            className="flex-1 md:flex-none px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/25 dark:hover:bg-red-900/35 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/40 rounded-md text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            title="Anonimizar datos identificativos (irreversible, conserva el historial clínico)"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Anonimizar</span>
          </button>
        </div>
      </div>

      {/* Aviso: paciente menor de edad sin tutor legal registrado */}
      {(() => {
        const age = getAge(patient.dateOfBirth);
        return age !== null && age < 18 && !patient.legalGuardian?.name ? (
          <div className="print:hidden flex items-center gap-2 p-2.5 rounded-md text-[11px] border bg-indigo-50 dark:bg-indigo-950/25 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900/40">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Paciente <strong>menor de edad</strong> sin tutor legal registrado. Añádelo desde "Editar Ficha" (necesario para el consentimiento informado).</span>
          </div>
        ) : null;
      })()}

      {/* Aviso: falta el consentimiento informado de tratamiento (obligatorio) */}
      {!patient.treatmentConsent && (
        <div className="print:hidden flex items-center gap-2 p-2.5 rounded-md text-[11px] border bg-amber-50 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/40">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Este paciente no tiene registrado el <strong>consentimiento informado de tratamiento</strong>. Puedes otorgarlo en la sección "Consentimientos" de la ficha.</span>
        </div>
      )}

      {/* Mensaje de acciones RGPD (export / ciclo de vida) */}
      {rgpdMsg && (
        <div className={`print:hidden flex items-start gap-2 p-2.5 rounded-md text-[11px] border ${
          rgpdMsg.type === "success"
            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50"
            : "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50"
        }`}>
          {rgpdMsg.type === "success" ? <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" /> : <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
          <span className="leading-snug">{rgpdMsg.text}</span>
          <button onClick={() => setRgpdMsg(null)} className="ml-auto font-bold text-current/60 hover:text-current cursor-pointer">×</button>
        </div>
      )}

      {/* Elegant Sub-Tab Bar switcher */}
      <div className="flex border-b border-slate-200 dark:border-slate-800/80 print:hidden">
        <button
          onClick={() => setActiveSubTab("ficha")}
          className={`px-4 py-2 text-xs font-bold border-b-2 -mb-[1px] transition-all cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === "ficha"
              ? "border-teal-600 text-teal-600 dark:border-teal-400 dark:text-teal-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>Ficha Clínica</span>
        </button>
        <button
          onClick={() => setActiveSubTab("evaluacion")}
          className={`px-4 py-2 text-xs font-bold border-b-2 -mb-[1px] transition-all cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === "evaluacion"
              ? "border-teal-600 text-teal-600 dark:border-teal-400 dark:text-teal-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          <span>Evaluación</span>
        </button>
        <button
          onClick={() => setActiveSubTab("genograma")}
          className={`px-4 py-2 text-xs font-bold border-b-2 -mb-[1px] transition-all cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === "genograma"
              ? "border-teal-600 text-teal-600 dark:border-teal-400 dark:text-teal-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Genograma Familiar</span>
        </button>
        <button
          onClick={() => setActiveSubTab("documentos")}
          className={`px-4 py-2 text-xs font-bold border-b-2 -mb-[1px] transition-all cursor-pointer flex items-center gap-1.5 ${
            activeSubTab === "documentos"
              ? "border-teal-600 text-teal-600 dark:border-teal-400 dark:text-teal-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span>Documentos y PDFs</span>
        </button>
      </div>

      {/* Conditionally rendered tab contents */}
      {activeSubTab === "ficha" ? (
        <div className="space-y-4">

          {/* Grid Layout: Profile Details / Motivo de consulta vs Clinical History */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            
            {/* Left Column: Metadata & Patient Data Form */}
            <div className="lg:col-span-1 space-y-4">
              
              {/* Profile Card & Info Form */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
                  <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
                    <User className="h-4 w-4 text-teal-600" />
                    Ficha de Filiación
                  </h3>
                  
                  {!isEditingPatient ? (
                    <button
                      onClick={() => setIsEditingPatient(true)}
                      className="text-[10px] text-teal-600 hover:text-teal-700 dark:text-teal-400 font-bold hover:underline"
                    >
                      Editar Ficha
                    </button>
                  ) : (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setIsEditingPatient(false)}
                        className="text-[10px] text-slate-400 font-bold"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={handleSavePatientDetails}
                        className="text-[10px] text-teal-600 font-bold font-sans"
                      >
                        Guardar
                      </button>
                    </div>
                  )}
                </div>

                {!isEditingPatient ? (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2 rounded border border-slate-100 dark:border-slate-850">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">DNI / Documento</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                          {patient.dni || <span className="text-slate-400 italic font-sans text-[10px]">No asignado</span>}
                        </span>
                      </div>

                      <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2 rounded border border-slate-100 dark:border-slate-850">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">F. Nacimiento</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                          {patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString("es-ES") : "No asignado"}
                        </span>
                      </div>
                    </div>

                    <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2.5 rounded border border-slate-100 dark:border-slate-850 space-y-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Nivel de Adherencia</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {patient.adherence || "Alta"}
                      </span>
                      <span className="text-[9px] text-slate-400 italic block">
                        {patient.adherenceManual ? "Fijada manualmente" : "Calculada automáticamente según asistencia"}
                      </span>
                    </div>

                    <div className="bg-slate-50/50 dark:bg-slate-950/20 p-2.5 rounded border border-slate-100 dark:border-slate-850 space-y-1">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Motivo de Consulta</span>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-[11px] whitespace-pre-wrap">
                        {patient.customFields?.["Motivo de Consulta"] || <span className="text-slate-400 italic">Sin registrar</span>}
                      </p>
                    </div>

                    {/* Triaje de motivo de consulta (PSI-48, ADR-16): matching local
                        de síntomas siempre + IA opcional con consentimiento; abre el
                        asistente de flujo de decisión precargado. */}
                    <MotivoConsultaTriage
                      patient={patient}
                      onOpenFlow={(flowId, triage) => {
                        setFlowAssistantInitialFlowId(flowId);
                        setFlowAssistantTriage(triage);
                        setShowDecisionFlowAssistant(true);
                      }}
                    />

                    <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Contacto Teléfono:</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{patient.phone || "Sin teléfono"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Correo Electrónico:</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[150px]">{patient.email || "Sin email"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Género Registrado:</span>
                        <span className="font-medium text-slate-700 dark:text-slate-300">{patient.gender}</span>
                      </div>
                    </div>

                    {/* Consentimientos: tratamiento (obligatorio), notificaciones e IA */}
                    <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Consentimientos</span>
                      <button
                        type="button"
                        onClick={() => {
                          const granted = !patient.treatmentConsent;
                          const updated = { ...patient, treatmentConsent: granted, treatmentConsentDate: granted ? new Date().toISOString() : undefined };
                          localDB.savePatient(updated);
                          setPatient(updated);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                          patient.treatmentConsent
                            ? "bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400"
                            : "bg-red-50 dark:bg-red-950/25 text-red-700 dark:text-red-400"
                        }`}
                      >
                        <span>Consentimiento de tratamiento</span>
                        <span>{patient.treatmentConsent ? "Otorgado" : "Falta"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const granted = !patient.notificationConsent;
                          const updated = { ...patient, notificationConsent: granted, notificationConsentDate: granted ? new Date().toISOString() : undefined };
                          localDB.savePatient(updated);
                          setPatient(updated);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                          patient.notificationConsent
                            ? "bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                        }`}
                      >
                        <span>Notificaciones (email/WhatsApp)</span>
                        <span>{patient.notificationConsent ? "Otorgado" : "Sin consentimiento"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const granted = !patient.aiProcessingConsent;
                          const updated = { ...patient, aiProcessingConsent: granted, aiProcessingConsentDate: granted ? new Date().toISOString() : undefined };
                          localDB.savePatient(updated);
                          setPatient(updated);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                          patient.aiProcessingConsent
                            ? "bg-emerald-50 dark:bg-emerald-950/25 text-emerald-700 dark:text-emerald-400"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                        }`}
                      >
                        <span>Procesamiento con IA (Gemini)</span>
                        <span>{patient.aiProcessingConsent ? "Otorgado" : "Sin consentimiento"}</span>
                      </button>
                    </div>

                    {/* Contacto de emergencia y tutor legal */}
                    <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Contactos vinculados</span>
                      <div className="flex items-start gap-1.5 text-[10.5px]">
                        <Phone className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <span className="text-slate-400 block text-[9px] uppercase font-bold">Contacto de emergencia</span>
                          {patient.emergencyContact?.name ? (
                            <span className="text-slate-700 dark:text-slate-300 font-medium">
                              {patient.emergencyContact.name}
                              {patient.emergencyContact.relationship && ` (${patient.emergencyContact.relationship})`}
                              {patient.emergencyContact.phone && ` · ${patient.emergencyContact.phone}`}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">No registrado</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-start gap-1.5 text-[10.5px]">
                        <ShieldCheck className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                        <div>
                          <span className="text-slate-400 block text-[9px] uppercase font-bold">Tutor legal (menores)</span>
                          {patient.legalGuardian?.name ? (
                            <span className="text-slate-700 dark:text-slate-300 font-medium">
                              {patient.legalGuardian.name}
                              {patient.legalGuardian.relationship && ` (${patient.legalGuardian.relationship})`}
                              {patient.legalGuardian.phone && ` · ${patient.legalGuardian.phone}`}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">No registrado</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Alertas de riesgo clínico (guardado inmediato) */}
                    <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2.5 space-y-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Alertas de riesgo</span>
                      <div className="flex flex-wrap gap-1.5">
                        {RISK_FLAGS.map(flag => {
                          const active = (patient.riskFlags || []).includes(flag);
                          return (
                            <button
                              key={flag}
                              type="button"
                              onClick={() => handleToggleRiskFlag(flag)}
                              className={`px-2 py-1 rounded text-[9px] font-bold uppercase tracking-wide border cursor-pointer transition-colors ${
                                active
                                  ? "bg-red-600 text-white border-red-700"
                                  : "bg-slate-50 dark:bg-slate-950 text-slate-400 border-slate-200 dark:border-slate-800 hover:border-red-300"
                              }`}
                            >
                              {flag}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Nombre Completo</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">DNI</label>
                        <input
                          type="text"
                          value={editDni}
                          onChange={(e) => setEditDni(e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                          placeholder="Ej: 12345678A"
                        />
                        {editDni && looksLikeDNI(editDni) && !isValidDNI(editDni) && (
                          <p className="text-[8.5px] text-amber-600 dark:text-amber-400 mt-0.5 font-semibold">
                            ⚠ Letra de control no válida
                          </p>
                        )}
                        {editDni && findDuplicateByDNI(editDni, localDB.getPatients(), patient.id) && (
                          <p className="text-[8.5px] text-red-600 dark:text-red-400 mt-0.5 font-semibold">
                            ⚠ Otro expediente ya usa este documento
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">F. Nacimiento</label>
                        <input
                          type="date"
                          value={editDob}
                          onChange={(e) => setEditDob(e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Nivel de Adherencia</label>
                        <label className="flex items-center gap-1 text-[9px] text-slate-500 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editAdherenceManual}
                            onChange={(e) => setEditAdherenceManual(e.target.checked)}
                            className="h-3 w-3 rounded"
                          />
                          Fijar manualmente
                        </label>
                      </div>
                      <select
                        value={editAdherence}
                        disabled={!editAdherenceManual}
                        onChange={(e) => setEditAdherence(e.target.value as any)}
                        className="w-full px-1.5 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <option value="Alta">Alta</option>
                        <option value="Media">Media</option>
                        <option value="Baja">Baja</option>
                      </select>
                      {!editAdherenceManual && (
                        <p className="text-[8.5px] text-slate-400 italic mt-0.5">Se recalcula automáticamente según la asistencia registrada en la Agenda.</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Motivo de Consulta</label>
                      <textarea
                        rows={3}
                        value={editMotivo}
                        onChange={(e) => setEditMotivo(e.target.value)}
                        className="w-full px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans"
                        placeholder="Registra el motivo o problemática del paciente..."
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Teléfono</label>
                        <input
                          type="text"
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Email</label>
                        <input
                          type="text"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Contacto de emergencia */}
                    <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2 space-y-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Contacto de Emergencia</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={editEmergency.name}
                          onChange={(e) => setEditEmergency({ ...editEmergency, name: e.target.value })}
                          placeholder="Nombre"
                          className="col-span-2 w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={editEmergency.phone}
                          onChange={(e) => setEditEmergency({ ...editEmergency, phone: e.target.value })}
                          placeholder="Teléfono"
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                        />
                        <input
                          type="text"
                          value={editEmergency.relationship || ""}
                          onChange={(e) => setEditEmergency({ ...editEmergency, relationship: e.target.value })}
                          placeholder="Relación (madre, cónyuge…)"
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Tutor legal (menores) */}
                    <div className="border-t border-slate-100 dark:border-slate-800/65 pt-2 space-y-1.5">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Tutor Legal (menores)</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={editGuardian.name}
                          onChange={(e) => setEditGuardian({ ...editGuardian, name: e.target.value })}
                          placeholder="Nombre"
                          className="col-span-2 w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={editGuardian.phone}
                          onChange={(e) => setEditGuardian({ ...editGuardian, phone: e.target.value })}
                          placeholder="Teléfono"
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                        />
                        <input
                          type="text"
                          value={editGuardian.relationship || ""}
                          onChange={(e) => setEditGuardian({ ...editGuardian, relationship: e.target.value })}
                          placeholder="Relación (padre, madre…)"
                          className="w-full px-2 py-1 border border-slate-200 dark:border-slate-800 rounded bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSavePatientDetails}
                      className="w-full py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-semibold cursor-pointer"
                    >
                      Guardar Ficha Filiación
                    </button>
                  </div>
                )}
              </div>

              {/* Plan de Tratamiento: objetivos con seguimiento de estado */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
                  <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
                    <Target className="h-4 w-4 text-teal-600" />
                    Plan de Tratamiento
                  </h3>
                  {(patient.treatmentObjectives || []).length > 0 && (
                    <span className="text-[9px] font-mono text-slate-400">
                      {(patient.treatmentObjectives || []).filter(o => o.status === "logrado").length}/{(patient.treatmentObjectives || []).length} logrados
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  {(patient.treatmentObjectives || []).length === 0 && (
                    <p className="text-[11px] text-slate-400 italic">
                      Sin objetivos registrados. Añade los objetivos terapéuticos para hacer seguimiento del progreso.
                    </p>
                  )}
                  {(patient.treatmentObjectives || []).map(obj => (
                    <div key={obj.id} className="flex items-start gap-2 p-2 rounded border border-slate-100 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-950/20">
                      <button
                        type="button"
                        onClick={() => handleCycleObjective(obj.id)}
                        title="Cambiar estado (pendiente → en curso → logrado)"
                        className={`shrink-0 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                          obj.status === "logrado"
                            ? "bg-emerald-500 text-white"
                            : obj.status === "en_curso"
                              ? "bg-amber-500 text-white"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-500"
                        }`}
                      >
                        {obj.status === "logrado" ? "Logrado" : obj.status === "en_curso" ? "En curso" : "Pendiente"}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={`text-[11px] leading-snug ${obj.status === "logrado" ? "text-slate-400 line-through" : "text-slate-700 dark:text-slate-300"}`}>
                          {obj.text}
                        </p>
                        <span className="text-[8px] text-slate-400 font-mono">
                          Desde {new Date(obj.createdDate).toLocaleDateString("es-ES")}
                          {obj.achievedDate && ` · Logrado el ${new Date(obj.achievedDate).toLocaleDateString("es-ES")}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteObjective(obj.id)}
                        className="shrink-0 text-slate-300 hover:text-red-500 cursor-pointer text-xs font-bold"
                        title="Eliminar objetivo"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newObjectiveText}
                    onChange={(e) => setNewObjectiveText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddObjective(); } }}
                    placeholder="Nuevo objetivo terapéutico..."
                    className="flex-1 px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddObjective}
                    disabled={!newObjectiveText.trim()}
                    className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded text-[11px] font-bold cursor-pointer"
                  >
                    Añadir
                  </button>
                </div>
              </div>

              {/* Diagnósticos del Paciente CIE-11 */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-800/60">
                  <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1.5 font-display">
                    <ShieldCheck className="h-4 w-4 text-indigo-600" />
                    Diagnósticos CIE-11
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {!patient.diagnoses || patient.diagnoses.length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">
                      No hay diagnósticos registrados para este paciente. Puedes asociar un diagnóstico CIE-11 al registrar una sesión clínica.
                    </p>
                  ) : (
                    patient.diagnoses.map((diag) => {
                      const isPending = !diag.validatedWithTests;
                      const isInlineValidating = validatingDiagId === diag.id;
                      const lifecycleStatus = diag.status || "activo";

                      return (
                        <div key={diag.id} className="p-2.5 rounded border border-slate-150 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-950/20 space-y-2">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="w-full">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleTogglePrimaryDiagnosis(diag.id)}
                                  title={diag.isPrimary ? "Diagnóstico principal (clic para desmarcar)" : "Marcar como diagnóstico principal"}
                                  className="cursor-pointer shrink-0"
                                >
                                  <Star className={`h-3.5 w-3.5 ${diag.isPrimary ? "fill-amber-400 text-amber-500" : "text-slate-300 dark:text-slate-700"}`} />
                                </button>
                                <span className="text-[10px] font-mono font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 px-1.5 py-0.2 rounded shrink-0">
                                  {diag.code}
                                </span>
                                <h4 className="font-bold text-slate-800 dark:text-slate-100 text-[11px] leading-tight">
                                  {diag.name}
                                </h4>
                                <select
                                  value={lifecycleStatus}
                                  onChange={(e) => handleSetDiagnosisStatus(diag.id, e.target.value as any)}
                                  className={`ml-auto text-[9px] font-bold px-1.5 py-0.5 rounded border cursor-pointer ${
                                    lifecycleStatus === "activo"
                                      ? "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/40"
                                      : lifecycleStatus === "remision"
                                        ? "bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900/40"
                                        : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                                  }`}
                                >
                                  <option value="activo">Activo</option>
                                  <option value="remision">En remisión</option>
                                  <option value="resuelto">Resuelto</option>
                                </select>
                              </div>
                              <span className="text-[9px] text-slate-400 block mt-0.5 font-mono">
                                Registrado el {new Date(diag.date).toLocaleDateString("es-ES")}
                                {diag.closedDate && ` • Cerrado el ${new Date(diag.closedDate).toLocaleDateString("es-ES")}`}
                              </span>
                            </div>
                          </div>

                          {/* Status Badge */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-850/60">
                            {isPending ? (
                              <div className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold bg-amber-50 dark:bg-amber-950/30 px-1.5 py-0.5 rounded">
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span>Diagnóstico pendiente de validar</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded">
                                <Check className="h-3 w-3 shrink-0" />
                                <span>Validado con pruebas</span>
                              </div>
                            )}

                            {isPending && !isInlineValidating && (
                              <button
                                type="button"
                                onClick={() => {
                                  setValidatingDiagId(diag.id);
                                  setInlineSelectedTests([]);
                                }}
                                className="text-[10px] text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 font-bold underline cursor-pointer"
                              >
                                Validar ahora
                              </button>
                            )}
                          </div>

                          {/* Inline Validation form */}
                          {isInlineValidating && (
                            <div className="pt-2 border-t border-indigo-100 dark:border-indigo-950/40 space-y-2">
                              <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                                Selecciona las pruebas administradas:
                              </span>
                              {getPatientPassedInstrumentDetails().length === 0 ? (
                                <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-250 dark:border-amber-900/40 rounded text-[9.5px] text-amber-800 dark:text-amber-300 space-y-1">
                                  <p className="font-bold flex items-center gap-1 text-[9.5px]">
                                    <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                                    <span>Sin evaluaciones pasadas registradas</span>
                                  </p>
                                  <p className="leading-normal">
                                    No se han encontrado pruebas o baremos marcados como <strong>"Pasado / Aplicado"</strong> en el historial clínico de este paciente.
                                  </p>
                                  <p className="leading-normal font-medium text-slate-500 dark:text-slate-400">
                                    Primero debes registrar una evaluación como "Pasado" en la pestaña de Evaluaciones para poder validar el diagnóstico con esas pruebas.
                                  </p>
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 gap-1.5 text-[10px] max-h-48 overflow-y-auto pr-1">
                                  {getPatientPassedInstrumentDetails().map((testDetail) => {
                                    const isChecked = inlineSelectedTests.includes(testDetail.name);
                                    return (
                                      <label key={`inline-${testDetail.name}`} className="flex items-start gap-1.5 p-1.5 border border-slate-100 dark:border-slate-800 rounded bg-white dark:bg-slate-900/40 cursor-pointer hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={(e) => {
                                            if (e.target.checked) {
                                              setInlineSelectedTests([...inlineSelectedTests, testDetail.name]);
                                            } else {
                                              setInlineSelectedTests(inlineSelectedTests.filter(t => t !== testDetail.name));
                                            }
                                          }}
                                          className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500 border-slate-300 rounded mt-0.5 shrink-0"
                                        />
                                        <div className="leading-tight">
                                          <span className="font-semibold text-slate-850 dark:text-slate-200">
                                            {testDetail.name}
                                          </span>
                                          <div className="text-[8.5px] text-slate-400 flex flex-col gap-0.5 mt-0.5 font-mono">
                                            <span>Aplicado: {new Date(testDetail.date).toLocaleDateString("es-ES")}</span>
                                            {testDetail.scores && (
                                              <span className="text-teal-600 dark:text-teal-400 font-bold">Baremos: {testDetail.scores}</span>
                                            )}
                                          </div>
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}

                              <div className="flex justify-end gap-1.5 pt-1.5">
                                <button
                                  type="button"
                                  onClick={() => setValidatingDiagId(null)}
                                  className="px-2 py-1 border border-slate-200 dark:border-slate-800 rounded text-[9px] text-slate-500"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={getPatientPassedInstrumentDetails().length === 0}
                                  onClick={() => handleInlineValidate(diag.id)}
                                  className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded text-[9px] font-bold"
                                >
                                  Confirmar
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Render tests administered if validated */}
                          {!isPending && diag.testsAdministered && diag.testsAdministered.length > 0 && (
                            <div className="mt-1 bg-white dark:bg-slate-900/40 p-1.5 rounded border border-slate-100 dark:border-slate-850">
                              <span className="text-[9px] font-bold text-slate-400 block uppercase tracking-wider">
                                Pruebas Administradas:
                              </span>
                              <ul className="list-disc list-inside text-[9.5px] text-slate-600 dark:text-slate-300 space-y-0.5 mt-0.5 font-sans leading-tight pl-0.5">
                                {diag.testsAdministered.map((test, index) => (
                                  <li key={index} className="truncate" title={test}>
                                    {test}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Genogram Summary Box Shortcut */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-2.5">
                <div className="flex justify-between items-center pb-1">
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Genograma Sistémico</h4>
                  <span className="text-[9px] font-mono text-emerald-500 font-bold bg-emerald-50 dark:bg-emerald-950/20 px-1 py-0.2 rounded">Soporte Activo</span>
                </div>
                <p className="text-[11px] text-slate-500 leading-normal">
                  Dibuja la estructura de la familia de {patient.name.split(" ")[0]}, añade padres, parejas, hermanos, decesos y analiza dinámicas relacionales (muy unidos, conflictivo, distante) según los lineamientos oficiales.
                </p>
                <button
                  onClick={() => setActiveSubTab("genograma")}
                  className="w-full py-1.5 border border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-teal-600 dark:text-teal-400 rounded text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1"
                >
                  <Activity className="h-4 w-4" />
                  <span>Configurar Genograma Familiar</span>
                </button>
              </div>

            </div>

            {/* Central & Right Columns: Session Notes Table & Evaluations Table */}
            <div className="lg:col-span-2 space-y-4">

              {/* Pending Clinical Note Urgent Alert */}
              {appointments.filter(a => a.status === "completed" && !a.clinicalNoteId).length > 0 && (
                <div className="p-3.5 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 rounded-lg flex gap-3 text-xs text-red-800 dark:text-red-300">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400 animate-bounce" />
                  <div className="space-y-1 w-full">
                    <p className="font-bold">¡Acción Requerida: Nota Clínica Pendiente Obligatoria!</p>
                    <p className="text-[11px] text-red-700 dark:text-red-400 leading-normal">
                      Se ha finalizado la sesión del paciente pero aún no se ha guardado su nota clínica obligatoria. 
                      Por favor, redacte la nota correspondiente para cumplir con el protocolo de auditoría sanitaria y cifrado E2EE.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1.5">
                      {appointments.filter(a => a.status === "completed" && !a.clinicalNoteId).map(app => (
                        <button
                          key={app.id}
                          onClick={() => {
                            setActiveAppForNote(app);
                            setNewSession({
                              title: `Notas de Sesión: ${app.notes || "Psicoterapia Individual"} (${app.date})`,
                              content: "",
                              date: app.date,
                              durationMinutes: app.durationMinutes,
                              evolutionScore: 5,
                              tags: ""
                            });
                            setShowSessionModal(true);
                          }}
                          className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-95"
                        >
                          Redactar Nota del {app.date} {app.time}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Agenda y Control de Sesiones */}
              <PatientAppointmentsTable
                appointments={appointments}
                onSchedule={() => setShowScheduleModal(true)}
                onStart={handleStartSession}
                onCancel={handleCancelAppointment}
                onEnd={handleEndSession}
                onWriteNote={openNoteForAppointment}
              />

              {/* Past Evaluations Table */}
              <PatientEvaluationsTable
                evaluations={patient.pastEvaluations || []}
                onCreate={() => {
                  setSelectedEvaluation(null);
                  setWizardInitialStep(undefined);
                  setShowEvaluationWizard(true);
                }}
                onEdit={(ev) => {
                  setSelectedEvaluation(ev);
                  setWizardInitialStep(undefined);
                  setShowEvaluationWizard(true);
                }}
                onDelete={handleDeleteEvaluation}
                onMarkApplied={(ev) => {
                  setSelectedEvaluation(ev);
                  setWizardInitialStep(3);
                  setShowEvaluationWizard(true);
                }}
                onSendScale={handleSendScale}
              />

              {/* Evaluación guiada (PSI-21c): flujo de decisión clínica determinista,
                  alternativa al wizard libre de arriba cuando se quiere seguir un
                  protocolo paso a paso (PHQ-9/GAD-7 → severidad → banderas rojas). */}
              <div className="flex justify-end -mt-2">
                <button
                  onClick={() => setShowDecisionFlowAssistant(true)}
                  className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/30 dark:hover:text-teal-300 text-slate-600 dark:text-slate-300 rounded text-[10px] font-semibold cursor-pointer transition-colors"
                >
                  Evaluación guiada
                </button>
              </div>

              {/* Evolución psicométrica (PSI-18): una gráfica por instrumento
                  con al menos 2 aplicaciones "pasado" registradas. */}
              {Array.from(new Set(
                (patient.pastEvaluations || [])
                  .filter(ev => ev.status === "pasado")
                  .flatMap(ev => ev.results?.map(r => r.instrument) || [])
              )).map(acronym => {
                const instrument = INSTRUMENTS[acronym];
                if (!instrument) return null;
                const series = getInstrumentSeries(patient.pastEvaluations || [], acronym);
                if (series.length < 2) return null;
                return (
                  <div key={acronym} className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-white font-display">
                      Evolución {instrument.acronym} — {instrument.name}
                    </h3>
                    <PsychometricChart instrument={instrument} series={series} />
                  </div>
                );
              })}

              {/* Clinical Notes Table */}
              <ClinicalNotesList
                notes={notes}
                decryptedNotes={decryptedNotes}
                decryptedAddenda={decryptedAddenda}
                onAddAddendum={(noteId) => { setAddendumNoteId(noteId); setAddendumText(""); }}
              />

              {/* Auditoría de Acciones */}
              <PatientAuditLog auditLogs={auditLogs} />

            </div>

          </div>

        </div>
      ) : activeSubTab === "evaluacion" ? (
        /* Subapartado Evaluación: recorrido diagnóstico guiado (entrevista →
           notas → pruebas → contrastación/diferencial → diagnóstico). */
        <EvaluationHub
          patient={patient}
          notesMeta={notes.map(n => ({ id: n.id, date: n.date, title: n.title }))}
          onOpenGuidedFlow={(flowId, triage) => {
            setFlowAssistantInitialFlowId(flowId);
            setFlowAssistantTriage(triage);
            setShowDecisionFlowAssistant(true);
          }}
          onPatientUpdated={updated => {
            setPatient(updated);
            onPatientUpdated();
          }}
          onGoToFicha={() => setActiveSubTab("ficha")}
        />
      ) : activeSubTab === "genograma" ? (
        /* Render Genogram Workspace in place */
        <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs">
          {genogram && (
            <GenogramWorkspace
              patientId={patientId}
              patientName={patient.name}
              initialGenogram={genogram}
              onSave={handleSaveGenogram}
              onBack={() => setActiveSubTab("ficha")}
            />
          )}
        </div>
      ) : (
        /* Render Documents and PDFs Tab */
        <DocumentsTab
          patient={patient}
          reports={reports}
          invoices={invoices}
          onPreviewReport={(report) => setPreviewingReport(report)}
          onPrintReport={(report) => {
            setPreviewingReport(report);
            setTimeout(() => window.print(), 250);
          }}
          onPreviewInvoice={(inv) => setPrintingInvoice(inv)}
          onPrintInvoice={(inv) => {
            setPrintingInvoice(inv);
            setTimeout(() => window.print(), 250);
          }}
        />
      )}

      {/* --- Print Invoice Modal Overlay --- */}
      {printingInvoice && (
        <InvoicePrintModal
          invoice={printingInvoice}
          patient={patient}
          onClose={() => setPrintingInvoice(null)}
        />
      )}

      {/* --- Clinical Report Overlay --- */}
      {previewingReport && (
        <ReportPreviewModal
          report={previewingReport}
          patient={patient}
          onClose={() => setPreviewingReport(null)}
        />
      )}

      {/* --- Enviar escala autoadministrable (PSI-26) --- */}
      {sendingScale && (
        <SendScaleLinkModal
          instrument={sendingScale.instrument}
          link={sendingScale.link}
          loading={sendingScale.loading}
          error={sendingScale.error}
          onClose={() => setSendingScale(null)}
        />
      )}

      {/* --- Evaluation Wizard Modal --- */}
      <EvaluationWizard
        isOpen={showEvaluationWizard}
        onClose={() => setShowEvaluationWizard(false)}
        initialEvaluation={selectedEvaluation}
        initialStep={wizardInitialStep}
        onSave={handleSaveEvaluation}
      />

      {/* --- Decision Flow Assistant Modal (PSI-21c; precarga de triaje PSI-48) --- */}
      {showDecisionFlowAssistant && (
        <DecisionFlowAssistant
          patient={patient}
          onSaveEvaluation={handleSaveEvaluation}
          initialFlowId={flowAssistantInitialFlowId}
          triage={flowAssistantTriage}
          onPatientUpdated={updated => {
            setPatient(updated);
            onPatientUpdated();
          }}
          onClose={() => {
            setShowDecisionFlowAssistant(false);
            setFlowAssistantInitialFlowId(undefined);
            setFlowAssistantTriage(undefined);
          }}
        />
      )}

      {/* --- Register Session Modal --- */}
      {showSessionModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-2xl p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 max-h-[95vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1 font-display">
              <Sparkles className="h-4.5 w-4.5 text-teal-600" />
              Registrar Nueva Sesión Clínica y Evolución (Cifrado E2EE)
            </h3>
            
            <form onSubmit={handleSaveSession} className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Título de la Sesión</label>
                  <input
                    type="text"
                    required
                    value={newSession.title}
                    onChange={(e) => setNewSession({ ...newSession, title: e.target.value })}
                    placeholder="Ej. Sesión 4: Intervención en asertividad..."
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Duración (minutos)</label>
                  <input
                    type="number"
                    value={newSession.durationMinutes}
                    onChange={(e) => setNewSession({ ...newSession, durationMinutes: Number(e.target.value) })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Fecha de la Sesión</label>
                  <input
                    type="date"
                    required
                    value={newSession.date}
                    onChange={(e) => setNewSession({ ...newSession, date: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">Notas Clínicas (Cifradas client-side)</label>
                <InteractiveNoteWriter
                  value={newSession.content}
                  onChange={(text) => setNewSession({ ...newSession, content: text })}
                  placeholder="Comienza a redactar las notas de la evolución clínica..."
                  aiConsent={patient?.aiProcessingConsent === true}
                />
              </div>

              {/* Sección de Diagnóstico CIE-11 */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Book className="h-4 w-4 text-indigo-500" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">¿Asociar Diagnóstico CIE-11 a esta sesión?</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={addDiagnosis}
                    onChange={(e) => {
                      setAddDiagnosis(e.target.checked);
                      if (!e.target.checked) {
                        setDiagnosticCode("");
                        setDiagnosticName("");
                        setDiagnosticSearch("");
                        setValidatedWithTests(false);
                        setSelectedTests([]);
                        setDiagnosticError("");
                      }
                    }}
                    className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-slate-300 rounded cursor-pointer"
                  />
                </div>

                {addDiagnosis && (
                  <div className="space-y-3 pt-2 border-t border-slate-150 dark:border-slate-800">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                      <div className="md:col-span-2 relative">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Buscar o Introducir Código/Nombre</label>
                        <div className="relative">
                          <input
                            type="text"
                            value={diagnosticSearch}
                            onChange={(e) => {
                              setDiagnosticSearch(e.target.value);
                              setDiagnosticCode(e.target.value);
                              setDiagnosticError("");
                            }}
                            placeholder="Ej: Ansiedad, Depresión, 6B00..."
                            className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-sans"
                          />
                          {diagnosticSearch && (
                            <button
                              type="button"
                              onClick={() => {
                                setDiagnosticSearch("");
                                setDiagnosticCode("");
                                setDiagnosticName("");
                              }}
                              className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        {/* Dropdown with live search matches */}
                        {diagnosticSearch && !CIE11_DIAGNOSES.some(d => d.code.toLowerCase() === diagnosticCode.toLowerCase().trim()) && (
                          <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-lg max-h-40 overflow-y-auto z-40 text-xs">
                            {searchCIE11(diagnosticSearch).slice(0, 5).map((diag) => (
                              <button
                                key={diag.code}
                                type="button"
                                onClick={() => {
                                  setDiagnosticCode(diag.code);
                                  setDiagnosticName(diag.name);
                                  setDiagnosticSearch(`[${diag.code}] ${diag.name}`);
                                  setDiagnosticError("");
                                }}
                                className="w-full text-left px-2.5 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-slate-700 dark:text-slate-300 flex items-center justify-between cursor-pointer border-b border-slate-100 dark:border-slate-850 last:border-b-0"
                              >
                                <span><strong className="font-mono">{diag.code}</strong> - {diag.name}</span>
                                <span className="text-[9px] text-slate-400 shrink-0">{diag.chapter}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Código Seleccionado</label>
                        <input
                          type="text"
                          disabled
                          value={diagnosticCode || "Ninguno"}
                          className="w-full px-2.5 py-1.5 border border-slate-150 dark:border-slate-800 rounded text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono font-bold"
                        />
                      </div>
                    </div>

                    {diagnosticError && (
                      <div className="p-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-250 dark:border-amber-900/30 rounded text-[10px] text-amber-700 dark:text-amber-400 flex items-start gap-1.5 leading-normal">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <div className="w-full">
                          <p className="font-bold">Sugerencia de Búsqueda / Advertencia</p>
                          <p>{diagnosticError}</p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {searchCIE11(diagnosticSearch || "ansiedad").slice(0, 3).map((diag) => (
                              <button
                                key={`sug-${diag.code}`}
                                type="button"
                                onClick={() => {
                                  setDiagnosticCode(diag.code);
                                  setDiagnosticName(diag.name);
                                  setDiagnosticSearch(`[${diag.code}] ${diag.name}`);
                                  setDiagnosticError("");
                                }}
                                className="px-1.5 py-0.5 bg-white dark:bg-slate-850 border border-amber-200 dark:border-amber-800/65 rounded text-[9px] text-amber-800 dark:text-amber-300 font-bold hover:bg-amber-100 cursor-pointer"
                              >
                                Usar {diag.code}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Validated with tests SÍ / NO Selector */}
                    <div className="space-y-1 bg-slate-100/50 dark:bg-slate-900/30 p-2 border border-slate-150 dark:border-slate-800 rounded">
                      <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                        ¿Se ha validado el diagnóstico con pruebas clínicas y tests psicológicos?
                      </label>
                      <div className="flex gap-4 text-xs font-semibold pt-0.5">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="validatedWithTests"
                            checked={validatedWithTests === true}
                            onChange={() => setValidatedWithTests(true)}
                            className="h-3.5 w-3.5 text-teal-600 focus:ring-teal-500 border-slate-300"
                          />
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">Sí, validado con pruebas</span>
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="validatedWithTests"
                            checked={validatedWithTests === false}
                            onChange={() => {
                              setValidatedWithTests(false);
                              setSelectedTests([]);
                            }}
                            className="h-3.5 w-3.5 text-teal-600 focus:ring-teal-500 border-slate-300"
                          />
                          <span className="text-amber-600 dark:text-amber-400 font-bold">No (Diagnóstico pendiente de validar)</span>
                        </label>
                      </div>
                    </div>

                    {/* If validated, select tests administered */}
                    {validatedWithTests && (
                      <div className="space-y-2 bg-slate-100/55 dark:bg-slate-900/35 p-2.5 border border-slate-150 dark:border-slate-800 rounded">
                        <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider">
                          Pruebas y Tests Administrados (Selecciona al menos uno)
                        </span>
                        {getPatientPassedInstrumentDetails().length === 0 ? (
                          <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-250 dark:border-amber-900/40 rounded text-[9.5px] text-amber-800 dark:text-amber-300 space-y-1">
                            <p className="font-bold flex items-center gap-1">
                              <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                              <span>Sin evaluaciones pasadas registradas</span>
                            </p>
                            <p className="leading-normal">
                              No se han encontrado pruebas o baremos marcados como <strong>"Pasado / Aplicado"</strong> en el historial clínico de este paciente.
                            </p>
                            <p className="leading-normal font-medium text-slate-500 dark:text-slate-400">
                              Primero debes registrar una evaluación como "Pasado" en la pestaña de Evaluaciones para poder validar el diagnóstico con esas pruebas.
                            </p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] max-h-56 overflow-y-auto pr-1">
                            {getPatientPassedInstrumentDetails().map((testDetail) => {
                              const isChecked = selectedTests.includes(testDetail.name);
                              return (
                                <label key={`modal-${testDetail.name}`} className="flex items-start gap-1.5 p-2 border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-900/40 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedTests([...selectedTests, testDetail.name]);
                                      } else {
                                        setSelectedTests(selectedTests.filter(t => t !== testDetail.name));
                                      }
                                    }}
                                    className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500 border-slate-350 rounded mt-0.5 shrink-0"
                                  />
                                  <div className="leading-tight">
                                    <span className="font-semibold text-slate-850 dark:text-slate-200 block text-[10px]">
                                      {testDetail.name}
                                    </span>
                                    <div className="text-[8.5px] text-slate-400 flex flex-col gap-0.5 mt-0.5 font-mono">
                                      <span>Aplicado: {new Date(testDetail.date).toLocaleDateString("es-ES")}</span>
                                      {testDetail.scores && (
                                        <span className="text-teal-600 dark:text-teal-400 font-bold">Baremos: {testDetail.scores}</span>
                                      )}
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1 bg-slate-50 dark:bg-slate-950/40 p-2 border border-slate-200 dark:border-slate-850 rounded">
                  <div className="flex justify-between items-center">
                    <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Puntuación de Evolución</label>
                    <span className="text-[10px] font-bold text-teal-600 bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.2 rounded font-mono">
                      {newSession.evolutionScore}/10
                    </span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={newSession.evolutionScore}
                    onChange={(e) => setNewSession({ ...newSession, evolutionScore: Number(e.target.value) })}
                    className="w-full accent-teal-600 h-1 bg-slate-200 dark:bg-slate-850 rounded-full cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-0.5">Etiquetas (Separadas por comas)</label>
                  <input
                    type="text"
                    value={newSession.tags}
                    onChange={(e) => setNewSession({ ...newSession, tags: e.target.value })}
                    placeholder="Ansiedad, Autoestima, TCC"
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-1.5 pt-2 border-t border-slate-250 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowSessionModal(false)}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs text-slate-600 hover:bg-slate-55"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-xs font-semibold cursor-pointer"
                >
                  Cifrar y Guardar Sesión
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- Schedule Appointment Modal --- */}
      {showScheduleModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-4.5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
              <Calendar className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider font-display">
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

              <div className="flex justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-850 rounded text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-850 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-750 text-white rounded font-bold cursor-pointer transition-all shadow-md shadow-indigo-600/10"
                >
                  Agendar y Notificar Cita
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmación escrita de anonimización (acción irreversible) */}
      {showAnonymizeConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-red-200 dark:border-red-900/50 space-y-3.5">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" />
              <h3 className="text-sm font-bold">Anonimizar paciente (irreversible)</h3>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Se eliminarán nombre, DNI, email, teléfono, fecha de nacimiento y campos personalizados de <strong>{patient.name}</strong>,
              incluyendo su mención en el histórico de auditoría. El historial clínico (notas, diagnósticos, facturas) se conserva sin datos identificativos.
              Esta acción <strong>no se puede deshacer</strong>.
            </p>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Escribe <span className="font-mono text-red-600 dark:text-red-400">ANONIMIZAR</span> para confirmar
              </label>
              <input
                type="text"
                value={anonymizeInput}
                onChange={(e) => setAnonymizeInput(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-red-200 dark:border-red-900/50 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:ring-1 focus:ring-red-500"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => { setShowAnonymizeConfirm(false); setAnonymizeInput(""); }}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={anonymizeInput.trim() !== "ANONIMIZAR"}
                onClick={handleAnonymize}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
              >
                Anonimizar definitivamente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación de borrado de evaluación (con aviso de diagnósticos vinculados) */}
      {deletingEvaluation && (() => {
        const linkedDiagnoses = findDiagnosesValidatedByEvaluation(deletingEvaluation, patient.diagnoses || []);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="text-sm font-bold">Eliminar evaluación</h3>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Vas a eliminar la evaluación del <strong>{new Date(deletingEvaluation.date).toLocaleDateString("es-ES")}</strong>
                {" "}({deletingEvaluation.tests || "sin instrumentos"}).
              </p>

              {linkedDiagnoses.length > 0 && (
                <div className="p-2.5 bg-red-50/80 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 rounded-md text-[10.5px] text-red-800 dark:text-red-300 space-y-1">
                  <p className="font-bold">⚠ Hay diagnósticos validados con pruebas de esta evaluación:</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {linkedDiagnoses.map(d => (
                      <li key={d.id}><span className="font-mono font-bold">{d.code}</span> — {d.name}</li>
                    ))}
                  </ul>
                  <p>Su validación quedará apuntando a pruebas que ya no constan en el expediente.</p>
                </div>
              )}

              <div className="flex justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setDeletingEvaluation(null)}
                  className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteEvaluation}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
                >
                  Eliminar evaluación
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Adenda a una nota clínica (corrección/ampliación fechada; la nota original no se edita) */}
      {addendumNoteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileText className="h-4 w-4 text-teal-600" />
              Añadir adenda a la nota
            </h3>
            <p className="text-[11px] text-slate-500 leading-snug">
              La nota original no se modifica (integridad de la historia clínica). La adenda se guarda cifrada y fechada aparte.
            </p>
            <textarea
              rows={4}
              value={addendumText}
              onChange={(e) => setAddendumText(e.target.value)}
              placeholder="Ej: Corrección del 5/7 — el dato de..."
              className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => { setAddendumNoteId(null); setAddendumText(""); }}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!addendumText.trim() || savingAddendum}
                onClick={async () => {
                  const note = notes.find(n => n.id === addendumNoteId);
                  if (!note) return;
                  setSavingAddendum(true);
                  try {
                    await addEncryptedAddendum(note, addendumText, cryptoKey);
                    localDB.addAuditLog({
                      patientId,
                      patientName: patient.name,
                      action: "nota_modificada",
                      details: `Adenda añadida a la nota "${note.title}" del ${new Date(note.date).toLocaleDateString("es-ES")}.`,
                    });
                    setAddendumNoteId(null);
                    setAddendumText("");
                    loadPatientData();
                  } finally {
                    setSavingAddendum(false);
                  }
                }}
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
              >
                {savingAddendum ? "Guardando…" : "Guardar adenda"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
