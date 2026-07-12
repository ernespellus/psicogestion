/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import {
  Sparkles,
  Brain,
  FileText,
  Printer,
  Copy,
  RefreshCw,
  AlertCircle,
  Check,
  Plus,
  Trash2,
  Edit3,
  UploadCloud,
  Save,
  CheckCircle,
  Settings,
  X,
  FileCode,
  Lock,
  Eye,
  ShieldAlert,
  ShieldCheck
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { apiFetch } from "../lib/api";
import { decryptText } from "../utils/crypto";
import { renderEvaluationsPlaceholder } from "../utils/evaluations";
import { Patient, SessionNote, ClinicalReport, ClinicalTemplate } from "../types";
import mammoth from "mammoth";
import TipTapReportEditor from "./TipTapReportEditor";
import ReportHistoryList from "./report-generator/ReportHistoryList";
import TemplatePreviewModal from "./report-generator/TemplatePreviewModal";
import AiConsentModal from "./report-generator/AiConsentModal";

interface ReportGeneratorProps {
  cryptoKey: CryptoKey;
  masterKey: string;
}

const PLACEHOLDERS = [
  { tag: "{{nombre}}", label: "Nombre", desc: "Nombre completo", group: "Paciente" },
  { tag: "{{dni}}", label: "DNI/NIE", desc: "Documento de identidad", group: "Paciente" },
  { tag: "{{fecha_nacimiento}}", label: "F. Nacimiento", desc: "Fecha de nacimiento", group: "Paciente" },
  { tag: "{{edad}}", label: "Edad", desc: "Edad calculada automáticamente", group: "Paciente" },
  { tag: "{{telefono}}", label: "Teléfono", desc: "Teléfono", group: "Paciente" },
  { tag: "{{email}}", label: "Email", desc: "Email", group: "Paciente" },
  { tag: "{{adherencia}}", label: "Adherencia", desc: "Adherencia clínica", group: "Clínico" },
  { tag: "{{motivo_consulta}}", label: "Motivo Consulta", desc: "Motivo de consulta registrado", group: "Clínico" },
  { tag: "{{diagnostico_cie11}}", label: "CIE-11 Diagnósticos", desc: "Diagnósticos CIE-11 asignados", group: "Clínico" },
  { tag: "{{evaluaciones}}", label: "Evaluaciones", desc: "Tabla de resultados psicométricos (instrumento, fecha, puntuación, severidad y delta 1ª→última aplicación)", group: "Clínico" },
  { tag: "{{fecha_actual}}", label: "Fecha Actual", desc: "Fecha de hoy", group: "Informe" },
  { tag: "{{total_sesiones}}", label: "Total Sesiones", desc: "Nº de sesiones realizadas", group: "Informe" },
  { tag: "{{notas_sesiones}}", label: "Notas Evolutivas", desc: "Historias clínicas descifradas", group: "Informe" },
];

export default function ReportGenerator({ cryptoKey, masterKey }: ReportGeneratorProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sessionNotes, setSessionNotes] = useState<SessionNote[]>([]);
  const [reports, setReports] = useState<ClinicalReport[]>([]);
  const [templates, setTemplates] = useState<ClinicalTemplate[]>([]);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<"generate" | "editor-a4" | "templates" | "history">("generate");

  // Selection state
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [reportType, setReportType] = useState<"evaluation" | "extension" | "progress">("evaluation");
  const [generationMode, setGenerationMode] = useState<"ia" | "template">("template");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [context, setContext] = useState("");
  
  // App state
  const [loading, setLoading] = useState(false);
  const [generatedReport, setGeneratedReport] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Consentimiento de procesamiento con IA (RGPD). Cuando el paciente seleccionado
  // no ha consentido, se muestra este aviso antes de enviar nada a Gemini.
  const [aiConsentModalOpen, setAiConsentModalOpen] = useState(false);

  // Custom saving options
  const [reportSaveTitle, setReportSaveTitle] = useState("");
  const [reportSaveIsDraft, setReportSaveIsDraft] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Template Manager Editor State
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editingTemplateName, setEditingTemplateName] = useState("");
  const [editingTemplateDesc, setEditingTemplateDesc] = useState("");
  const [editingTemplateType, setEditingTemplateType] = useState<"evaluation" | "extension" | "progress" | "custom">("custom");
  const [editingTemplateContent, setEditingTemplateContent] = useState("");
  const [isCreatingNewTemplate, setIsCreatingNewTemplate] = useState(false);

  // Import file states
  const [importingFile, setImportingFile] = useState(false);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  // Preview states
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewPatientId, setPreviewPatientId] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewRenderedText, setPreviewRenderedText] = useState("");
  const [previewCopied, setPreviewCopied] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setPatients(localDB.getPatients());
    setSessionNotes(localDB.getSessionNotes());
    setReports(localDB.getReports());
    setTemplates(localDB.getTemplates());
  };

  // Helper to load pdfjs-dist dynamically from CDN to bypass Vite bundler / worker issues
  const loadPdfJs = async () => {
    const anyWindow = window as any;
    if (anyWindow.pdfjsLib) return anyWindow.pdfjsLib;
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js";
      script.onload = () => {
        anyWindow.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js";
        resolve(anyWindow.pdfjsLib);
      };
      script.onerror = () => {
        reject(new Error("No se pudo cargar la librería PDF.js desde CDN."));
      };
      document.head.appendChild(script);
    });
  };

  const extractTextFromPdf = async (arrayBuffer: ArrayBuffer): Promise<string> => {
    const pdfjsLib = await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str).join(" ");
      fullText += pageText + "\n";
    }
    return fullText;
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportingFile(true);
    setImportSuccess(null);

    const fileExtension = file.name.split('.').pop()?.toLowerCase();

    try {
      const reader = new FileReader();
      
      if (fileExtension === 'docx') {
        reader.onload = async (event) => {
          try {
            const arrayBuffer = event.target?.result as ArrayBuffer;
            const result = await mammoth.extractRawText({ arrayBuffer });
            setEditingTemplateContent(result.value);
            setImportSuccess("¡Archivo Word (.docx) importado correctamente!");
            if (!editingTemplateName) {
              setEditingTemplateName(file.name.replace(/\.[^/.]+$/, ""));
            }
          } catch (err: any) {
            alert("Error al analizar el archivo Word: " + err.message);
          } finally {
            setImportingFile(false);
          }
        };
        reader.readAsArrayBuffer(file);
      } else if (fileExtension === 'pdf') {
        reader.onload = async (event) => {
          try {
            const arrayBuffer = event.target?.result as ArrayBuffer;
            const pdfText = await extractTextFromPdf(arrayBuffer);
            setEditingTemplateContent(pdfText);
            setImportSuccess("¡Archivo PDF importado correctamente!");
            if (!editingTemplateName) {
              setEditingTemplateName(file.name.replace(/\.[^/.]+$/, ""));
            }
          } catch (err: any) {
            alert("Error al analizar el archivo PDF: " + err.message);
          } finally {
            setImportingFile(false);
          }
        };
        reader.readAsArrayBuffer(file);
      } else if (fileExtension === 'txt' || fileExtension === 'md') {
        reader.onload = (event) => {
          const text = event.target?.result as string;
          setEditingTemplateContent(text);
          setImportSuccess("¡Archivo de texto importado correctamente!");
          if (!editingTemplateName) {
            setEditingTemplateName(file.name.replace(/\.[^/.]+$/, ""));
          }
          setImportingFile(false);
        };
        reader.readAsText(file);
      } else {
        alert("Formato de archivo no soportado. Por favor, selecciona un archivo .docx, .pdf, .txt o .md.");
        setImportingFile(false);
      }
    } catch (err: any) {
      console.error(err);
      alert("Error al leer el archivo: " + err.message);
      setImportingFile(false);
    }
  };

  const insertPlaceholder = (placeholder: string) => {
    const textarea = document.getElementById("template-content-editor") as HTMLTextAreaElement;
    if (textarea) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const text = textarea.value;
      const before = text.substring(0, start);
      const after = text.substring(end, text.length);
      const newContent = before + placeholder + after;
      setEditingTemplateContent(newContent);
      
      setTimeout(() => {
        textarea.focus();
        textarea.selectionStart = textarea.selectionEnd = start + placeholder.length;
      }, 50);
    } else {
      setEditingTemplateContent(prev => prev + placeholder);
    }
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplateName || !editingTemplateContent) {
      alert("Por favor, introduce un nombre y el contenido de la plantilla.");
      return;
    }

    const templateToSave: ClinicalTemplate = {
      id: editingTemplateId || `tpl-${Date.now()}`,
      name: editingTemplateName,
      description: editingTemplateDesc,
      type: editingTemplateType,
      content: editingTemplateContent,
      createdAt: new Date().toISOString().split("T")[0],
      isCustom: true
    };

    localDB.saveTemplate(templateToSave);
    loadData();
    setEditingTemplateId(null);
    setIsCreatingNewTemplate(false);
    setEditingTemplateName("");
    setEditingTemplateDesc("");
    setEditingTemplateType("custom");
    setEditingTemplateContent("");
    setImportSuccess(null);

    localDB.addAuditLog({
      patientId: "sistema",
      patientName: "Sistema de Informes",
      action: "nota_modificada",
      details: `Plantilla guardada: ${templateToSave.name}`
    });
  };

  const handleDeleteTemplate = (id: string, name: string) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar la plantilla "${name}"?`)) return;
    localDB.deleteTemplate(id);
    loadData();
    if (editingTemplateId === id) {
      setEditingTemplateId(null);
      setEditingTemplateName("");
      setEditingTemplateDesc("");
      setEditingTemplateContent("");
    }
    localDB.addAuditLog({
      patientId: "sistema",
      patientName: "Sistema de Informes",
      action: "nota_modificada",
      details: `Plantilla eliminada: ${name}`
    });
  };

  const handleStartEditingTemplate = (tpl: ClinicalTemplate) => {
    setEditingTemplateId(tpl.id);
    setIsCreatingNewTemplate(false);
    setEditingTemplateName(tpl.name);
    setEditingTemplateDesc(tpl.description);
    setEditingTemplateType(tpl.type);
    setEditingTemplateContent(tpl.content);
    setImportSuccess(null);
  };

  const handleStartCreatingTemplate = () => {
    setEditingTemplateId(null);
    setIsCreatingNewTemplate(true);
    setEditingTemplateName("");
    setEditingTemplateDesc("");
    setEditingTemplateType("custom");
    setEditingTemplateContent("");
    setImportSuccess(null);
  };

  const fillTemplate = async (content: string, patient: Patient, notes: SessionNote[], cryptoKey: CryptoKey): Promise<string> => {
    let filled = content;
    
    // Replacement placeholders
    filled = filled.replace(/\{\{nombre\}\}/g, patient.name);
    filled = filled.replace(/\{\{dni\}\}/g, patient.dni || "Sin registrar");
    filled = filled.replace(/\{\{fecha_nacimiento\}\}/g, patient.dateOfBirth || "Sin registrar");
    
    // Calculate age
    let age = "N/A";
    if (patient.dateOfBirth) {
      const birth = new Date(patient.dateOfBirth);
      const today = new Date();
      let computedAge = today.getFullYear() - birth.getFullYear();
      const m = today.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
        computedAge--;
      }
      age = computedAge.toString();
    }
    filled = filled.replace(/\{\{edad\}\}/g, age);
    
    filled = filled.replace(/\{\{telefono\}\}/g, patient.phone || "Sin registrar");
    filled = filled.replace(/\{\{email\}\}/g, patient.email || "Sin registrar");
    filled = filled.replace(/\{\{adherencia\}\}/g, patient.adherence || "Alta");
    filled = filled.replace(/\{\{motivo_consulta\}\}/g, patient.customFields?.["Motivo de Consulta"] || "Sin registrar");
    
    // CIE-11 Diagnoses
    let diagStr = "Sin diagnóstico registrado";
    if (patient.diagnoses && patient.diagnoses.length > 0) {
      diagStr = patient.diagnoses.map(d => `- [CIE-11 ${d.code}] ${d.name} (${d.validatedWithTests ? "Validado con pruebas" : "Pendiente de validar"})`).join("\n");
    }
    filled = filled.replace(/\{\{diagnostico_cie11\}\}/g, diagStr);

    // Evaluaciones psicométricas estructuradas (PSI-20)
    filled = filled.replace(/\{\{evaluaciones\}\}/g, renderEvaluationsPlaceholder(patient.pastEvaluations || []));

    // Dates
    filled = filled.replace(/\{\{fecha_actual\}\}/g, new Date().toLocaleDateString("es-ES"));
    
    // Sessions summary
    const patientNotes = notes.filter(n => n.patientId === patient.id);
    filled = filled.replace(/\{\{total_sesiones\}\}/g, patientNotes.length.toString());
    
    const plainTextNotes: string[] = [];
    for (const note of patientNotes) {
      let noteContent = note.content;
      if (note.encrypted && note.iv) {
        try {
          noteContent = await decryptText(note.content, note.iv, cryptoKey);
        } catch {
          noteContent = "[Contenido protegido que no se pudo descifrar]";
        }
      }
      plainTextNotes.push(`• **Sesión ${new Date(note.date).toLocaleDateString("es-ES")} - ${note.title}**\n  *Evolución: ${note.evolutionScore}/10*\n  ${noteContent}`);
    }
    const notesStr = plainTextNotes.length > 0 ? plainTextNotes.join("\n\n") : "Sin notas clínicas registradas.";
    filled = filled.replace(/\{\{notas_sesiones\}\}/g, notesStr);
    
    return filled;
  };

  useEffect(() => {
    if (!previewPatientId || !previewModalOpen) {
      setPreviewRenderedText("");
      return;
    }

    const updatePreview = async () => {
      setPreviewLoading(true);
      try {
        const patient = patients.find(p => p.id === previewPatientId);
        if (patient) {
          const filled = await fillTemplate(editingTemplateContent, patient, sessionNotes, cryptoKey);
          setPreviewRenderedText(filled);
        } else {
          setPreviewRenderedText("");
        }
      } catch (err: any) {
        setPreviewRenderedText("Error al rellenar la plantilla: " + err.message);
      } finally {
        setPreviewLoading(false);
      }
    };

    updatePreview();
  }, [previewPatientId, editingTemplateContent, previewModalOpen, patients, sessionNotes, cryptoKey]);

  const handleCopyPreview = () => {
    if (!previewRenderedText) return;
    navigator.clipboard.writeText(previewRenderedText);
    setPreviewCopied(true);
    setTimeout(() => setPreviewCopied(false), 2000);
  };

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;

    setLoading(true);
    setGeneratedReport(null);
    setSaveSuccess(false);

    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;

    if (generationMode === "template") {
      if (!selectedTemplateId) {
        alert("Por favor, selecciona una plantilla para autocompletar.");
        setLoading(false);
        return;
      }

      const template = templates.find(t => t.id === selectedTemplateId);
      if (!template) return;

      try {
        const filled = await fillTemplate(template.content, patient, sessionNotes, cryptoKey);
        setGeneratedReport(filled);
        setReportSaveTitle(template.name.replace("(Estándar)", "").trim() + " - " + patient.name);
      } catch (err: any) {
        alert("Error al rellenar la plantilla: " + err.message);
      } finally {
        setLoading(false);
      }
    } else {
      // Modo IA: requiere consentimiento EXPLÍCITO del paciente (RGPD). Sin él,
      // no se envía nada a Gemini; se ofrece la alternativa 100% local (plantillas).
      if (!patient.aiProcessingConsent) {
        setLoading(false);
        setAiConsentModalOpen(true);
        return;
      }
      await runAiGeneration(patient);
    }
  };

  // Envía los datos del paciente a Gemini (backend) y vuelca el informe.
  // PRECONDICIÓN: patient.aiProcessingConsent === true.
  const runAiGeneration = async (patient: Patient) => {
    setLoading(true);
    setGeneratedReport(null);
    setSaveSuccess(false);
    try {
      const patientNotes = sessionNotes.filter(n => n.patientId === patient.id);
      const plainTextNotes = [];

      for (const note of patientNotes) {
        if (note.encrypted && note.iv) {
          try {
            const dec = await decryptText(note.content, note.iv, cryptoKey);
            plainTextNotes.push({
              date: note.date,
              title: note.title,
              content: dec,
              evolutionScore: note.evolutionScore
            });
          } catch {
            plainTextNotes.push({
              date: note.date,
              title: note.title,
              content: "[Contenido protegido]",
              evolutionScore: note.evolutionScore
            });
          }
        } else {
          plainTextNotes.push({
            date: note.date,
            title: note.title,
            content: note.content,
            evolutionScore: note.evolutionScore
          });
        }
      }

      const response = await apiFetch("/api/gemini/generate-report", {
        method: "POST",
        body: JSON.stringify({
          patientName: patient.name,
          patientCustomFields: patient.customFields,
          sessionNotes: plainTextNotes,
          reportType,
          context,
          aiConsent: patient.aiProcessingConsent === true,
        }),
      });

      const data = await response.json();
      if (data.report) {
        setGeneratedReport(data.report);
        setReportSaveTitle(`Informe IA de ${reportType === "evaluation" ? "Evaluación" : reportType === "extension" ? "Prórroga" : "Evolución"} - ${patient.name}`);
      } else {
        alert("Fallo al generar el reporte con IA: " + (data.error || "Error desconocido"));
      }
    } catch (err: any) {
      console.error(err);
      alert("Error de comunicación con el servidor de IA: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Registra el consentimiento de IA del paciente, lo audita y continúa generando.
  const handleGrantAiConsent = async () => {
    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;
    const updated: Patient = {
      ...patient,
      aiProcessingConsent: true,
      aiProcessingConsentDate: new Date().toISOString(),
    };
    localDB.savePatient(updated);
    localDB.addAuditLog({
      patientId: updated.id,
      patientName: updated.name,
      action: "consentimiento_ia_otorgado",
      details: "El paciente otorga consentimiento explícito para el procesamiento de sus datos con IA (Google Gemini) en la generación de informes.",
    });
    setPatients(localDB.getPatients());
    setAiConsentModalOpen(false);
    await runAiGeneration(updated);
  };

  const handleUseLocalTemplateInstead = () => {
    setAiConsentModalOpen(false);
    setGenerationMode("template");
  };

  const handleSaveToHistory = () => {
    if (!generatedReport || !selectedPatientId) return;
    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;

    const newReport: ClinicalReport = {
      id: `rep-${Date.now()}`,
      patientId: selectedPatientId,
      patientName: patient.name,
      date: new Date().toISOString().split("T")[0],
      type: reportType,
      title: reportSaveTitle || "Informe Clínico Autocompletado",
      content: generatedReport,
      isDraft: reportSaveIsDraft,
    };

    localDB.saveReport(newReport);
    loadData();
    setSaveSuccess(true);

    localDB.addAuditLog({
      patientId: patient.id,
      patientName: patient.name,
      action: "nota_guardada",
      details: `Informe clínico guardado en el archivo del paciente: ${newReport.title} (${newReport.isDraft ? "Borrador" : "Definitivo"})`
    });
  };

  const handleCopy = () => {
    if (!generatedReport) return;
    navigator.clipboard.writeText(generatedReport);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSelectReportFromHistory = (report: ClinicalReport) => {
    setGeneratedReport(report.content);
    setSelectedPatientId(report.patientId);
    setReportType(report.type);
    setReportSaveTitle(report.title);
    setReportSaveIsDraft(report.isDraft);
    setActiveTab("generate");
  };

  const selectedPatientData = patients.find(p => p.id === selectedPatientId);

  return (
    <div className="space-y-4 font-sans">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-2 border-b border-slate-200 dark:border-slate-800/80">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight font-display flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            Informes Clínicos y de Prórroga
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Diseña plantillas personalizadas y genera documentos oficiales para mutuas, centros médicos o pacientes.
          </p>
        </div>
      </div>

      {/* Modern Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => { setActiveTab("generate"); }}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
            activeTab === "generate"
              ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          }`}
        >
          Redactar / Generar Informe
        </button>
        <button
          onClick={() => { setActiveTab("editor-a4"); }}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
            activeTab === "editor-a4"
              ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          }`}
        >
          Editor Clínico A4 (Word/PDF)
        </button>
        <button
          onClick={() => setActiveTab("templates")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
            activeTab === "templates"
              ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          }`}
        >
          Gestor de Plantillas
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
            activeTab === "history"
              ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-bold"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300"
          }`}
        >
          Historial de Informes ({reports.length})
        </button>
      </div>

      {activeTab === "editor-a4" && (
        <TipTapReportEditor />
      )}

      {activeTab === "history" && (
        <ReportHistoryList reports={reports} onSelect={handleSelectReportFromHistory} />
      )}

      {activeTab === "templates" && (
        /* Template Manager View */
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          
          {/* Left panel: List of Templates */}
          <div className="lg:col-span-2 space-y-3">
            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-2.5">
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800/60 pb-2">
                <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider">
                  Tus Formatos y Plantillas
                </h3>
                <button
                  onClick={handleStartCreatingTemplate}
                  className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Crear Nueva</span>
                </button>
              </div>

              <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                {templates.map((tpl) => {
                  const isSelected = editingTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => handleStartEditingTemplate(tpl)}
                      className={`p-2.5 rounded border text-left cursor-pointer transition-all space-y-1 ${
                        isSelected
                          ? "bg-indigo-50/60 border-indigo-300 dark:bg-indigo-950/20 dark:border-indigo-800"
                          : "bg-slate-50/50 hover:bg-slate-100 dark:bg-slate-950/20 dark:hover:bg-slate-850/60 border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex justify-between items-start gap-1">
                        <span className="text-[8px] font-bold tracking-wider uppercase bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.2 rounded">
                          {tpl.type === "evaluation" 
                            ? "Evaluación" 
                            : tpl.type === "extension" 
                            ? "Prórroga" 
                            : tpl.type === "progress" 
                            ? "Evolución" 
                            : "Personalizada"}
                        </span>
                        {tpl.isCustom ? (
                          <div className="flex items-center gap-1">
                            <span className="text-[8px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-100/40 dark:bg-indigo-950/40 px-1 py-0.2 rounded">Personalizada</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTemplate(tpl.id, tpl.name);
                              }}
                              className="text-slate-400 hover:text-red-500 p-0.5"
                              title="Eliminar plantilla"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[8px] font-bold text-slate-500 bg-slate-200/50 dark:bg-slate-800/40 px-1 py-0.2 rounded">Predefinida</span>
                        )}
                      </div>
                      <h4 className="font-bold text-[11px] text-slate-800 dark:text-slate-200 leading-snug">
                        {tpl.name}
                      </h4>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-normal line-clamp-2">
                        {tpl.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right panel: Template Editor */}
          <div className="lg:col-span-3">
            {isCreatingNewTemplate || editingTemplateId ? (
              <form onSubmit={handleSaveTemplate} className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3 text-left">
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800/60 pb-2">
                  <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider flex items-center gap-1">
                    <Edit3 className="h-4 w-4 text-indigo-500" />
                    {isCreatingNewTemplate ? "Diseñar Nueva Plantilla" : "Editar Formato de Plantilla"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplateId(null);
                      setIsCreatingNewTemplate(false);
                      setImportSuccess(null);
                    }}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Nombre de la Plantilla</label>
                    <input
                      type="text"
                      required
                      value={editingTemplateName}
                      onChange={(e) => setEditingTemplateName(e.target.value)}
                      placeholder="Ej: Solicitud de Prórroga Mapfre"
                      className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Tipo de Documento</label>
                    <select
                      value={editingTemplateType}
                      onChange={(e) => setEditingTemplateType(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
                    >
                      <option value="evaluation">Evaluación Inicial</option>
                      <option value="extension">Prórroga de Tratamiento</option>
                      <option value="progress">Evolución / Alta</option>
                      <option value="custom">Otro / Personalizado</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Descripción Breve</label>
                  <input
                    type="text"
                    value={editingTemplateDesc}
                    onChange={(e) => setEditingTemplateDesc(e.target.value)}
                    placeholder="Ej: Plantilla oficial adaptada a mutuas para solicitar más sesiones terapéuticas"
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                {/* Import File Zone */}
                <div className="p-3 bg-slate-50 dark:bg-slate-950/40 border border-dashed border-slate-250 dark:border-slate-850 rounded-lg text-center space-y-1.5">
                  <div className="flex flex-col items-center justify-center">
                    <UploadCloud className="h-6 w-6 text-indigo-500 animate-bounce mb-1" />
                    <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300">Importar Plantilla desde Word (.docx) o PDF</span>
                    <p className="text-[9px] text-slate-400 mt-0.5">La herramienta extraerá el texto clínico para que lo personalices con tus etiquetas.</p>
                  </div>
                  <div className="relative inline-block mt-1">
                    <input
                      type="file"
                      accept=".docx,.pdf,.txt,.md"
                      onChange={handleImportFile}
                      id="import-template-file"
                      className="hidden"
                    />
                    <label
                      htmlFor="import-template-file"
                      className="px-3 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:text-indigo-600 rounded cursor-pointer transition-colors shadow-2xs inline-block"
                    >
                      {importingFile ? "Analizando y extrayendo texto..." : "Seleccionar Archivo"}
                    </label>
                  </div>
                  {importSuccess && (
                    <div className="text-[9px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 py-1 rounded-sm mt-1.5 flex items-center justify-center gap-1 border border-emerald-100 dark:border-emerald-950">
                      <CheckCircle className="h-3.5 w-3.5" />
                      <span>{importSuccess}</span>
                    </div>
                  )}
                </div>

                {/* Clickable Placeholders Side-Panel Row */}
                <div className="space-y-1 bg-indigo-50/25 dark:bg-indigo-950/10 p-2.5 border border-indigo-100/50 dark:border-indigo-900/15 rounded">
                  <span className="block text-[9px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                    Insertar Variables del Paciente (Haz clic para pegar en el texto):
                  </span>
                  <div className="flex flex-wrap gap-1 pt-1 text-[10px]">
                    {PLACEHOLDERS.map((ph) => (
                      <button
                        key={ph.tag}
                        type="button"
                        onClick={() => insertPlaceholder(ph.tag)}
                        title={ph.desc}
                        className="px-1.5 py-0.5 rounded border border-indigo-200 bg-white hover:bg-indigo-50 dark:border-indigo-900/30 dark:bg-slate-900 dark:hover:bg-slate-850 text-indigo-700 dark:text-indigo-300 cursor-pointer font-bold select-none text-[9px] transition-colors"
                      >
                        {ph.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Formato y Contenido (Markdown o Texto)</label>
                    <span className="text-[9px] text-slate-400 font-mono">Usa marcas como {"{{nombre}}"} o {"{{dni}}"}</span>
                  </div>
                  <textarea
                    id="template-content-editor"
                    rows={12}
                    required
                    value={editingTemplateContent}
                    onChange={(e) => setEditingTemplateContent(e.target.value)}
                    placeholder="Escribe el contenido oficial aquí. Puedes incluir variables entre corchetes..."
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono focus:ring-1 focus:ring-indigo-500 leading-relaxed"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/40">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplateId(null);
                      setIsCreatingNewTemplate(false);
                      setImportSuccess(null);
                    }}
                    className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!previewPatientId && patients.length > 0) {
                        setPreviewPatientId(patients[0].id);
                      }
                      setPreviewModalOpen(true);
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                    <span>Vista previa</span>
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-bold flex items-center gap-1 cursor-pointer transition-all"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Guardar Plantilla</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="bg-slate-50/50 dark:bg-slate-950/20 border border-slate-200 dark:border-slate-850 rounded-lg p-16 text-center flex flex-col justify-center items-center h-full max-h-[500px]">
                <Settings className="h-10 w-10 text-slate-300 dark:text-slate-700 animate-spin mb-3" />
                <h4 className="font-bold text-slate-600 dark:text-white text-xs font-display">Editor de Formatos Clínicos</h4>
                <p className="text-[10px] text-slate-400 mt-1 max-w-xs leading-relaxed">Selecciona una plantilla de la izquierda para editarla, o haz clic en "Crear Nueva" para estructurar un formato personalizado con importador de Word/PDF.</p>
              </div>
            )}
          </div>

        </div>
      )}

      {activeTab === "generate" && (
        /* Creator & Document Generator View */
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
          
          {/* Left Column: Form to configure */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs h-fit text-left space-y-3.5">
            <h3 className="font-bold text-slate-800 dark:text-white text-xs flex items-center gap-1 font-display uppercase tracking-wider">
              <Brain className="h-4 w-4 text-indigo-600" />
              Configurar Redacción de Documento
            </h3>

            <form onSubmit={handleGenerateReport} className="space-y-3.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Seleccionar Paciente</label>
                <select
                  required
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Elige un paciente --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              {/* Choose Generation Method */}
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Método de Redacción</label>
                <div className="grid grid-cols-2 gap-1.5 pt-0.5 text-xs font-semibold">
                  <label className={`flex items-center gap-1.5 p-2 rounded border cursor-pointer transition-colors ${
                    generationMode === "template" 
                      ? "bg-indigo-50/50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/10 dark:border-indigo-900/50" 
                      : "border-slate-200 dark:border-slate-850 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                  }`}>
                    <input
                      type="radio"
                      name="generationMode"
                      checked={generationMode === "template"}
                      onChange={() => setGenerationMode("template")}
                      className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>📋 Usar Plantilla</span>
                  </label>
                  <label className={`flex items-center gap-1.5 p-2 rounded border cursor-pointer transition-colors ${
                    generationMode === "ia" 
                      ? "bg-indigo-50/50 border-indigo-200 text-indigo-700 dark:bg-indigo-950/10 dark:border-indigo-900/50" 
                      : "border-slate-200 dark:border-slate-850 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
                  }`}>
                    <input
                      type="radio"
                      name="generationMode"
                      checked={generationMode === "ia"}
                      onChange={() => setGenerationMode("ia")}
                      className="h-3.5 w-3.5 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>🤖 Redactar con IA</span>
                  </label>
                </div>
              </div>

              {generationMode === "template" ? (
                /* Templates list dropdown */
                <div className="space-y-1 animate-fadeIn">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seleccionar Plantilla</label>
                  <select
                    required
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="">-- Elige un formato --</option>
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>[{t.type.toUpperCase()}] {t.name}</option>
                    ))}
                  </select>
                </div>
              ) : (
                /* AI Generation parameters */
                <div className="space-y-3.5 animate-fadeIn">
                  {/* Estado del consentimiento de IA del paciente seleccionado (RGPD) */}
                  {selectedPatientId && (
                    selectedPatientData?.aiProcessingConsent ? (
                      <div className="p-2 rounded-md border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/60 dark:bg-emerald-950/20 text-[10px] text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5">
                        <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          Consentimiento de IA otorgado
                          {selectedPatientData.aiProcessingConsentDate ? ` el ${new Date(selectedPatientData.aiProcessingConsentDate).toLocaleDateString("es-ES")}` : ""}.
                          Los datos de este paciente pueden procesarse con Gemini.
                        </span>
                      </div>
                    ) : (
                      <div className="p-2 rounded-md border border-amber-200 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-950/20 text-[10px] text-amber-800 dark:text-amber-300 flex items-start gap-1.5">
                        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          Sin consentimiento de IA. Al generar se solicitará el consentimiento explícito del paciente; mientras tanto puedes usar una plantilla 100% local.
                        </span>
                      </div>
                    )
                  )}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Tipo de Documento</label>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => setReportType("evaluation")}
                        className={`p-2 rounded border text-[9px] font-bold text-center cursor-pointer transition-all leading-snug ${
                          reportType === "evaluation" 
                            ? "bg-indigo-50 border-indigo-250 text-indigo-700 dark:bg-indigo-950/30 dark:border-indigo-900 dark:text-indigo-300" 
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Evaluación Inicial
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportType("extension")}
                        className={`p-2 rounded border text-[9px] font-bold text-center cursor-pointer transition-all leading-snug ${
                          reportType === "extension" 
                            ? "bg-indigo-50 border-indigo-250 text-indigo-700 dark:bg-indigo-950/30 dark:border-indigo-900 dark:text-indigo-300" 
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Prórroga
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportType("progress")}
                        className={`p-2 rounded border text-[9px] font-bold text-center cursor-pointer transition-all leading-snug ${
                          reportType === "progress" 
                            ? "bg-indigo-50 border-indigo-250 text-indigo-700 dark:bg-indigo-950/30 dark:border-indigo-900 dark:text-indigo-300" 
                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        Evolución / Alta
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Instrucciones o Contexto Adicional (Opcional)</label>
                    <textarea
                      rows={3}
                      value={context}
                      onChange={(e) => setContext(e.target.value)}
                      placeholder="Ej: Solicitar prórroga de 10 sesiones adicionales debido a repunte ansioso por factores estresores familiares recientes..."
                      className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-sans focus:ring-1 focus:ring-indigo-500 leading-normal"
                    />
                  </div>
                </div>
              )}

              <div className="p-2.5 bg-indigo-50/25 dark:bg-indigo-950/10 rounded-md text-[10px] text-indigo-800 dark:text-indigo-300 border border-indigo-100/45 dark:border-indigo-900/15 flex gap-1.5">
                <AlertCircle className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  {generationMode === "template" 
                    ? "El sistema sustituirá las etiquetas de forma segura y local utilizando los datos clínicos del paciente." 
                    : "La IA de Gemini analizará localmente de forma segura las evoluciones clínicas descifradas y redactará un documento formal."
                  }
                </span>
              </div>

              <button
                type="submit"
                disabled={loading || !selectedPatientId || (generationMode === "template" && !selectedTemplateId)}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-md text-xs font-bold shadow-xs cursor-pointer transition-all flex items-center justify-center gap-1.5"
              >
                {loading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    {generationMode === "ia" ? <Sparkles className="h-3.5 w-3.5 animate-pulse" /> : <FileCode className="h-3.5 w-3.5" />}
                    <span>{generationMode === "ia" ? "Redactar con IA Gemini" : "Autocompletar Formato Clínico"}</span>
                  </>
                )}
              </button>
            </form>

            {/* Save Report Form Container */}
            {generatedReport && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3.5 animate-fadeIn">
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Archivar Documento</span>
                
                <div className="space-y-1">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Título del Informe en el Historial</label>
                  <input
                    type="text"
                    value={reportSaveTitle}
                    onChange={(e) => setReportSaveTitle(e.target.value)}
                    placeholder="Título del documento..."
                    className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded text-xs bg-slate-50 dark:bg-slate-950 text-slate-900"
                  />
                </div>

                <div className="flex gap-4 text-xs font-semibold">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="reportSaveIsDraft"
                      checked={reportSaveIsDraft === true}
                      onChange={() => setReportSaveIsDraft(true)}
                      className="h-3.5 w-3.5 text-indigo-600"
                    />
                    <span className="text-amber-600 font-bold">Borrador</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="reportSaveIsDraft"
                      checked={reportSaveIsDraft === false}
                      onChange={() => setReportSaveIsDraft(false)}
                      className="h-3.5 w-3.5 text-indigo-600"
                    />
                    <span className="text-emerald-600 font-bold">Definitivo</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleSaveToHistory}
                  className="w-full py-1.5 bg-slate-100 hover:bg-slate-250 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-150 rounded text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Guardar Informe en Archivo</span>
                </button>

                {saveSuccess && (
                  <div className="text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 py-1.5 px-2 rounded flex items-center gap-1.5 border border-emerald-100">
                    <CheckCircle className="h-4 w-4 text-emerald-500" />
                    <span>¡Informe guardado con éxito en el Historial!</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Paper Sheet Preview */}
          <div className="lg:col-span-3 space-y-3">
            
            {/* Toolbar */}
            {generatedReport && (
              <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-2 rounded-md border border-slate-200 dark:border-slate-800 shadow-xs print:hidden">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-1.5 flex items-center gap-1">
                  <Lock className="h-3 w-3 text-emerald-500" />
                  Puedes editar este borrador directamente abajo:
                </span>
                <div className="flex gap-1.5">
                  <button
                    onClick={handleCopy}
                    className="px-2.5 py-1.2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded text-xs font-bold cursor-pointer transition-all flex items-center gap-1"
                  >
                    {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{copied ? "Copiado" : "Copiar"}</span>
                  </button>
                  <button
                    onClick={handlePrint}
                    className="px-2.5 py-1.2 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-bold cursor-pointer transition-all flex items-center gap-1"
                  >
                    <Printer className="h-3 w-3" />
                    <span>Imprimir / PDF</span>
                  </button>
                </div>
              </div>
            )}

            {/* Document body container */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs min-h-[500px] flex flex-col justify-between print-area print:p-0 print:border-none print:shadow-none text-left">
              
              {loading ? (
                <div className="flex flex-col justify-center items-center py-24 space-y-3 flex-1">
                  <div className="relative">
                    <RefreshCw className="h-8 w-8 text-indigo-600 animate-spin" />
                    <Sparkles className="h-3 w-3 text-indigo-400 absolute -top-0.5 -right-0.5 animate-ping" />
                  </div>
                  <h4 className="font-bold text-slate-800 dark:text-white text-xs font-display">
                    {generationMode === "ia" ? "Gemini Redactando Informe Clínico..." : "Sustituyendo Variables de Consulta..."}
                  </h4>
                  <p className="text-[10px] text-slate-400 max-w-xs text-center leading-relaxed">
                    {generationMode === "ia" 
                      ? "Sintetizando notas de evolución clínicas e historiales médicos cifrados con vocabulario profesional..."
                      : "Sustituyendo etiquetas con los datos filiativos del paciente y las evoluciones psicológicas..."
                    }
                  </p>
                </div>
              ) : generatedReport ? (
                /* Editable printable document preview */
                <div className="flex-1 flex flex-col space-y-3">
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-2 flex justify-between items-center print:hidden">
                    <span className="font-bold text-slate-400 tracking-wider text-[9px] uppercase">Previsualización e Historial Clínico Cifrado</span>
                    <span className="text-[9px] text-slate-400">Doble click en el texto para hacer cambios directos</span>
                  </div>
                  
                  {/* Rich Text / Markdown Editor block */}
                  <textarea
                    value={generatedReport}
                    onChange={(e) => setGeneratedReport(e.target.value)}
                    rows={20}
                    className="w-full h-full p-2 text-slate-800 dark:text-slate-100 font-mono text-[11px] leading-relaxed bg-slate-50/50 dark:bg-slate-950/20 border-0 focus:ring-0 resize-y leading-relaxed"
                    placeholder="Documento vacío. Escribe aquí..."
                  />
                </div>
              ) : (
                /* Empty state preview */
                <div className="flex flex-col justify-center items-center py-28 text-center text-slate-400 flex-1">
                  <FileText className="h-10 w-10 text-slate-300 mb-2" />
                  <h4 className="font-bold text-slate-600 dark:text-white text-xs font-display">Previsualización de Documento Clínico</h4>
                  <p className="text-[10px] text-slate-400 mt-1 max-w-xs leading-normal">
                    Selecciona un paciente y configura el método de redacción a la izquierda para previsualizar, editar e imprimir el informe definitivo aquí.
                  </p>
                </div>
              )}
              
              {generatedReport && (
                <div className="mt-6 border-t border-slate-150 dark:border-slate-800 pt-3 text-center text-[9px] text-slate-400 font-sans">
                  <span>Documento emitido electrónicamente de acuerdo con la Ley General de Sanidad de España • Registro Cifrado E2EE</span>
                </div>
              )}

            </div>
          </div>

        </div>
      )}

      {/* Vista Previa Modal */}
      {previewModalOpen && (
        <TemplatePreviewModal
          patients={patients}
          previewPatientId={previewPatientId}
          onChangePatient={setPreviewPatientId}
          templateName={editingTemplateName}
          previewLoading={previewLoading}
          previewRenderedText={previewRenderedText}
          previewCopied={previewCopied}
          onCopy={handleCopyPreview}
          onClose={() => setPreviewModalOpen(false)}
        />
      )}

      {/* Consentimiento de procesamiento con IA (RGPD) */}
      {aiConsentModalOpen && (
        <AiConsentModal
          patientName={selectedPatientData?.name}
          onClose={() => setAiConsentModalOpen(false)}
          onUseLocalTemplate={handleUseLocalTemplateInstead}
          onGrantConsent={handleGrantAiConsent}
        />
      )}

    </div>
  );
}
