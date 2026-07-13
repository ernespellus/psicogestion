/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Exportación de la FICHA COMPLETA del paciente (derecho de acceso y
// portabilidad, RGPD Art. 15 y 20). Genera un PDF y un Excel, ambos protegidos
// con la contraseña DNI+iniciales. Las notas clínicas se descifran al vuelo.

import { localDB } from "./localDB";
import { decryptText } from "./crypto";
import { createProtectedPdf, deriveExportPassword } from "./protectedExport";
import { isCountableForTotals } from "./invoicing";

interface DossierData {
  patient: any;
  notes: { date: string; title: string; content: string; evolutionScore: number; tags: string[] }[];
  appointments: any[];
  invoices: any[];
  reports: any[];
}

function fmtDate(d?: string): string {
  if (!d) return "—";
  const date = new Date(d);
  return isNaN(date.getTime()) ? d : date.toLocaleDateString("es-ES");
}

function escapeHtml(s: string): string {
  return (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// --- Recopila y descifra todos los datos del paciente -----------------------
async function gatherDossier(patientId: string, cryptoKey: CryptoKey): Promise<DossierData | null> {
  const patient = localDB.getPatients().find(p => p.id === patientId);
  if (!patient) return null;

  const rawNotes = localDB.getSessionNotes()
    .filter(n => n.patientId === patientId)
    .sort((a, b) => a.date.localeCompare(b.date));

  const notes = [];
  for (const n of rawNotes) {
    let content = n.content;
    if (n.encrypted && n.iv) {
      try { content = await decryptText(n.content, n.iv, cryptoKey); }
      catch { content = "[No se pudo descifrar — clave maestra incorrecta]"; }
    }
    notes.push({ date: n.date, title: n.title, content, evolutionScore: n.evolutionScore, tags: n.tags || [] });
  }

  const appointments = localDB.getAppointments()
    .filter(a => a.patientId === patientId)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Ficha legal del paciente: excluye borradores y facturas rectificadas
  // (sustituidas) de los agregados — solo cuentan los documentos legales
  // vigentes (isCountableForTotals, PSI-40).
  const invoices = localDB.getInvoices()
    .filter(i => i.patientId === patientId)
    .filter(isCountableForTotals);
  const reports = localDB.getReports().filter(r => r.patientId === patientId);

  return { patient, notes, appointments, invoices, reports };
}

// --- PDF protegido ----------------------------------------------------------
function buildDossierHtml(d: DossierData): string {
  const p = d.patient;
  const cf = p.customFields || {};
  const customRows = Object.keys(cf).map(k => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(cf[k])}</td></tr>`).join("");

  const evals = (p.pastEvaluations || []).map((e: any) =>
    `<tr><td>${fmtDate(e.date)}</td><td>${escapeHtml(e.tests || "")}</td><td>${escapeHtml(e.status || "")}</td><td>${escapeHtml(e.scores || "")}</td><td>${escapeHtml(e.observations || "")}</td></tr>`
  ).join("");

  // Resultados estructurados por instrumento (PSI-17) — complementa la tabla de texto libre anterior.
  const structuredResults = (p.pastEvaluations || [])
    .flatMap((e: any) => (e.results || []).map((r: any) => ({ ...r, date: e.date })))
    .map((r: any) =>
      `<tr><td>${fmtDate(r.date)}</td><td>${escapeHtml(r.instrument)}</td><td>${r.rawScore}${r.maxScore ? "/" + r.maxScore : ""}</td><td>${escapeHtml(r.severity || "—")}</td></tr>`
    ).join("");

  const diags = (p.diagnoses || []).map((dg: any) =>
    `<tr><td>${escapeHtml(dg.code || "")}</td><td>${escapeHtml(dg.name || "")}</td><td>${fmtDate(dg.date)}</td><td>${dg.validatedWithTests ? "Sí" : "No"}</td></tr>`
  ).join("");

  const notes = d.notes.map(n =>
    `<div class="note"><h3>${fmtDate(n.date)} — ${escapeHtml(n.title)} (Evolución: ${n.evolutionScore}/10)</h3>
     <p>${escapeHtml(n.content).replace(/\n/g, "<br/>")}</p>
     <p class="tags">${(n.tags || []).map(t => `#${escapeHtml(t)}`).join(" ")}</p></div>`
  ).join("");

  const apps = d.appointments.map(a =>
    `<tr><td>${fmtDate(a.date)}</td><td>${escapeHtml(a.time)}</td><td>${a.durationMinutes} min</td><td>${escapeHtml(a.status)}</td><td>${escapeHtml(a.notes || "")}</td></tr>`
  ).join("");

  const invs = d.invoices.map(i =>
    `<tr><td>${escapeHtml(i.invoiceNumber)}</td><td>${fmtDate(i.issueDate)}</td><td>${Number(i.total).toFixed(2)}€</td><td>${escapeHtml(i.status)}</td></tr>`
  ).join("");

  const reports = d.reports.map(r =>
    `<tr><td>${fmtDate(r.date)}</td><td>${escapeHtml(r.title)}</td><td>${escapeHtml(r.type)}</td></tr>`
  ).join("");

  return `
    <h1>Ficha Clínica del Paciente</h1>
    <p class="meta">Documento confidencial — Exportación RGPD (derecho de acceso). Generado el ${new Date().toLocaleString("es-ES")}.</p>

    <h2>1. Datos personales</h2>
    <table>
      <tr><th>Nombre</th><td>${escapeHtml(p.name)}</td></tr>
      <tr><th>DNI/NIE</th><td>${escapeHtml(p.dni || "—")}</td></tr>
      <tr><th>Fecha de nacimiento</th><td>${fmtDate(p.dateOfBirth)}</td></tr>
      <tr><th>Género</th><td>${escapeHtml(p.gender || "—")}</td></tr>
      <tr><th>Email</th><td>${escapeHtml(p.email || "—")}</td></tr>
      <tr><th>Teléfono</th><td>${escapeHtml(p.phone || "—")}</td></tr>
      <tr><th>Estado</th><td>${p.status === "active" ? "Activo" : "Inactivo"}</td></tr>
      <tr><th>Adherencia</th><td>${escapeHtml(p.adherence || "—")}</td></tr>
      <tr><th>Consentimiento notificaciones</th><td>${p.notificationConsent ? "Sí (" + fmtDate(p.notificationConsentDate) + ")" : "No"}</td></tr>
    </table>

    <h2>2. Ficha de evaluación y antecedentes</h2>
    <table>${customRows || '<tr><td colspan="2">Sin datos.</td></tr>'}</table>

    <h2>3. Evaluaciones administradas</h2>
    <table>
      <tr><th>Fecha</th><th>Pruebas</th><th>Estado</th><th>Puntuaciones</th><th>Observaciones</th></tr>
      ${evals || '<tr><td colspan="5">Sin evaluaciones.</td></tr>'}
    </table>

    <h2>3b. Resultados psicométricos estructurados</h2>
    <table>
      <tr><th>Fecha</th><th>Instrumento</th><th>Puntuación</th><th>Severidad</th></tr>
      ${structuredResults || '<tr><td colspan="4">Sin evaluaciones registradas.</td></tr>'}
    </table>

    <h2>4. Diagnósticos</h2>
    <table>
      <tr><th>Código</th><th>Descripción</th><th>Fecha</th><th>Validado con pruebas</th></tr>
      ${diags || '<tr><td colspan="4">Sin diagnósticos.</td></tr>'}
    </table>

    <h2>5. Notas de sesión</h2>
    ${notes || "<p>Sin notas de sesión.</p>"}

    <h2>6. Citas</h2>
    <table>
      <tr><th>Fecha</th><th>Hora</th><th>Duración</th><th>Estado</th><th>Notas</th></tr>
      ${apps || '<tr><td colspan="5">Sin citas.</td></tr>'}
    </table>

    <h2>7. Facturas</h2>
    <table>
      <tr><th>Número</th><th>Fecha</th><th>Total</th><th>Estado</th></tr>
      ${invs || '<tr><td colspan="4">Sin facturas.</td></tr>'}
    </table>

    <h2>8. Informes</h2>
    <table>
      <tr><th>Fecha</th><th>Título</th><th>Tipo</th></tr>
      ${reports || '<tr><td colspan="3">Sin informes.</td></tr>'}
    </table>
  `;
}

async function exportDossierPdf(d: DossierData, password: string, fileName: string): Promise<void> {
  const container = document.createElement("div");
  container.style.position = "absolute";
  container.style.left = "-9999px";
  container.style.top = "-9999px";
  container.style.width = "794px";
  container.style.backgroundColor = "#ffffff";
  container.style.color = "#1e293b";
  container.style.fontFamily = "'Inter', system-ui, sans-serif";
  container.style.padding = "40px 50px";
  container.style.boxSizing = "border-box";
  container.innerHTML = buildDossierHtml(d);

  const style = document.createElement("style");
  style.innerHTML = `
    h1 { font-size: 18px; font-weight:700; text-align:center; text-transform:uppercase; margin:0 0 4px; color:#0f172a; }
    .meta { font-size:9px; text-align:center; color:#64748b; margin:0 0 14px; }
    h2 { font-size:13px; font-weight:700; margin:18px 0 6px; border-bottom:1px solid #cbd5e1; padding-bottom:3px; color:#0f172a; }
    h3 { font-size:11px; font-weight:700; margin:10px 0 3px; color:#334155; }
    table { border-collapse:collapse; width:100%; margin:6px 0 10px; font-size:10px; table-layout:fixed; }
    th,td { border:1px solid #cbd5e1; padding:4px 7px; text-align:left; vertical-align:top; word-wrap:break-word; }
    th { background:#f1f5f9; font-weight:700; width:32%; }
    p { font-size:10.5px; line-height:1.5; margin:3px 0; color:#334155; }
    .note { margin-bottom:8px; }
    .tags { font-size:9px; color:#0d9488; }
  `;
  container.appendChild(style);
  document.body.appendChild(container);

  const doc = createProtectedPdf(password, { orientation: "portrait", unit: "px", format: "a4", hotfixes: ["px_scaling"] });
  await new Promise<void>((resolve, reject) => {
    doc.html(container, {
      callback: (pdf: any) => {
        try { pdf.save(fileName); document.body.removeChild(container); resolve(); }
        catch (e) { reject(e); }
      },
      x: 0, y: 0, width: 595.28, windowWidth: 794,
      html2canvas: { useCORS: true, scale: 1, logging: false },
      autoPaging: "text",
    });
  });
}

// --- Excel protegido (varias hojas) -----------------------------------------
async function exportDossierXlsx(d: DossierData, password: string, fileName: string): Promise<void> {
  const mod: any = await import("xlsx-populate/browser/xlsx-populate.js");
  const XlsxPopulate = mod.default || mod;
  const wb = await XlsxPopulate.fromBlankAsync();
  const p = d.patient;

  const writeSheet = (name: string, headers: string[], rows: (string | number)[][], first = false) => {
    const sheet = first ? wb.sheet(0).name(name) : wb.addSheet(name);
    headers.forEach((h, c) => { const cell = sheet.row(1).cell(c + 1); cell.value(h); cell.style({ bold: true }); });
    rows.forEach((row, r) => row.forEach((v, c) => sheet.row(r + 2).cell(c + 1).value(v as any)));
  };

  writeSheet("Datos", ["Campo", "Valor"], [
    ["Nombre", p.name], ["DNI/NIE", p.dni || ""], ["Fecha nacimiento", fmtDate(p.dateOfBirth)],
    ["Género", p.gender || ""], ["Email", p.email || ""], ["Teléfono", p.phone || ""],
    ["Estado", p.status === "active" ? "Activo" : "Inactivo"], ["Adherencia", p.adherence || ""],
    ["Consentimiento notificaciones", p.notificationConsent ? "Sí" : "No"],
    ...Object.keys(p.customFields || {}).map(k => [k, p.customFields[k]] as string[]),
  ], true);

  writeSheet("Evaluaciones", ["Fecha", "Pruebas", "Estado", "Puntuaciones", "Observaciones"],
    (p.pastEvaluations || []).map((e: any) => [fmtDate(e.date), e.tests || "", e.status || "", e.scores || "", e.observations || ""]));

  writeSheet("Resultados estructurados", ["Fecha", "Instrumento", "Puntuación", "Máximo", "Severidad"],
    (p.pastEvaluations || []).flatMap((e: any) => (e.results || []).map((r: any) =>
      [fmtDate(e.date), r.instrument, r.rawScore, r.maxScore || "", r.severity || ""])));

  writeSheet("Diagnosticos", ["Código", "Descripción", "Fecha", "Validado con pruebas"],
    (p.diagnoses || []).map((dg: any) => [dg.code || "", dg.name || "", fmtDate(dg.date), dg.validatedWithTests ? "Sí" : "No"]));

  writeSheet("Notas", ["Fecha", "Título", "Evolución", "Contenido", "Etiquetas"],
    d.notes.map(n => [fmtDate(n.date), n.title, n.evolutionScore, n.content, (n.tags || []).join(", ")]));

  writeSheet("Citas", ["Fecha", "Hora", "Duración (min)", "Estado", "Notas"],
    d.appointments.map(a => [fmtDate(a.date), a.time, a.durationMinutes, a.status, a.notes || ""]));

  writeSheet("Facturas", ["Número", "Fecha", "Total", "Estado", "Método pago"],
    d.invoices.map(i => [i.invoiceNumber, fmtDate(i.issueDate), Number(i.total), i.status, i.paymentMethod || ""]));

  writeSheet("Informes", ["Fecha", "Título", "Tipo"],
    d.reports.map(r => [fmtDate(r.date), r.title, r.type]));

  const blob: Blob = await wb.outputAsync({ password, type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface DossierResult { ok: boolean; error?: string; }

/**
 * Exporta la ficha completa del paciente en PDF y Excel, ambos protegidos con
 * contraseña (3 últimos dígitos del DNI + iniciales).
 */
export async function exportPatientDossier(patientId: string, cryptoKey: CryptoKey): Promise<DossierResult> {
  const d = await gatherDossier(patientId, cryptoKey);
  if (!d) return { ok: false, error: "No se encontró el paciente." };

  const password = deriveExportPassword(d.patient.dni, d.patient.name);
  if (!password) {
    return { ok: false, error: "El paciente debe tener DNI y nombre para proteger la exportación." };
  }

  const safe = (d.patient.name || "paciente").replace(/[^a-zA-Z0-9]/g, "_");
  const dateStr = new Date().toISOString().split("T")[0];
  await exportDossierPdf(d, password, `Ficha_${safe}_${dateStr}.pdf`);
  await exportDossierXlsx(d, password, `Ficha_${safe}_${dateStr}.xlsx`);
  return { ok: true };
}
