/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { SnippetExtension } from "../utils/snippetExtension";
import { DEFAULT_SNIPPETS } from "../utils/snippets";
import { TableHeader } from "@tiptap/extension-table-header";
import mammoth from "mammoth";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { 
  FileText, 
  Upload, 
  Sparkles, 
  Printer, 
  Trash2, 
  Check, 
  Eye, 
  Heading1, 
  Heading2, 
  Bold, 
  Italic, 
  List, 
  ListOrdered, 
  Plus, 
  Database,
  Grid,
  ChevronDown,
  Info,
  Shield,
  Clock,
  Download
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { renderEvaluationsPlaceholderHtml } from "../utils/evaluations";
import { Patient, ClinicalReport } from "../types";
import { createProtectedPdf, deriveExportPassword, exportPasswordHint } from "../utils/protectedExport";

// TipTap CSS styling overrides to render headers, lists, and tables correctly.
const editorStyles = `
  .ProseMirror {
    outline: none;
    min-height: 24cm;
    font-size: 14px;
    line-height: 1.6;
    font-family: 'Inter', system-ui, sans-serif;
    color: #1e293b;
    padding: 3cm 2.5cm;
  }
  .ProseMirror p {
    margin-bottom: 1.2em;
  }
  .ProseMirror h1 {
    font-size: 20px;
    font-weight: 700;
    margin-top: 1.8em;
    margin-bottom: 0.6em;
    color: #0f172a;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 4px;
    text-transform: uppercase;
    letter-spacing: 0.025em;
  }
  .ProseMirror h2 {
    font-size: 16px;
    font-weight: 600;
    margin-top: 1.6em;
    margin-bottom: 0.5em;
    color: #1e293b;
    letter-spacing: 0.015em;
  }
  .ProseMirror h3 {
    font-size: 14px;
    font-weight: 600;
    margin-top: 1.4em;
    margin-bottom: 0.4em;
    color: #334155;
  }
  .ProseMirror ul {
    list-style-type: disc;
    padding-left: 1.5em;
    margin-bottom: 1.2em;
  }
  .ProseMirror ol {
    list-style-type: decimal;
    padding-left: 1.5em;
    margin-bottom: 1.2em;
  }
  .ProseMirror li {
    margin-bottom: 0.4em;
  }
  .ProseMirror table {
    border-collapse: collapse;
    table-layout: fixed;
    width: 100%;
    margin: 1.5em 0;
    overflow: hidden;
  }
  .ProseMirror td, .ProseMirror th {
    min-width: 1em;
    border: 1px solid #cbd5e1;
    padding: 10px 14px;
    vertical-align: top;
    box-sizing: border-box;
    position: relative;
  }
  .ProseMirror th {
    font-weight: bold;
    text-align: left;
    background-color: #f8fafc;
    color: #334155;
  }
  .ProseMirror blockquote {
    border-left: 4px solid #94a3b8;
    padding-left: 1.2em;
    color: #475569;
    font-style: italic;
    margin: 1.5em 0;
  }
  .dark .ProseMirror {
    color: #e2e8f0;
  }
  .dark .ProseMirror h1 {
    color: #f8fafc;
    border-color: #334155;
  }
  .dark .ProseMirror h2 {
    color: #f1f5f9;
  }
  .dark .ProseMirror td, .dark .ProseMirror th {
    border-color: #334155;
  }
  .dark .ProseMirror th {
    background-color: #1e293b;
    color: #f1f5f9;
  }
  .dark .ProseMirror blockquote {
    border-color: #475569;
    color: #94a3b8;
  }

  /* Target simulated paper size for preview/print alignment */
  @media print {
    .print-a4-paper {
      width: 100% !important;
      min-height: 100% !important;
      padding: 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      border: none !important;
      background: white !important;
      color: black !important;
    }
    .ProseMirror {
      padding: 2cm !important;
      font-size: 12pt !important;
      background: white !important;
      color: black !important;
    }
  }
`;

const VARIABLES = [
  { tag: "{{nombre}}", label: "Nombre", desc: "Nombre completo del paciente" },
  { tag: "{{dni}}", label: "DNI/NIE", desc: "Documento nacional de identidad" },
  { tag: "{{fecha_nacimiento}}", label: "F. Nacimiento", desc: "Fecha de nacimiento registrada" },
  { tag: "{{edad}}", label: "Edad", desc: "Edad actual del paciente" },
  { tag: "{{telefono}}", label: "Teléfono", desc: "Número de teléfono" },
  { tag: "{{email}}", label: "Email", desc: "Correo electrónico" },
  { tag: "{{adherencia}}", label: "Adherencia", desc: "Nivel de adherencia terapéutica" },
  { tag: "{{motivo_consulta}}", label: "Motivo Consulta", desc: "Motivo de consulta principal" },
  { tag: "{{evaluaciones}}", label: "Evaluaciones", desc: "Tabla de resultados psicométricos (instrumento, fecha, puntuación, severidad y delta 1ª→última aplicación)" },
  { tag: "{{fecha_actual}}", label: "Fecha Actual", desc: "Fecha del día de hoy" },
];

const DEFAULT_TEMPLATE = `
<h1 style="text-align: center;">INFORME CLÍNICO DE PSICOLOGÍA</h1>
<p style="text-align: center; font-size: 11px; color: #64748b;"><em>Asistencia Clínica y Seguimiento Psicológico Integral</em></p>

<p><strong>Identificación del Paciente:</strong></p>
<table>
  <tbody>
    <tr>
      <th>Nombre Completo:</th>
      <td>{{nombre}}</td>
      <th>DNI / NIE:</th>
      <td>{{dni}}</td>
    </tr>
    <tr>
      <th>F. Nacimiento:</th>
      <td>{{fecha_nacimiento}}</td>
      <th>Edad actual:</th>
      <td>{{edad}}</td>
    </tr>
    <tr>
      <th>Teléfono:</th>
      <td>{{telefono}}</td>
      <th>E-mail:</th>
      <td>{{email}}</td>
    </tr>
  </tbody>
</table>

<h2>1. Motivo de Consulta</h2>
<p>{{motivo_consulta}}</p>

<h2>2. Historial y Curso Clínico</h2>
<p>El paciente acude a consulta refiriendo sintomatología ansioso-depresiva moderada, asociada a factores estresores de carácter laboral y personal. A lo largo del proceso terapéutico, se ha observado un nivel de adherencia terapéutica catalogado como <strong>{{adherencia}}</strong>.</p>

<h2>3. Conclusión y Recomendaciones Asistenciales</h2>
<p>Se recomienda la continuación del proceso psicoterapéutico quincenal enfocado en la reestructuración cognitiva, estrategias de afrontamiento activo y pautas de regulación emocional.</p>
<p>Este informe se emite con carácter estrictamente asistencial e informativo para el paciente, de conformidad con las directrices de la Ley de Autonomía del Paciente, careciendo de validez o finalidad en procesos de peritaje judicial o legal.</p>

<p style="margin-top: 3cm; text-align: right;"><strong>Firma de la Especialista</strong></p>
<p style="text-align: right; color: #64748b; font-size: 11.5px;">Consulta de Psicología Clínica Colegiada</p>
<p style="text-align: right; font-size: 11px;">Madrid, a {{fecha_actual}}</p>
`;

export default function TipTapReportEditor() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [reportTitle, setReportTitle] = useState("Informe Clínico de Psicología");
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  // Load patient details on mount
  useEffect(() => {
    setPatients(localDB.getPatients());
  }, []);

  // Initialize TipTap Editor
  const editor = useEditor({
    extensions: [
      StarterKit,
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
      SnippetExtension(DEFAULT_SNIPPETS),
    ],
    content: DEFAULT_TEMPLATE,
    editorProps: {
      attributes: {
        class: "prose prose-sm focus:outline-none max-w-none outline-none dark:prose-invert",
      },
    },
  });

  if (!editor) {
    return null;
  }

  // Handle docx upload converting directly to HTML via mammoth on the client-side
  const handleDocxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Strict client-side verification
    setImporting(true);
    setImportMessage(null);

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const arrayBuffer = event.target?.result as ArrayBuffer;
          
          // Convert DOCX binary directly to clean HTML on client-side
          const result = await mammoth.convertToHtml({ arrayBuffer });
          
          if (result.value) {
            editor.commands.setContent(result.value);
            setImportMessage({
              type: "success",
              text: `¡Fichero "${file.name}" importado localmente con éxito! El formato y las tablas se han conservado.`
            });
          } else {
            setImportMessage({
              type: "error",
              text: "No se pudo extraer contenido HTML legible de este documento Word."
            });
          }
        } catch (err: any) {
          setImportMessage({
            type: "error",
            text: `Error al procesar el archivo localmente: ${err.message}`
          });
        } finally {
          setImporting(false);
        }
      };

      reader.onerror = () => {
        setImportMessage({
          type: "error",
          text: "Error de lectura del archivo local en el navegador."
        });
        setImporting(false);
      };

      // Read file exclusively in-memory as ArrayBuffer
      reader.readAsArrayBuffer(file);
    } catch (err: any) {
      setImportMessage({
        type: "error",
        text: `Error de inicialización: ${err.message}`
      });
      setImporting(false);
    }
  };

  // Replace variable placeholders with selected patient info
  const handleReplaceVariables = () => {
    if (!selectedPatientId) return;
    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;

    let html = editor.getHTML();

    // Calculate Age
    let ageStr = "N/A";
    if (patient.dateOfBirth) {
      const dob = new Date(patient.dateOfBirth);
      const diff = Date.now() - dob.getTime();
      const ageDate = new Date(diff);
      ageStr = `${Math.abs(ageDate.getUTCFullYear() - 1970)} años`;
    }

    // Association of variables
    const values: Record<string, string> = {
      "{{nombre}}": patient.name || "",
      "{{dni}}": patient.dni || "N/A",
      "{{fecha_nacimiento}}": patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString("es-ES") : "N/A",
      "{{edad}}": ageStr,
      "{{telefono}}": patient.phone || "N/A",
      "{{email}}": patient.email || "N/A",
      "{{adherencia}}": patient.adherence || "Media",
      "{{motivo_consulta}}": patient.customFields?.["Motivo de Consulta"] || "Asistencia psicológica regular",
      "{{evaluaciones}}": renderEvaluationsPlaceholderHtml(patient.pastEvaluations || []),
      "{{fecha_actual}}": new Date().toLocaleDateString("es-ES"),
    };

    // Replace occurrences
    Object.entries(values).forEach(([tag, val]) => {
      const regex = new RegExp(tag, "g");
      html = html.replace(regex, val);
    });

    editor.commands.setContent(html);
  };

  // Helper to generate and download high-quality clinical PDF client-side
  const handleExportPDF = async () => {
    const editorElement = document.querySelector(".ProseMirror");
    if (!editorElement) {
      alert("No se encontró el contenido del informe.");
      return;
    }

    setImporting(true);
    setImportMessage({
      type: "success",
      text: "Generando PDF de alta calidad clínica... Por favor, espere un instante."
    });

    try {
      // Create a dedicated off-screen pristine container to isolate printing styles
      const tempContainer = document.createElement("div");
      tempContainer.style.position = "absolute";
      tempContainer.style.left = "-9999px";
      tempContainer.style.top = "-9999px";
      tempContainer.style.width = "794px"; // Standard pixel mapping for A4 layout width
      tempContainer.style.backgroundColor = "#ffffff";
      tempContainer.style.color = "#1e293b";
      tempContainer.style.fontFamily = "'Inter', system-ui, sans-serif";
      tempContainer.style.padding = "45px 55px";
      tempContainer.style.boxSizing = "border-box";

      // Inject the actual HTML content
      tempContainer.innerHTML = editorElement.innerHTML;

      // Append clean styling overrides specifically for PDF generation
      const styleTag = document.createElement("style");
      styleTag.innerHTML = `
        h1 { font-size: 19px; font-weight: 700; margin-top: 22px; margin-bottom: 12px; border-bottom: 2px solid #cbd5e1; padding-bottom: 6px; text-transform: uppercase; text-align: center; color: #0f172a; }
        h2 { font-size: 14px; font-weight: 600; margin-top: 20px; margin-bottom: 8px; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
        h3 { font-size: 12px; font-weight: 600; margin-top: 14px; margin-bottom: 6px; color: #334155; }
        p { font-size: 11px; line-height: 1.6; margin-bottom: 10px; color: #334155; }
        strong { font-weight: 700; color: #0f172a; }
        table { border-collapse: collapse; width: 100%; margin: 16px 0; font-size: 10px; table-layout: fixed; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; vertical-align: top; word-wrap: break-word; }
        th { background-color: #f8fafc; font-weight: 700; color: #1e293b; }
        ul { list-style-type: disc; padding-left: 20px; margin-bottom: 10px; font-size: 11px; }
        ol { list-style-type: decimal; padding-left: 20px; margin-bottom: 10px; font-size: 11px; }
        li { margin-bottom: 4px; color: #334155; }
        blockquote { border-left: 3px solid #94a3b8; padding-left: 12px; font-style: italic; color: #475569; margin: 14px 0; }
        em { font-style: italic; }
      `;
      tempContainer.appendChild(styleTag);
      document.body.appendChild(tempContainer);

      // Protección con contraseña basada en el DNI + iniciales del paciente.
      const patient = patients.find(p => p.id === selectedPatientId);
      const password = deriveExportPassword(patient?.dni, patient?.name);
      if (!password) {
        document.body.removeChild(tempContainer);
        setImportMessage({
          type: "error",
          text: "Para exportar el PDF protegido el paciente debe tener DNI y nombre. " + exportPasswordHint(),
        });
        setImporting(false);
        return;
      }

      const pdfOptions = {
        orientation: "portrait" as const,
        unit: "px" as const,
        format: "a4",
        hotfixes: ["px_scaling"],
      };
      const doc = createProtectedPdf(password, pdfOptions);

      await doc.html(tempContainer, {
        callback: function (pdf) {
          const cleanTitle = reportTitle.trim().replace(/[^a-zA-Z0-9\s-_]/g, "");
          const fileName = cleanTitle ? `${cleanTitle.replace(/\s+/g, "_")}.pdf` : "informe_clinico.pdf";
          pdf.save(fileName);
          
          document.body.removeChild(tempContainer);
          setImportMessage({
            type: "success",
            text: `¡PDF "${fileName}" exportado y protegido con contraseña! ${exportPasswordHint()}`
          });
          setImporting(false);
        },
        x: 0,
        y: 0,
        width: 595.28, // Matches standard A4 dimensions on 72 DPI
        windowWidth: 794,
        html2canvas: {
          useCORS: true,
          scale: 1,
          logging: false,
        }
      });

    } catch (err: any) {
      console.error("PDF Export error:", err);
      setImportMessage({
        type: "error",
        text: `Error de exportación PDF: ${err.message}`
      });
      setImporting(false);
    }
  };

  // Helper to trigger standard window printing with custom styles
  const handlePrint = () => {
    window.print();
  };

  // Save the report locally
  const handleSaveToHistory = () => {
    if (!selectedPatientId) {
      alert("Por favor, selecciona un paciente para guardar el informe.");
      return;
    }

    const patient = patients.find(p => p.id === selectedPatientId);
    if (!patient) return;

    const report: ClinicalReport = {
      id: `rep-${Date.now()}`,
      patientId: selectedPatientId,
      patientName: patient.name,
      title: reportTitle,
      type: "evaluation",
      content: editor.getHTML(),
      date: new Date().toISOString().split("T")[0],
      isDraft: false
    };

    localDB.saveReport(report);
    alert(`¡Informe "${reportTitle}" guardado exitosamente en el historial del paciente!`);
  };

  // Insert a tag at current text selection
  const insertTag = (tag: string) => {
    editor.chain().focus().insertContent(tag).run();
  };

  return (
    <div className="space-y-6">
      <style>{editorStyles}</style>

      {/* Header Widget */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-5 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4 print:hidden">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-indigo-50 dark:bg-indigo-950/40 rounded-lg text-indigo-600 dark:text-indigo-400">
              <FileText className="h-5 w-5" />
            </span>
            <h1 className="text-md font-bold text-slate-900 dark:text-white font-display">
              Procesador de Informes Clínicos A4
            </h1>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Sube plantillas Word (.docx) corporativas, edita con TipTap enriquecido y exporta a PDF en un lienzo A4 realista.
          </p>
        </div>

        {/* Security & Regulatory badge */}
        <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40 rounded-lg text-[10px] text-emerald-800 dark:text-emerald-300">
          <Shield className="h-4 w-4 text-emerald-600 shrink-0" />
          <div className="font-sans">
            <span className="font-bold block">Privacidad Estricta del Cliente</span>
            <span>Ningún dato médico viaja por red. Procesamiento local.</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start print:hidden">
        
        {/* Left Side: Setup & Variable Bar */}
        <div className="xl:col-span-1 space-y-4">
          
          {/* File Template upload */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-xl border border-slate-200/50 dark:border-slate-800/50 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Upload className="h-4 w-4 text-indigo-500" />
              Plantilla Word (.docx)
            </h3>
            
            <p className="text-[10px] text-slate-500 leading-normal">
              Sube tu propio archivo de Word (.docx) con membretes o tablas. Se convertirá a HTML localmente en tu navegador de forma segura.
            </p>

            <div className="relative border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl p-4 text-center hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors">
              <input
                type="file"
                accept=".docx"
                onChange={handleDocxUpload}
                id="docx-file-uploader"
                className="hidden"
                disabled={importing}
              />
              <label htmlFor="docx-file-uploader" className="cursor-pointer space-y-2 block">
                <div className="flex justify-center">
                  <span className={`p-2 rounded-full ${importing ? 'bg-indigo-100 animate-pulse text-indigo-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                    <Upload className="h-5 w-5" />
                  </span>
                </div>
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 block">
                  {importing ? "Leyendo archivo..." : "Seleccionar Plantilla Word"}
                </span>
                <span className="text-[9px] text-slate-400 block">Máx 15MB • Solo .docx</span>
              </label>
            </div>

            {importMessage && (
              <div className={`p-2.5 rounded-lg text-[10px] flex items-start gap-1.5 leading-snug font-sans ${
                importMessage.type === "success" 
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-100 dark:bg-emerald-950/20 dark:text-emerald-300 dark:border-emerald-900"
                  : "bg-red-50 text-red-850 border border-red-100 dark:bg-red-950/20 dark:text-red-300 dark:border-red-900"
              }`}>
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{importMessage.text}</span>
              </div>
            )}
          </div>

          {/* Patient Variables linker */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-xl border border-slate-200/50 dark:border-slate-800/50 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="h-4 w-4 text-teal-500" />
              Vincular Expediente
            </h3>

            <div className="space-y-1">
              <label className="block text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Seleccionar Paciente</label>
              <div className="relative">
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full pl-3 pr-8 py-2 border border-slate-200 dark:border-slate-800 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white appearance-none focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Seleccionar Paciente --</option>
                  {patients.map(p => (
                    <option key={p.id} value={p.id}>{p.name} ({p.dni || "Sin DNI"})</option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 pointer-events-none text-slate-400">
                  <ChevronDown className="h-4 w-4" />
                </div>
              </div>
            </div>

            {selectedPatientId && (
              <button
                onClick={handleReplaceVariables}
                className="w-full py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Rellenar Variables Clínicas</span>
              </button>
            )}

            <div className="border-t border-slate-100 dark:border-slate-800/80 pt-2.5 space-y-2">
              <span className="block text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">
                Diccionario de Etiquetas:
              </span>
              <p className="text-[9px] text-slate-400 leading-relaxed">
                Haz clic en una etiqueta para insertarla en la posición actual del cursor de tu editor:
              </p>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {VARIABLES.map((v) => (
                  <button
                    key={v.tag}
                    onClick={() => insertTag(v.tag)}
                    title={v.desc}
                    className="px-2 py-1 text-[9.5px] font-mono font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-slate-950 border border-indigo-100 dark:border-slate-850 hover:bg-indigo-100/50 dark:hover:bg-slate-800 rounded-lg text-left truncate transition-colors cursor-pointer"
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Actions panel */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md p-4 rounded-xl border border-slate-200/50 dark:border-slate-800/50 shadow-xs space-y-3">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-slate-500" />
              Guardar y Salida
            </h3>

            <div className="space-y-1">
              <label className="block text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Título del Guardado</label>
              <input
                type="text"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder="Informe de Evolución..."
                className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-2 pt-1.5">
              <button
                onClick={handleSaveToHistory}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <Check className="h-4 w-4" />
                <span>Guardar en Historial</span>
              </button>

              <button
                onClick={handleExportPDF}
                disabled={importing}
                className="w-full py-2 bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <Download className="h-4 w-4" />
                <span>{importing ? "Generando PDF..." : "Exportar PDF Directo"}</span>
              </button>
              
              <button
                onClick={handlePrint}
                className="w-full py-2 bg-slate-900 hover:bg-slate-850 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white text-white text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer className="h-4 w-4" />
                <span>Imprimir / PDF de Sistema</span>
              </button>
            </div>
          </div>

        </div>

        {/* Right Side: TipTap Toolbar & simulated A4 page */}
        <div className="xl:col-span-3 space-y-4">
          
          {/* Rich Text Editor Toolbar (Glassmorphism & Clean style) */}
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md px-4 py-2 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 shadow-xs flex flex-wrap gap-1.5 items-center justify-between">
            <div className="flex flex-wrap gap-1 items-center">
              
              {/* Heading elements */}
              <button
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${editor.isActive('heading', { level: 1 }) ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                title="Título Principal"
              >
                <Heading1 className="h-4 w-4" />
              </button>
              <button
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${editor.isActive('heading', { level: 2 }) ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                title="Subtítulo"
              >
                <Heading2 className="h-4 w-4" />
              </button>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1"></div>

              {/* Bold & Italic */}
              <button
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${editor.isActive('bold') ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                title="Negrita"
              >
                <Bold className="h-4 w-4" />
              </button>
              <button
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${editor.isActive('italic') ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                title="Cursiva"
              >
                <Italic className="h-4 w-4" />
              </button>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1"></div>

              {/* Lists */}
              <button
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${editor.isActive('bulletList') ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                title="Lista de Viñetas"
              >
                <List className="h-4 w-4" />
              </button>
              <button
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${editor.isActive('orderedList') ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                title="Lista Numerada"
              >
                <ListOrdered className="h-4 w-4" />
              </button>

              <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1"></div>

              {/* Table Extensions and Operations */}
              <button
                onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                title="Insertar Tabla"
              >
                <Grid className="h-4 w-4 text-teal-600" />
              </button>
              
              {editor.isActive('table') && (
                <div className="flex gap-0.5 items-center bg-slate-50 dark:bg-slate-950 p-1 rounded-lg border border-slate-150 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().addRowAfter().run()}
                    className="px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded"
                    title="Añadir Fila Abajo"
                  >
                    +Fila
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().deleteRow().run()}
                    className="px-1.5 py-0.5 text-[9px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded"
                    title="Eliminar Fila"
                  >
                    -Fila
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().addColumnAfter().run()}
                    className="px-1.5 py-0.5 text-[9px] font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded"
                    title="Añadir Columna Derecha"
                  >
                    +Col
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().deleteColumn().run()}
                    className="px-1.5 py-0.5 text-[9px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded"
                    title="Eliminar Columna"
                  >
                    -Col
                  </button>
                  <button
                    type="button"
                    onClick={() => editor.chain().focus().deleteTable().run()}
                    className="px-1.5 py-0.5 text-[9px] font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded"
                    title="Eliminar Tabla"
                  >
                    Borrar Tbl
                  </button>
                </div>
              )}

            </div>

            <div className="text-[10px] text-slate-400 font-mono hidden sm:block">
              Consejo: Pulsa TAB en las celdas de tabla
            </div>
          </div>

          {/* Simulated A4 Folio Layer (21cm x 29.7cm) with subtle high-contrast shadows */}
          <div className="overflow-x-auto pb-6 flex justify-center bg-slate-100/50 dark:bg-slate-950/40 p-4 md:p-8 rounded-3xl border border-slate-200/40 dark:border-slate-800/20">
            <div className="print-a4-paper w-[21cm] min-h-[29.7cm] bg-white dark:bg-slate-900 rounded-xs border border-slate-200/80 dark:border-slate-800 shadow-[0_12px_40px_rgba(0,0,0,0.06)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.4)] relative">
              <div className="absolute top-4 left-4 flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950 px-2 py-0.5 rounded text-[8px] font-bold text-indigo-600 uppercase tracking-wider select-none print:hidden shadow-2xs">
                <FileText className="h-2.5 w-2.5" />
                <span>Vista Folio A4 Real</span>
              </div>
              <EditorContent editor={editor} />
            </div>
          </div>

        </div>

      </div>

      {/* Footer warning on legal and therapeutic nature */}
      <div className="p-4 bg-slate-100/60 dark:bg-slate-950/30 rounded-xl border border-slate-200/50 dark:border-slate-800/40 text-[11px] text-slate-500 flex items-start gap-2 max-w-4xl mx-auto print:hidden">
        <Info className="h-4.5 w-4.5 text-slate-400 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-bold text-slate-700 dark:text-slate-300">Marco de Responsabilidad Profesional y Protección de Datos Clínicos:</p>
          <p>
            Los informes clínicos generados y editados a través de esta plataforma tienen un propósito únicamente asistencial e informativo para el paciente o derivador sanitario. De acuerdo con el código deontológico y las regulaciones sanitarias, estas plantillas no constituyen dictámenes periciales forenses de carácter judicial, los cuales exigen metodologías y habilitaciones periciales específicas de peritaje legal. Todos los datos, historiales clínicos, y archivos Word cargados son procesados en la memoria volátil del navegador mediante tecnología client-side, asegurando el cumplimiento absoluto de las normativas de seguridad médica (GDPR/LOPDGDD).
          </p>
        </div>
      </div>
    </div>
  );
}
