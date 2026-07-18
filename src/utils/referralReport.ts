/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Generación de informes de derivación a profesionales asociados (PSI-28).
// Usa la plantilla de informe clínico existente con el placeholder {{evaluaciones}}
// (PSI-20) para incluir las evaluaciones clave. El PDF se protege con contraseña
// según ADR-7 (3 últimos dígitos DNI + iniciales en mayúsculas).

import { jsPDF } from "jspdf";
import { createProtectedPdf, deriveExportPassword } from "./protectedExport";
import { renderEvaluationsPlaceholder } from "./evaluations";
import type { Patient, PastEvaluation, LinkedContact } from "../types";

export interface ReferralReportParams {
  patient: Patient;
  /** Profesional destinatario de la derivación. */
  recipient: LinkedContact;
  /** Motivo clínico de la derivación (texto libre del clínico). */
  reason: string;
  /** Descripción del tratamiento actual en curso (texto libre). */
  currentTreatment: string;
  /** Evaluaciones clave a incluir en el informe (PSI-20). */
  evaluations: PastEvaluation[];
  /** Nombre del profesional que genera la derivación. */
  generatedBy?: string;
}

interface ReferralPlaceholders {
  nombre: string;
  dni: string;
  fecha_nacimiento: string;
  telefono: string;
  email: string;
  motivo_consulta: string;
  evaluaciones: string;
  tratamiento_actual: string;
  fecha_actual: string;
  nombre_profesional: string;
  profesional_destinatario: string;
  cargo_destinatario: string;
}

function getPlaceholderValue(key: keyof ReferralPlaceholders, params: ReferralPlaceholders): string {
  return params[key] ?? "";
}

function replacePlaceholders(text: string, params: ReferralPlaceholders): string {
  return text
    .replace(/\{\{nombre\}\}/g, getPlaceholderValue("nombre", params))
    .replace(/\{\{dni\}\}/g, getPlaceholderValue("dni", params))
    .replace(/\{\{fecha_nacimiento\}\}/g, getPlaceholderValue("fecha_nacimiento", params))
    .replace(/\{\{telefono\}\}/g, getPlaceholderValue("telefono", params))
    .replace(/\{\{email\}\}/g, getPlaceholderValue("email", params))
    .replace(/\{\{motivo_consulta\}\}/g, getPlaceholderValue("motivo_consulta", params))
    .replace(/\{\{evaluaciones\}\}/g, getPlaceholderValue("evaluaciones", params))
    .replace(/\{\{tratamiento_actual\}\}/g, getPlaceholderValue("tratamiento_actual", params))
    .replace(/\{\{fecha_actual\}\}/g, getPlaceholderValue("fecha_actual", params))
    .replace(/\{\{nombre_profesional\}\}/g, getPlaceholderValue("nombre_profesional", params))
    .replace(/\{\{profesional_destinatario\}\}/g, getPlaceholderValue("profesional_destinatario", params))
    .replace(/\{\{cargo_destinatario\}\}/g, getPlaceholderValue("cargo_destinatario", params));
}

/**
 * Plantilla de informe de derivación. Incluye placeholders que se sustituyen
 * con los datos reales del paciente y del profesional destinatario.
 */
const REFERRAL_TEMPLATE = `
CARTA DE DERIVACIÓN

Fecha: {{fecha_actual}}

De: {{nombre_profesional}}
A: {{profesional_destinatario}}{{cargo_destinatario}}

Estimado/a colleague:

Me dirijo a usted para solicitar su valoración respecto al/la paciente:

NOMBRE: {{nombre}}
DNI: {{dni}}
FECHA DE NACIMIENTO: {{fecha_nacimiento}}
TELÉFONO DE CONTACTO: {{telefono}}
EMAIL: {{email}}

MOTIVO DE CONSULTA:
{{motivo_consulta}}

EVALUACIONES PSICOMÉTRICAS RELEVANTES:
{{evaluaciones}}

TRATAMIENTO ACTUAL:
{{tratamiento_actual}}

MOTIVO DE LA DERIVACIÓN:
{{razon}}

Quedo a su disposición para cualquier información adicional que pueda serle de utilidad.
Atentamente,

{{nombre_profesional}}
Colegiado/a

---
Documento generado desde PsicoGestión. Información confidencial destinada exclusivamente
al profesional destinatario. Protegido según normativa de protección de datos (RGPD).
`.trim();

function getAge(dob: string): string {
  if (!dob) return "—";
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return isNaN(age) ? "—" : String(age);
}

/**
 * Genera un informe de derivación en formato PDF protegido con contraseña.
 * Devuelve el PDF como Blob, o null si no se puede derivar la contraseña.
 */
export function generateReferralPdf(params: ReferralReportParams): { blob: Blob; filename: string } | null {
  const { patient, recipient, reason, currentTreatment, evaluations, generatedBy = "Profesional" } = params;

  const todayISO = new Date().toLocaleDateString("es-ES");
  const evaluationsText = renderEvaluationsPlaceholder(evaluations || []);
  const age = getAge(patient.dateOfBirth);

  const placeholders: ReferralPlaceholders = {
    nombre: patient.name,
    dni: patient.dni || "No constata",
    fecha_nacimiento: patient.dateOfBirth
      ? `${new Date(patient.dateOfBirth).toLocaleDateString("es-ES")} (${age} años)`
      : "No consta",
    telefono: patient.phone || "No constata",
    email: patient.email || "No consta",
    motivo_consulta: patient.customFields?.["Motivo de Consulta"] || "No registrado",
    evaluaciones: evaluationsText,
    tratamiento_actual: currentTreatment || "No especificado",
    fecha_actual: todayISO,
    nombre_profesional: generatedBy,
    profesional_destinatario: recipient.name,
    cargo_destinatario: recipient.role ? ` (${recipient.role})` : "",
  };

  const content = replacePlaceholders(REFERRAL_TEMPLATE, placeholders);
  const password = deriveExportPassword(patient.dni, patient.name);
  if (!password) return null;

  // Usar landscape para más espacio en el texto
  const doc: jsPDF = createProtectedPdf(password, { orientation: "portrait", unit: "mm", format: "a4" });

  // Encabezado
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("CARTA DE DERIVACIÓN", 105, 20, { align: "center" });

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Fecha: ${todayISO}`, 105, 27, { align: "center" });
  doc.text("INFORMACIÓN CONFIDENCIAL", 105, 33, { align: "center" });

  // Línea separadora
  doc.setLineWidth(0.5);
  doc.line(20, 37, 190, 37);

  // De / A
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`De: ${generatedBy}`, 20, 44);
  doc.text(`Para: ${recipient.name}${recipient.role ? ` (${recipient.role})` : ""}`, 20, 50);
  if (recipient.email) doc.text(`Email: ${recipient.email}`, 20, 55);
  if (recipient.phone) doc.text(`Teléfono: ${recipient.phone}`, 20, 60);

  doc.line(20, 64, 190, 64);

  // Datos del paciente
  doc.setFont("helvetica", "bold");
  doc.text("DATOS DEL PACIENTE", 20, 70);
  doc.setFont("helvetica", "normal");

  const patientData = [
    `Nombre: ${patient.name}`,
    `DNI: ${patient.dni || "No consta"}`,
    `Fecha de nacimiento: ${patient.dateOfBirth ? new Date(patient.dateOfBirth).toLocaleDateString("es-ES") : "No consta"} (${age} años)`,
    `Teléfono: ${patient.phone || "No consta"}`,
    `Email: ${patient.email || "No consta"}`,
  ];

  let y = 76;
  for (const line of patientData) {
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(line, 170);
    doc.text(lines, 20, y);
    y += lines.length * 5;
  }

  y += 4;
  doc.line(20, y, 190, y);
  y += 6;

  // Motivo de consulta
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("MOTIVO DE CONSULTA", 20, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const motivo = doc.splitTextToSize(patient.customFields?.["Motivo de Consulta"] || "No registrado", 170);
  doc.text(motivo, 20, y);
  y += motivo.length * 5 + 4;

  doc.line(20, y, 190, y);
  y += 6;

  // Evaluaciones
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("EVALUACIONES PSICOMÉTRICAS RELEVANTES", 20, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const evals = doc.splitTextToSize(evaluationsText, 170);
  doc.text(evals, 20, y);
  y += evals.length * 4 + 4;

  doc.line(20, y, 190, y);
  y += 6;

  // Tratamiento actual
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("TRATAMIENTO ACTUAL", 20, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const treatment = doc.splitTextToSize(currentTreatment || "No especificado", 170);
  doc.text(treatment, 20, y);
  y += treatment.length * 5 + 4;

  doc.line(20, y, 190, y);
  y += 6;

  // Motivo de la derivación
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("MOTIVO DE LA DERIVACIÓN", 20, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const motivoDeriv = doc.splitTextToSize(reason, 170);
  doc.text(motivoDeriv, 20, y);
  y += motivoDeriv.length * 5 + 8;

  // Cierre
  doc.setFontSize(9);
  doc.text("Quedo a su disposición para cualquier información adicional que pueda serle de utilidad.", 20, y);
  y += 8;
  doc.text("Atentamente,", 20, y);
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.text(generatedBy, 20, y);

  // Pie de página
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(128, 128, 128);
  doc.text(
    "Documento generado desde PsicoGestión. Información confidencial destinada exclusivamente al profesional destinatario. Protegido según RGPD.",
    105, 287, { align: "center" }
  );

  const blob = doc.output("blob");
  const safePatientName = patient.name.replace(/[^a-zA-Z0-9]/g, "_");
  const safeRecipientName = recipient.name.replace(/[^a-zA-Z0-9]/g, "_");
  const filename = `derivacion_${safePatientName}_${safeRecipientName}_${new Date().toISOString().slice(0, 10)}.pdf`;

  return { blob, filename };
}
