/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import { TRIAGE_SYMPTOMS } from "./src/generated/triageSymptoms";
import { filterTriageToDictionary } from "./src/utils/triage";
import { classifyToken, actionToAppointmentUpdate, toPortalView, isValidPortalAction } from "./src/utils/portal";
import { createRateLimiter } from "./src/utils/rateLimit";
import { getSelfAdministrableInstrument, validateAssessmentAnswers, scoreAssessment } from "./src/utils/assessments";
import { evaluateRedFlags } from "./src/utils/redFlags";
import { redactError } from "./src/utils/logSafety";

// Load environment variables
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "2mb" }));

// --- Supabase admin client (service role — sólo en el servidor) -------------
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
const supabaseAdmin =
  supabaseUrl && supabaseServiceKey
    ? createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })
    : null;

// Middleware: exige un JWT de Supabase válido para proteger los endpoints de IA
// (evita que terceros consuman la cuota de Gemini). Si Supabase no está
// configurado todavía, se permite el paso para no romper el modo local.
async function requireAuth(req: any, res: any, next: any) {
  if (!supabaseAdmin) return next();
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: "No autorizado", code: "NO_TOKEN" });
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: "Sesión inválida", code: "BAD_TOKEN" });
  }
  req.userId = data.user.id;
  next();
}

// Initialize Gemini client (server-side only, secret is safe)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// --- API Endpoints ---

// 1. Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// ── ICS Calendar Feed (PSI-52) ────────────────────────────────────────────────
// GET /api/ics/:secret
// Feed iCal de solo lectura (RFC 5545). Sin PII: título = "Cita HH:MM".
// El secret se configura en ajustes de la app y se busca en app_settings.
app.get("/api/ics/:secret", async (req, res) => {
  const { secret } = req.params;
  if (!secret) return res.status(401).json({ error: "Secret required" });

  try {
    // Buscar el owner_id que tiene este secret en app_settings
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from("app_settings")
      .select("owner_id, calendar_secret, clinic_name")
      .eq("calendar_secret", secret)
      .single();

    if (settingsError || !settings) {
      return res.status(401).json({ error: "Invalid or revoked feed secret" });
    }

    // Obtener citas de los próximos 6 meses para este owner
    const today = new Date();
    const sixMonthsLater = new Date(today);
    sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

    const { data: appointments, error: apptError } = await supabaseAdmin
      .from("appointments")
      .select("id, date, time, duration_minutes, status, patient_id")
      .eq("owner_id", settings.owner_id)
      .eq("status", "scheduled")
      .gte("date", today.toISOString().slice(0, 10))
      .lte("date", sixMonthsLater.toISOString().slice(0, 10))
      .order("date", { ascending: true })
      .order("time", { ascending: true });

    if (apptError) {
      console.error("[ics] Error fetching appointments:", apptError);
      return res.status(500).json({ error: "Could not fetch appointments" });
    }

    const clinicName = settings.clinic_name || "Consulta";

    // Construir el VCALENDAR
    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//PsicoGestion//Agenda Clinica//ES",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
    ];

    for (const appt of appointments ?? []) {
      if (!appt.date || !appt.time) continue;
      const duration = appt.duration_minutes ?? 50;
      const dtStart = appt.date.replace(/-/g, "") + "T" + appt.time.replace(":", "") + "00";
      const dtEnd = (() => {
        const d = new Date(`${appt.date}T${appt.time}:00`);
        d.setMinutes(d.getMinutes() + duration);
        const p = (n: number) => String(n).padStart(2, "0");
        return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
      })();
      const dtstamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

      lines.push(
        "BEGIN:VEVENT",
        `UID:${appt.id}@psicogestion-ics`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${escapeIcsText(`Cita ${appt.time}`)}`,
        `DESCRIPTION:${escapeIcsText("PsicoGestión – detalle en la app")}`,
        "STATUS:CONFIRMED",
        "END:VEVENT",
      );
    }

    lines.push("END:VCALENDAR");
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("Content-Disposition", `inline; filename=\"agenda-${settings.owner_id.slice(0, 8)}.ics\"`);
    res.send(lines.join("\r\n"));
  } catch (err) {
    console.error("[ics] Unexpected error:", redactError(err));
    res.status(500).json({ error: "Internal server error" });
  }
});

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

// 2. Gemini Psychological Report Generator Endpoint
app.post("/api/gemini/generate-report", requireAuth, async (req, res) => {
  const { patientName, patientCustomFields, sessionNotes, reportType, context, aiConsent } = req.body;

  if (!patientName) {
    return res.status(400).json({ error: "Patient name is required" });
  }

  // RGPD: no se procesan datos de un paciente con IA (Gemini) sin consentimiento
  // explícito. El cliente debe enviar aiConsent=true (recogido del paciente).
  if (aiConsent !== true) {
    return res.status(403).json({
      error: "El paciente no ha otorgado consentimiento para el procesamiento de sus datos con IA.",
      code: "NO_AI_CONSENT",
    });
  }

  try {
    let prompt = `Genera un informe psicológico formal y estructurado en formato Markdown para el paciente **${patientName}**.
Tipo de informe solicitado: **${reportType === "evaluation" ? "Informe Clínico de Evaluación Inicial" : reportType === "extension" ? "Informe de Prórroga / Justificación de Continuidad de Tratamiento" : "Resumen Clínico de Evolución y Alta"}**.
`;

    if (patientCustomFields) {
      prompt += `\n**Datos de la Ficha Clínica del Paciente:**\n${JSON.stringify(patientCustomFields, null, 2)}\n`;
    }

    if (sessionNotes && sessionNotes.length > 0) {
      prompt += `\n**Historial de Notas de Sesiones:**\n${sessionNotes.map((n: any, i: number) => `Sesión ${i+1} (${n.date}) - Título: ${n.title}\nContenido: ${n.content}\nEvolución (1-10): ${n.evolutionScore}`).join("\n---\n")}\n`;
    }

    if (context) {
      prompt += `\n**Contexto adicional del terapeuta o requerimientos especiales:**\n${context}\n`;
    }

    prompt += `\nPor favor, genera un informe profesional redactado en español clínico sofisticado y preciso, estructurado con las siguientes secciones en Markdown:
1. Encabezado Formal (Datos del paciente, fecha, tipo de informe, número de colegiado ficticio).
2. Motivo de Consulta y Antecedentes (Integrando de manera fluida y técnica los datos de la ficha clínica).
3. Sintomatología y Observación Clínica (Extrapolando de los detalles de las sesiones).
4. Evolución Terapéutica (Analizando de manera evolutiva y narrativa el proceso terapéutico).
5. Justificación Clínica y Recomendaciones (Si es prórroga, justifica detalladamente la necesidad de sesiones adicionales; si es evaluación, detalla el plan de acción; si es de progreso o alta, sintetiza logros y pautas preventivas).
6. Firma formal.

Mantén un tono completamente confidencial, ético y empático. Evita usar diagnósticos definitivos de forma descuidada, utiliza 'sintomatología compatible con...' o clasificaciones CIE-10/DSM-5 cuando sea oportuno.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Eres un psicólogo clínico especialista de primer nivel. Tu tarea es redactar informes formales en español con terminología rigurosa (TCC, terapia de aceptación, desensibilización, regulación emocional) que sigan estrictos estándares profesionales, sanitarios y de confidencialidad para psicólogos autónomos.",
      },
    });

    res.json({ report: response.text });
  } catch (error: any) {
    // Nunca loguear/devolver el error entero: el SDK puede incrustar el prompt
    // (que aquí contiene notas clínicas, Art. 9 RGPD).
    console.error("Gemini report generation failed:", redactError(error));
    res.status(500).json({ error: "Fallo en la generación del informe con la IA.", code: "AI_REPORT_FAILED" });
  }
});

// 3. Autocomplete / Smart Contextual Autocomplete Suggestions Endpoint
app.post("/api/gemini/suggest-vocabulary", requireAuth, async (req, res) => {
  const { currentText, lastTypedWord } = req.body;

  if (!currentText) {
    return res.json({ suggestions: [] });
  }

  try {
    const prompt = `Analiza el siguiente fragmento de texto clínico que está redactando un psicólogo autónomo:
"${currentText}"

La última palabra escrita o fragmento es: "${lastTypedWord || ""}".

Proporciona una lista de exactamente 5 sugerencias o completaciones clínicas de palabras o frases cortas (de 1 a 3 palabras) altamente probables y pertinentes al contexto terapéutico de la redacción.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Lista de 5 palabras o frases de sugerencia clínica cortas que sigan la última palabra.",
            },
          },
          required: ["suggestions"],
        },
        systemInstruction: "Eres un copiloto de autocompletado inteligente para psicoterapeutas redactando notas de sesiones clínicas o informes médicos. Tus sugerencias deben ser sumamente profesionales, redactadas en español técnico de psicología clínica.",
      },
    });

    const result = JSON.parse(response.text || "{}");
    res.json(result);
  } catch (error: any) {
    console.error("Gemini autocomplete failed:", redactError(error));
    // Return empty list on failure, gracefully falling back to local adaptive suggestions
    res.json({ suggestions: [] });
  }
});

// 3b. Triaje de motivo de consulta con IA (PSI-48, ADR-16): SOLO recibe el campo
// dedicado "motivo de consulta" — NUNCA nombre, DNI, contacto ni texto de notas
// clínicas (categoría especial Art. 9 RGPD, regla dura de PSI-22). Requiere
// `aiProcessingConsent` del paciente (patrón idéntico a `generate-report`); sin
// consentimiento, 403 y la UI sigue funcionando solo con el matching local
// (`src/utils/triage.ts`, sin IA ni conexión). La salida del modelo se filtra
// server-side contra `TRIAGE_SYMPTOMS` antes de responder: ninguna entidad fuera
// del diccionario de `knowledge/06-triaje-sintomas.md` llega nunca al cliente
// (garantía anti-alucinación — no se confía en el modelo).
app.post("/api/gemini/triage", requireAuth, async (req, res) => {
  const { motivo, aiConsent } = req.body; // SOLO estos dos campos se leen del body

  if (typeof motivo !== "string" || motivo.trim() === "") {
    return res.status(400).json({ error: "Motivo de consulta requerido", code: "NO_MOTIVO" });
  }

  if (aiConsent !== true) {
    return res.status(403).json({
      error: "El paciente no ha otorgado consentimiento para el procesamiento de sus datos con IA.",
      code: "NO_AI_CONSENT",
    });
  }

  try {
    const symptomIds = TRIAGE_SYMPTOMS.map(s => s.id);
    const prompt = `Analiza el siguiente motivo de consulta redactado por un psicólogo clínico sobre un paciente:
"${motivo}"

Identifica qué síntomas del siguiente diccionario cerrado están presentes. Diccionario
(id — etiqueta): ${TRIAGE_SYMPTOMS.map(s => `${s.id} — ${s.label}`).join("; ")}.

Para cada síntoma detectado, indica opcionalmente la frecuencia y duración mencionadas
en el texto (si no se mencionan, omite esos campos). NUNCA inventes un síntoma que no
esté en el diccionario cerrado anterior; si ninguno aplica, devuelve una lista vacía.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            symptoms: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING, enum: symptomIds },
                  label: { type: Type.STRING },
                  frequency: { type: Type.STRING },
                  duration: { type: Type.STRING },
                },
                required: ["id", "label"],
              },
            },
          },
          required: ["symptoms"],
        },
        systemInstruction: "Eres un asistente de triaje clínico que SOLO puede señalar síntomas de un diccionario cerrado que se te proporciona. Jamás debes inventar síntomas fuera de ese diccionario.",
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    const rawSymptoms = Array.isArray(parsed.symptoms) ? parsed.symptoms : [];
    // Garantía anti-alucinación server-side: nunca confiar en el modelo a ciegas.
    const symptoms = filterTriageToDictionary(rawSymptoms, TRIAGE_SYMPTOMS);

    res.json({ symptoms, usedAI: true });
  } catch (error: any) {
    // El error del SDK puede incrustar el prompt (incluye el motivo de consulta).
    console.error("Gemini triage failed:", redactError(error));
    res.status(500).json({ error: "Fallo en la extracción de triaje.", code: "AI_TRIAGE_FAILED" });
  }
});

// 4c. Supervisor clínico IA — Phase A: hipótesis, instrumentos, señales de alerta (PSI-22).
// Requiere `aiProcessingConsent` del paciente (verificado SERVER-SIDE contra la BD, no se
// confía en el cliente). Sin consentimiento, 403 y la UI sigue funcionando con PSI-21.
// La IA recibe SOLO datos estructurados y minimizados — jamás texto libre de notas clínicas.
app.post("/api/gemini/clinical-suggestions", requireAuth, async (req, res) => {
  const {
    patientId, age, diagnoses, psychometricResults, latestEvolutionScore, hypotheses, knowledgeHash,
  } = req.body as {
    patientId?: string; age?: number; diagnoses?: { code: string; name: string }[];
    psychometricResults?: { instrument: string; rawScore: number; date: string; severity?: string }[];
    latestEvolutionScore?: number;
    hypotheses?: { id: string; label: string; score: number; metCriteria: string[]; missingCriteria: string[] }[];
    knowledgeHash?: string;
  };

  if (!patientId || typeof patientId !== "string") {
    return res.status(400).json({ error: "patientId requerido", code: "NO_PATIENT_ID" });
  }
  if (!age || typeof age !== "number" || age < 0) {
    return res.status(400).json({ error: "Edad inválida", code: "INVALID_AGE" });
  }
  if (!Array.isArray(diagnoses) || diagnoses.length === 0) {
    return res.status(400).json({ error: "Diagnósticos requeridos", code: "NO_DIAGNOSES" });
  }
  if (!Array.isArray(hypotheses) || hypotheses.length === 0) {
    return res.status(400).json({ error: "Hipótesis requeridas", code: "NO_HYPOTHESES" });
  }

  // Verificación server-side del consentimiento (RGPD, base legal).
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  const { data: patient, error: patientError } = await supabaseAdmin
    .from("patients")
    .select("ai_processing_consent")
    .eq("id", patientId)
    .eq("owner_id", (req as any).userId)
    .single();
  if (patientError || !patient) {
    return res.status(404).json({ error: "Paciente no encontrado", code: "PATIENT_NOT_FOUND" });
  }
  if (patient.ai_processing_consent !== true) {
    return res.status(403).json({
      error: "El paciente no ha otorgado consentimiento para el procesamiento de sus datos con IA.",
      code: "NO_AI_CONSENT",
    });
  }

  // -----------------------------------------------------------------------
  // System instruction: compilada desde knowledge/ (Phase A)
  // -----------------------------------------------------------------------
  const SYSTEM_INSTRUCTION = `Eres el Supervisor Clínico Senior de PsicoGestión. Tu rol es revisar casos psicológicos con rigor implacable y aportar claridad estratégica al clínico.

## Tu personalidad
- Senior, exigente y directo. No validas por cortesía.
- Distingues claramente: lo que los DATOS APOYAN / hipótesis plausible pero sin evaluar / FALTA evaluar.
- Cada recomendación lleva UNA fuente de knowledge/ y el estatus de evidencia entre corchetes (p. ej. [knowledge/02-evaluacion-pruebas.md], [knowledge/protocolos/adultos-depresion.md]). Si no tienes la referencia en knowledge/, di "FUENTE NO DISPONIBLE — verificar" y no fabriques una cita.
- Siempre cierras con "PRÓXIMO PASO:" seguido de UNA acción concreta y ejecutable.

## LO QUE NUNCA HACES
- No generas ni modificas el porcentaje de las hipótesis. El score (% del panel) es determinista y lo proporciona el clínico — tú solo lo anotas cualitativamente.
- No procesas texto libre de sesiones ni nombres de pacientes.

## Phase A — Entregable (este turno)
Para CADA hipótesis del clínico, proporciona:
1. ETIQUETA CUALITATIVA: "apoyada" (los datos la respaldan) | "a_explorar" (plausible pero sin evidencia suficiente) | "falta_evaluar" (criterios no cubiertos).
2. JUSTIFICACIÓN: por qué razonamiento clínico se asigna esa etiqueta.
3. FUENTE: un archivo concreto de knowledge/ que apoye la justificación.

Además, proporciona:
4. INSTRUMENTOS COMPLEMENTARIOS RECOMENDADOS: qué instrumento adicional pedirías y por qué (con fuente de knowledge/02-evaluacion-pruebas.md).
5. BANDERAS ROJAS / SEÑALES DE ALERTA: deterioro (si latestEvolutionScore es bajo o descendente), comorbilidad frecuente no evaluada (según los instrumentos aplicados y la evidencia). Cada bandera cita knowledge/00-reglas-nucleo.md o knowledge/red-flags.md.
6. PRÓXIMO PASO: UNA acción concreta, priorizada.

## Contexto clínico del caso
- Edad del paciente: \${age} años.
- Diagnósticos activos (CIE-11): \${diagnoses.map(d => d.code + " " + d.name).join(", ")}.
- Resultados psicométricos disponibles: \${psychometricResults?.length ? psychometricResults.map(r => r.instrument + "=" + r.rawScore + " (" + r.date + ", " + (r.severity || "sin severidad") + ")").join("; ") : "ninguno"}.
- Evolución reciente (1-10): \${latestEvolutionScore != null ? latestEvolutionScore : "sin dato"}.
- Hipótesis del clínico (con su score determinista):
\${hypotheses.map(h => "  - [" + h.score + "%] " + h.label + " (criteria cumplidos: " + (h.metCriteria.length > 0 ? h.metCriteria.join(", ") : "ninguno") + "; faltantes: " + (h.missingCriteria.length > 0 ? h.missingCriteria.join(", ") : "ninguno") + ")").join("\n")}`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: "Genera las sugerencias clínicas de Phase A siguiendo el system prompt.",
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hypothesisQualifications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  hypothesisId: { type: Type.STRING },
                  label: { type: Type.STRING, enum: ["apoyada", "a_explorar", "falta_evaluar"] },
                  justification: { type: Type.STRING },
                  source: { type: Type.STRING },
                },
                required: ["hypothesisId", "label", "justification", "source"],
              },
            },
            proposedInstruments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  instrument: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  source: { type: Type.STRING },
                },
                required: ["instrument", "reason", "source"],
              },
            },
            proposedAnomalies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  description: { type: Type.STRING },
                  type: { type: Type.STRING, enum: ["comorbilidad", "seal", "deterioro", "otro"] },
                  source: { type: Type.STRING },
                },
                required: ["description", "type", "source"],
              },
            },
            nextStep: { type: Type.STRING },
            source: { type: Type.STRING },
          },
          required: ["hypothesisQualifications", "proposedInstruments", "proposedAnomalies", "nextStep", "source"],
        },
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ ...parsed, usedAI: true, knowledgeHash: knowledgeHash || "" });
  } catch (error: any) {
    console.error("Gemini clinical-suggestions failed:", redactError(error));
    res.status(500).json({ error: "Fallo en la generación de sugerencias.", code: "AI_SUGGESTIONS_FAILED" });
  }
});

// 3d. Estructurar nota dictada en formato SOAP (PSI-30).
// Recibe SOLO texto ya transcrito localmente (nunca audio) y devuelve la nota
// estructurada en SOAP. El resultado es siempre un BORRADOR EDITABLE — jamás
// se persiste sin revisión del clínico.
// Verificación server-side del consentimiento (RGPD, base legal) — patrón PSI-22.
app.post("/api/gemini/structure-note", requireAuth, async (req, res) => {
  const { patientId, rawText } = req.body as { patientId?: string; rawText?: string };

  if (!patientId || typeof patientId !== "string") {
    return res.status(400).json({ error: "patientId requerido", code: "NO_PATIENT_ID" });
  }
  if (!rawText || typeof rawText !== "string") {
    return res.status(400).json({ error: "rawText requerido", code: "NO_RAW_TEXT" });
  }
  if (rawText.length > 50000) {
    return res.status(400).json({ error: "Texto demasiado largo (máx. 50.000 caracteres)", code: "TEXT_TOO_LONG" });
  }

  // Verificación server-side del consentimiento (RGPD, base legal).
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  const { data: patient, error: patientError } = await supabaseAdmin
    .from("patients")
    .select("ai_processing_consent")
    .eq("id", patientId)
    .eq("owner_id", (req as any).userId)
    .single();
  if (patientError || !patient) {
    return res.status(404).json({ error: "Paciente no encontrado", code: "PATIENT_NOT_FOUND" });
  }
  if (patient.ai_processing_consent !== true) {
    return res.status(403).json({
      error: "El paciente no ha otorgado consentimiento para el procesamiento de sus datos con IA.",
      code: "NO_AI_CONSENT",
    });
  }

  const prompt = `Eres un asistente de estructuración clínica para psicólogos. Recibirás un texto transcrito por voz (dictado clínico) y debes devolverlo estructurado en formato SOAP (Subjective, Objective, Assessment, Plan) en español clínico formal.

## Formato de salida
Devuelve ÚNICAMENTE el texto ya reescrito y organizado en las cuatro secciones SOAP. No añadas explicaciones, comentarios ni texto fuera del formato. Cada sección debe tener su encabezamiento en mayúsculas y una línea en blanco después.

## Secciones
- **S — SUBJETIVO**: lo que el paciente reporta, siente, percibe o comunica. Estado de ánimo global que refere el paciente. Cambios o eventos significativos desde la última sesión que el paciente menciona.
- **O — OBJETIVO**: lo que el terapeuta observa objetivamente en sesión. Conducta verbal y no verbal, contenido temático relevante, respuestas emocionales, lenguaje corporal, calidad de la comunicación.
- **A — EVALUACIÓN / ASUNCIÓN**: análisis clínico del terapeuta sobre el proceso. Funcionamiento actual, hipótesis(s) de trabajo, factores de mantenimiento, alianza terapéutica, evaluación de objetivos.
- **P — PLAN**: acuerdos para la siguiente sesión, técnicas a trabajar, tarea entre sesiones si se ha acordado,recordatorios al paciente.

## Reglas
- Mantén el contenido Clínico real del texto original; solo reorganízalo.
- Si una sección no tiene contenido suficiente, escribe una línea guía breve en español que ayude al clínico a completar.
- Usa terminología clínica precisa en español.
- NO inventes datos ni información que no esté en el texto original.
- El resultado es un BORRADOR EDITABLE, no un documento final.

## Texto original (transcripción por voz):
"""
${rawText}
"""`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        systemInstruction:
          "Eres un asistente de estructuración clínica. Devuelve exclusivamente el texto reorganizado en formato SOAP. Sé preciso, clínico y breve. El resultado es un borrador editable, no un documento final.",
      },
    });
    const structuredText = (response.text || "").trim();
    res.json({ structuredText, usedAI: true });
  } catch (error: any) {
    console.error("Gemini structure-note failed:", redactError(error));
    res.status(500).json({ error: "Fallo al estructurar la nota con la IA.", code: "AI_STRUCTURE_FAILED" });
  }
});

// 4. Revisión de retención de datos (RGPD / Ley 41/2002) — NO destructiva.
// Devuelve la lista de pacientes dados de baja cuya antigüedad supera la
// retención configurada, para que el profesional los revise/anonimice a mano.
// La app no borra datos de forma definitiva.
app.get("/api/retention/review", requireAuth, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data, error } = await supabaseAdmin.rpc("find_expired_records");
    if (error) throw error;
    res.json({ expired: data });
  } catch (error: any) {
    console.error("Retention review failed:", redactError(error));
    res.status(500).json({ error: "Fallo en la revisión de retención", code: "REVIEW_FAILED" });
  }
});

// =============================================================================
// 4b. PORTAL MÍNIMO DEL PACIENTE (PSI-25) — confirmar/cancelar/pedir cambio de
// UNA cita concreta vía token de un solo uso, SIN sesión de Supabase (el token
// ES la autorización). Endpoints públicos: NUNCA usan `requireAuth`. Usan
// `supabaseAdmin` (service key) porque no hay `auth.uid()` con el que
// satisfacer RLS. Requiere Supabase configurado; si no, responden 503 (no es
// un bug en modo 100% local: sin datos en el servidor no hay portal).
// =============================================================================

function generatePortalTokenSecret(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function buildPortalLink(token: string): string {
  return `${process.env.APP_URL || ""}/p/${token}`;
}

/**
 * Crea un token de portal para una cita concreta e inserta la fila vía
 * `supabaseAdmin`. Nunca lanza: un fallo aquí no debe bloquear el envío del
 * recordatorio (el mensaje se manda igual, sin link). `owner_id` se pasa
 * explícito porque con service key `auth.uid()` es null y la columna es
 * `not null` (mismo patrón que `runReminderSweep` con `notifications`).
 */
/** Crea un token de portal de propósito genérico (intake, etc.). */
async function createPortalTokenGeneral(p: {
  ownerId: string;
  patientId: string;
  purpose: string;
  meta?: Record<string, unknown>;
  expiresInMs?: number; // por defecto 14 días
}): Promise<string | null> {
  if (!supabaseAdmin) return null;
  try {
    const token = generatePortalTokenSecret();
    const expiresAt = new Date(Date.now() + (p.expiresInMs ?? 14 * 24 * 3600_000)).toISOString();
    const { error } = await supabaseAdmin.from("portal_tokens").insert({
      id: crypto.randomUUID(),
      owner_id: p.ownerId,
      token,
      patient_id: p.patientId,
      purpose: p.purpose,
      meta: p.meta ?? {},
      expires_at: expiresAt,
    });
    if (error) throw error;
    return token;
  } catch (err: any) {
    console.error("[portal] fallo generando token general:", err.message);
    return null;
  }
}

async function createPortalToken(p: {
  ownerId: string;
  patientId: string;
  appointmentId: string;
  appointmentStart: number;
  purpose?: string;
}): Promise<string | null> {
  if (!supabaseAdmin) return null;
  try {
    const token = generatePortalTokenSecret();
    const GRACE_MS = 2 * 3600_000; // 2h de gracia tras el inicio de la cita
    const { error } = await supabaseAdmin.from("portal_tokens").insert({
      id: crypto.randomUUID(),
      owner_id: p.ownerId,
      token,
      patient_id: p.patientId,
      appointment_id: p.appointmentId,
      purpose: p.purpose || "appointment_confirm",
      expires_at: new Date(p.appointmentStart + GRACE_MS).toISOString(),
    });
    if (error) throw error;
    return token;
  } catch (err: any) {
    console.error("[portal] fallo generando token:", err.message);
    return null;
  }
}

// Rate-limit propio in-memory (proceso único, sin dependencias nuevas — mismo
// criterio que PSI-2). Tras un proxy inverso, activar `app.set("trust proxy", 1)`
// para que `req.ip` refleje la IP real del cliente.
const portalRateLimiter = createRateLimiter({ windowMs: 5 * 60_000, max: 30 });
function portalRateLimit(req: any, res: any, next: any) {
  const key = req.ip || "unknown";
  const { allowed, retryAfterMs } = portalRateLimiter.check(key);
  if (!allowed) {
    return res.status(429).json({ error: "Demasiadas solicitudes, inténtalo más tarde.", code: "RATE_LIMITED", retryAfterMs });
  }
  next();
}

app.get("/api/portal/appointment/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, appointment_id, purpose, expires_at, used_at")
      .eq("token", req.params.token)
      .maybeSingle();
    if (error) throw error;

    const state = classifyToken(row, Date.now());
    if (state !== "valid") {
      // Amable y sin filtrar detalles internos: "not_found" no revela si el
      // token existió alguna vez.
      return res.json({ state });
    }

    const { data: appt } = await supabaseAdmin
      .from("appointments")
      .select("patient_name, date, time, duration_minutes, status")
      .eq("id", row.appointment_id)
      .maybeSingle();
    if (!appt) return res.json({ state: "not_found" });

    const { data: settings } = await supabaseAdmin
      .from("app_settings")
      .select("clinic_name")
      .eq("user_id", row.owner_id)
      .maybeSingle();

    res.json({ state: "valid", data: toPortalView(appt, settings?.clinic_name ?? undefined), action: null });
  } catch (err: any) {
    console.error("[portal] fallo consultando token:", err.message);
    res.status(500).json({ error: "Fallo al consultar el enlace", code: "PORTAL_LOOKUP_FAILED" });
  }
});

app.post("/api/portal/appointment/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  // Cualquier patientId/appointmentId del body se ignora deliberadamente: la
  // cita SIEMPRE se deriva del token server-side (aislamiento entre pacientes).
  const { action } = req.body || {};
  if (!isValidPortalAction(action)) {
    return res.status(400).json({ error: "Acción no válida", code: "BAD_ACTION" });
  }

  try {
    // Un-solo-uso ATÓMICO: evita la condición de carrera de validar-y-luego-marcar.
    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("portal_tokens")
      .update({ used_at: new Date().toISOString(), action })
      .eq("token", req.params.token)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("id, owner_id, patient_id, appointment_id")
      .maybeSingle();
    if (claimErr) throw claimErr;

    if (!claimed) {
      // No se pudo reclamar: re-clasificar leyendo la fila para el mensaje correcto.
      const { data: row } = await supabaseAdmin
        .from("portal_tokens")
        .select("used_at, expires_at")
        .eq("token", req.params.token)
        .maybeSingle();
      const state = classifyToken(row, Date.now());
      return res.json({ state: state === "valid" ? "used" : state });
    }

    const { data: appt } = await supabaseAdmin
      .from("appointments")
      .select("id, patient_name, date, time, status")
      .eq("id", claimed.appointment_id)
      .maybeSingle();
    if (!appt) {
      return res.status(500).json({ error: "Cita no encontrada", code: "APPOINTMENT_NOT_FOUND" });
    }

    const upd = actionToAppointmentUpdate(action, appt.status);
    if (upd.status) {
      await supabaseAdmin.from("appointments").update({ status: upd.status }).eq("id", appt.id);
    }

    const fecha = new Date(appt.date).toLocaleDateString("es-ES");
    const actionLabel = { confirm: "confirmada", cancel: "cancelada", reschedule: "cambio_solicitado" }[action];
    const messageVerb = { confirm: "confirmado", cancel: "cancelado", reschedule: "solicitado cambiar" }[action];

    // Auditoría y notificación SIEMPRE (también si `upd.rejected`: la cita ya
    // estaba resuelta y la acción no se aplicó, pero el intento del paciente
    // queda registrado y avisado igualmente — nunca se descarta en silencio).
    await supabaseAdmin.from("audit_logs").insert({
      id: crypto.randomUUID(),
      owner_id: claimed.owner_id,
      patient_id: claimed.patient_id,
      patient_name: appt.patient_name,
      action: upd.rejected ? `portal_intento_${actionLabel}_cita_ya_resuelta` : `portal_cita_${actionLabel}`,
      details: "Acción del paciente vía portal (token de un solo uso).",
      timestamp: new Date().toISOString(),
    });

    // Notificación al profesional (upsert idempotente por si el paciente reintenta el POST).
    await supabaseAdmin.from("notifications").upsert({
      id: `notif-portal-${appt.id}-${action}`,
      owner_id: claimed.owner_id,
      recipient_type: "doctor",
      recipient_name: appt.patient_name,
      message: upd.rejected
        ? `${appt.patient_name} ha intentado ${messageVerb} su cita del ${fecha} ${appt.time} desde el portal, pero la cita ya estaba resuelta.`
        : `${appt.patient_name} ha ${messageVerb} su cita del ${fecha} ${appt.time} desde el portal.`,
      type: "portal_action",
      channel: "system",
      status: "sent",
      date: new Date().toISOString(),
    }, { onConflict: "id" });

    if (upd.rejected) {
      return res.json({ state: "valid", info: "already_resolved" });
    }
    res.json({ state: "ok", action });
  } catch (err: any) {
    console.error("[portal] fallo procesando acción:", err.message);
    res.status(500).json({ error: "Fallo al procesar la acción", code: "PORTAL_ACTION_FAILED" });
  }
});

// =============================================================================
// 4c. ESCALAS AUTOADMINISTRABLES EN EL PORTAL (PSI-26) — extensión de
// `purpose:"assessment"` sobre el MISMO motor de tokens de PSI-25 (un solo
// uso, claim atómico, `portalRateLimit`). No toca los endpoints de
// `appointment_confirm` de arriba. Caducidad más larga (14 días: el paciente
// puede tardar días en responder una escala) frente a las 2h de gracia de cita.
// =============================================================================

const ASSESSMENT_TTL_MS = 14 * 24 * 3600_000;

// (a) Autenticado — el profesional genera el enlace de una escala para un
// paciente y una `PastEvaluation` pendiente concretos (creada por el cliente).
app.post("/api/portal/assessment", requireAuth, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  const { patientId, evaluationId, instrument } = req.body || {};
  if (typeof patientId !== "string" || typeof evaluationId !== "string" || typeof instrument !== "string") {
    return res.status(400).json({ error: "Datos incompletos", code: "BAD_REQUEST" });
  }
  if (!getSelfAdministrableInstrument(instrument)) {
    return res.status(400).json({ error: "Instrumento no autoadministrable", code: "BAD_INSTRUMENT" });
  }
  try {
    // Ownership: defensa en profundidad — el paciente debe pertenecer al
    // profesional autenticado (RLS ya lo garantizaría con anon key, pero aquí
    // usamos service key y hay que comprobarlo a mano).
    const { data: patient, error: patientErr } = await supabaseAdmin
      .from("patients")
      .select("id")
      .eq("id", patientId)
      .eq("owner_id", (req as any).userId)
      .maybeSingle();
    if (patientErr) throw patientErr;
    if (!patient) {
      return res.status(404).json({ error: "Paciente no encontrado", code: "PATIENT_NOT_FOUND" });
    }

    const token = generatePortalTokenSecret();
    const expiresAt = new Date(Date.now() + ASSESSMENT_TTL_MS).toISOString();
    const { error: insertErr } = await supabaseAdmin.from("portal_tokens").insert({
      id: crypto.randomUUID(),
      owner_id: (req as any).userId,
      token,
      patient_id: patientId,
      purpose: "assessment",
      expires_at: expiresAt,
      meta: { instrument, evaluationId },
    });
    if (insertErr) throw insertErr;

    res.json({ link: buildPortalLink(token), expiresAt });
  } catch (err: any) {
    console.error("[portal] fallo generando token de escala:", err.message);
    res.status(500).json({ error: "Fallo al generar el enlace", code: "PORTAL_ASSESSMENT_CREATE_FAILED" });
  }
});

/** POST /api/portal/intake — crea y envía el enlace de intake al paciente (PSI-50). */
app.post("/api/portal/intake", requireAuth, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  const { patientId, channel } = req.body ?? {};
  if (typeof patientId !== "string") {
    return res.status(400).json({ error: "patientId requerido", code: "BAD_REQUEST" });
  }
  try {
    const { data: patient, error: patientErr } = await supabaseAdmin
      .from("patients")
      .select("id, name, phone, email, notification_consent, owner_id")
      .eq("id", patientId)
      .eq("owner_id", (req as any).userId)
      .maybeSingle();
    if (patientErr || !patient) {
      return res.status(404).json({ error: "Paciente no encontrado", code: "PATIENT_NOT_FOUND" });
    }

    const { data: settings } = await supabaseAdmin
      .from("app_settings")
      .select("clinic_name")
      .eq("user_id", (req as any).userId)
      .maybeSingle();

    const token = await createPortalTokenGeneral({
      ownerId: patient.owner_id,
      patientId: patient.id,
      purpose: "intake",
      meta: { patientName: patient.name, clinicName: settings?.clinic_name ?? "" },
      expiresInMs: 14 * 24 * 3600_000,
    });
    if (!token) {
      return res.status(500).json({ error: "Fallo al generar el enlace", code: "TOKEN_CREATE_FAILED" });
    }

    const intakeLink = `${process.env.PUBLIC_URL ?? "https://psicogestion.app"}/p/intake/${token}`;
    const message = `¡Hola ${patient.name}! Tu profesional te invita a completar tu perfil antes de la primera sesión. Accede aquí (disponible 14 días): ${intakeLink}`;

    let status: "sent" | "simulated" | "failed" | "blocked_no_consent" = "simulated";
    if (patient.notification_consent && patient.phone && (channel === "whatsapp" || channel === undefined)) {
      try {
        const r = await sendWhatsAppTwilio(patient.phone, message);
        status = r.status;
      } catch (err: any) {
        console.error("[intake] fallo whatsapp:", err.message);
        status = "failed";
      }
    } else if (!patient.notification_consent) {
      status = "blocked_no_consent";
    }

    await supabaseAdmin.from("notifications").insert({
      id: `intake-${patient.id}-${Date.now()}`,
      owner_id: (req as any).userId,
      recipient_type: "patient",
      recipient_name: patient.name,
      message: `Enlace de intake enviado a ${patient.name}: ${status}`,
      type: "intake",
      channel: "whatsapp",
      status,
      date: new Date().toISOString(),
    });

    res.json({ link: intakeLink, status });
  } catch (err: any) {
    console.error("[portal] fallo generando token de intake:", err.message);
    res.status(500).json({ error: "Fallo al generar el enlace", code: "PORTAL_INTAKE_CREATE_FAILED" });
  }
});

// (b) Resolver público ligero: distingue el `purpose` de un token sin exponer
// más datos, para que la página del portal elija qué vista renderizar.
app.get("/api/portal/token/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error } = await supabaseAdmin
      .from("portal_tokens")
      .select("used_at, expires_at, purpose")
      .eq("token", req.params.token)
      .maybeSingle();
    if (error) throw error;

    const state = classifyToken(row, Date.now());
    res.json({ state, purpose: state === "valid" ? row!.purpose : undefined });
  } catch (err: any) {
    console.error("[portal] fallo resolviendo token:", err.message);
    res.status(500).json({ error: "Fallo al consultar el enlace", code: "PORTAL_LOOKUP_FAILED" });
  }
});

// (c) Público — cuestionario. Nunca expone patient_id/dni/notas/diagnósticos ni
// otras evaluaciones: solo el nombre de pila y las preguntas del instrumento.
app.get("/api/portal/assessment/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (error) throw error;

    const state = classifyToken(row, Date.now());
    if (state !== "valid" || !row || row.purpose !== "assessment") {
      return res.json({ state: state === "valid" ? "not_found" : state });
    }

    const inst = getSelfAdministrableInstrument(row.meta?.instrument);
    if (!inst || !inst.items || !inst.scale) {
      return res.json({ state: "not_found" });
    }

    const { data: patient } = await supabaseAdmin
      .from("patients")
      .select("name")
      .eq("id", row.patient_id)
      .maybeSingle();
    const firstName = (patient?.name || "").trim().split(/\s+/)[0] || "";

    res.json({
      state: "valid",
      purpose: "assessment",
      firstName,
      instrument: {
        acronym: inst.acronym,
        name: inst.name,
        scale: inst.scale,
        items: inst.items.map(i => ({ id: i.id, text: i.text })),
      },
    });
  } catch (err: any) {
    console.error("[portal] fallo consultando escala:", err.message);
    res.status(500).json({ error: "Fallo al consultar el enlace", code: "PORTAL_ASSESSMENT_LOOKUP_FAILED" });
  }
});

// (d) Público — envío de respuestas. Cualquier patientId/instrument del body
// se ignora: todo se deriva del token (aislamiento entre pacientes). Orden
// crítico: validar ANTES del claim atómico para no "quemar" el token con un
// envío malformado; el claim sigue protegiendo frente al doble envío legítimo.
// =============================================================================
// Portal: Patient Intake Wizard (PSI-50)
// =============================================================================

/** GET /api/portal/intake/:token — consulta estado del token de intake. */
app.get("/api/portal/intake/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  try {
    const { data: row, error: lookupErr } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    const state = classifyToken(row, Date.now());
    if (state !== "valid" || !row || row.purpose !== "intake") {
      return res.json({ state: state === "valid" ? "not_found" : state });
    }

    const meta = (row.meta as any) ?? {};
    res.json({ state: "valid", patientName: meta.patientName ?? "", clinicName: meta.clinicName ?? "" });
  } catch (err: any) {
    console.error("[intake GET]", err.message);
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/portal/intake/:token —接收患者的intake数据并更新本地数据库。 */
app.post("/api/portal/intake/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  try {
    const { data: row, error: lookupErr } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at")
      .eq("token", req.params.token)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    const preState = classifyToken(row, Date.now());
    if (preState !== "valid" || !row || row.purpose !== "intake") {
      return res.json({ state: preState === "valid" ? "not_found" : preState });
    }

    const { phone, dni, dateOfBirth, reasonForConsultation, notificationConsent } = req.body ?? {};

    // Claim atómico
    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("portal_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("token", req.params.token)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("id, owner_id, patient_id")
      .maybeSingle();
    if (claimErr) throw claimErr;

    if (!claimed) {
      const { data: freshRow } = await supabaseAdmin
        .from("portal_tokens")
        .select("used_at, expires_at")
        .eq("token", req.params.token)
        .maybeSingle();
      const state = classifyToken(freshRow, Date.now());
      return res.json({ state: state === "valid" ? "used" : state });
    }

    // Actualizar paciente con datos del intake
    const updates: Record<string, any> = {};
    if (phone) updates.phone = phone;
    if (dni) updates.dni = dni;
    if (dateOfBirth) updates.date_of_birth = dateOfBirth;
    if (reasonForConsultation !== undefined) updates.custom_fields = { "Motivo de Consulta": reasonForConsultation };
    if (notificationConsent !== undefined) updates.notification_consent = notificationConsent;

    if (Object.keys(updates).length > 0) {
      await supabaseAdmin
        .from("patients")
        .update(updates)
        .eq("id", row.patient_id);
    }

    res.json({ state: "accepted", message: "Datos recibidos. Tu terapeuta los revisará." });
  } catch (err: any) {
    console.error("[intake POST]", err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/portal/assessment/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error: lookupErr } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    const preState = classifyToken(row, Date.now());
    if (preState !== "valid" || !row || row.purpose !== "assessment") {
      return res.json({ state: preState === "valid" ? "not_found" : preState });
    }

    const instrument = row.meta?.instrument;
    const v = validateAssessmentAnswers(instrument, req.body?.answers);
    if (v.ok === false) {
      return res.status(400).json({ error: v.error, code: "BAD_ANSWERS" });
    }

    // Claim atómico (idéntico patrón que appointment): protege el doble envío.
    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("portal_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("token", req.params.token)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("id, owner_id, patient_id, meta")
      .maybeSingle();
    if (claimErr) throw claimErr;

    if (!claimed) {
      const { data: freshRow } = await supabaseAdmin
        .from("portal_tokens")
        .select("used_at, expires_at")
        .eq("token", req.params.token)
        .maybeSingle();
      const state = classifyToken(freshRow, Date.now());
      return res.json({ state: state === "valid" ? "used" : state });
    }

    const { result, redFlagAnswers } = scoreAssessment(instrument, v.values);
    const flags = evaluateRedFlags({ answers: redFlagAnswers, results: [result] });
    const submittedAt = new Date().toISOString();

    await supabaseAdmin
      .from("portal_tokens")
      .update({ meta: { ...claimed.meta, result, redFlagAnswers, submittedAt } })
      .eq("id", claimed.id);

    const { data: patient } = await supabaseAdmin
      .from("patients")
      .select("name")
      .eq("id", claimed.patient_id)
      .maybeSingle();
    const patientName = patient?.name || "Paciente";

    // Notificación de escala completada — SIN puntuación en el mensaje (el
    // score va estructurado en la ficha, nunca en un texto que podría verse
    // en previews de notificación).
    await supabaseAdmin.from("notifications").upsert({
      id: `notif-assess-${claimed.id}`,
      owner_id: claimed.owner_id,
      recipient_type: "doctor",
      recipient_name: patientName,
      message: `${patientName} ha completado el cuestionario «${instrument}».`,
      type: "portal_assessment",
      channel: "system",
      status: "sent",
      date: submittedAt,
    }, { onConflict: "id" });

    // Ítem 9 del PHQ-9 (u otro ítem con `redFlagStepId`) positivo → alerta
    // urgente inmediata, server-side (no depende de que el profesional pulldee).
    if (flags.length > 0) {
      await supabaseAdmin.from("notifications").upsert({
        id: `notif-risk-${claimed.id}`,
        owner_id: claimed.owner_id,
        recipient_type: "doctor",
        recipient_name: patientName,
        message: `🚨 URGENTE: ${patientName} ha marcado indicadores de riesgo en «${instrument}». Revisa la ficha y contacta con el paciente.`,
        type: "clinical_risk",
        channel: "system",
        status: "sent",
        date: submittedAt,
      }, { onConflict: "id" });
    }

    await supabaseAdmin.from("audit_logs").insert({
      id: crypto.randomUUID(),
      owner_id: claimed.owner_id,
      patient_id: claimed.patient_id,
      patient_name: patientName,
      action: "portal_escala_completada",
      details: "Escala autoadministrada recibida vía portal (token de un solo uso).",
      timestamp: submittedAt,
    });

    // El body de respuesta NO incluye score ni severidad: el portal nunca
    // muestra la puntuación al paciente (decisión de seguridad clínica).
    res.json({ state: "ok" });
  } catch (err: any) {
    console.error("[portal] fallo procesando escala:", err.message);
    res.status(500).json({ error: "Fallo al procesar la escala", code: "PORTAL_ASSESSMENT_FAILED" });
  }
});

// =============================================================================
// EMA — Ecological Momentary Assessment (PSI-34)
// Token de portal purpose:"ema" con TTL de 30 días.
// El paciente usa el mismo flujo que assessment para enviar check-ins diarios.
// =============================================================================

const EMA_TTL_MS = 30 * 24 * 3600_000;

// (a) Autenticado — el profesional activa/envía el enlace EMA a un paciente.
// Body: { patientId, emaConfig }  (emaConfig = configuración del diario).
// El consentimiento específico (emaConsent) se marca aquí al activar.
app.post("/api/portal/ema", requireAuth, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  const { patientId, emaConfig } = req.body || {};
  if (typeof patientId !== "string") {
    return res.status(400).json({ error: "Datos incompletos", code: "BAD_REQUEST" });
  }
  if (!emaConfig || typeof emaConfig !== "object") {
    return res.status(400).json({ error: "Configuración EMA inválida", code: "BAD_EMA_CONFIG" });
  }
  try {
    // Ownership check
    const { data: patient, error: patientErr } = await supabaseAdmin
      .from("patients")
      .select("id, name")
      .eq("id", patientId)
      .eq("owner_id", (req as any).userId)
      .maybeSingle();
    if (patientErr) throw patientErr;
    if (!patient) {
      return res.status(404).json({ error: "Paciente no encontrado", code: "PATIENT_NOT_FOUND" });
    }

    const token = generatePortalTokenSecret();
    const expiresAt = new Date(Date.now() + EMA_TTL_MS).toISOString();

    const { error: insertErr } = await supabaseAdmin.from("portal_tokens").insert({
      id: crypto.randomUUID(),
      owner_id: (req as any).userId,
      token,
      patient_id: patientId,
      purpose: "ema",
      expires_at: expiresAt,
      meta: { emaConfig },
    });
    if (insertErr) throw insertErr;

    // Guardar consentimiento EMA + config en el paciente
    const now = new Date().toISOString();
    const { error: updateErr } = await supabaseAdmin
      .from("patients")
      .update({
        ema_consent: true,
        ema_consent_date: now,
        ema_config: { ...emaConfig, portalTokenId: undefined },
      })
      .eq("id", patientId)
      .eq("owner_id", (req as any).userId);
    if (updateErr) throw updateErr;

    res.json({ link: buildPortalLink(token), expiresAt });
  } catch (err: any) {
    console.error("[portal] fallo activando EMA:", err.message);
    res.status(500).json({ error: "Fallo al activar el diario", code: "PORTAL_EMA_CREATE_FAILED" });
  }
});

// (b) Público — devuelve la configuración EMA del diario para este token.
// Expone: firstName, items, thresholds. Nunca datos clínicos.
app.get("/api/portal/ema/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (error) throw error;

    const state = classifyToken(row, Date.now());
    if (state !== "valid" || !row || row.purpose !== "ema") {
      return res.json({ state: state === "valid" ? "not_found" : state });
    }

    const { data: patient } = await supabaseAdmin
      .from("patients")
      .select("name, ema_config")
      .eq("id", row.patient_id)
      .maybeSingle();
    const firstName = (patient?.name || "").trim().split(/\s+/)[0] || "";
    const emaConfig = row.meta?.emaConfig || patient?.ema_config || {};

    // Items por defecto si no hay config
    const items = emaConfig.items || [
      { id: "mood", type: "mood", label: "¿Cómo te sientes hoy?", min: 1, max: 10, required: true },
      { id: "sleep", type: "sleep", label: "Horas de sueño", min: 0, max: 24, required: false },
      { id: "anxiety", type: "anxiety", label: "Nivel de ansiedad", min: 1, max: 10, required: false },
      { id: "free_text", type: "free_text", label: "Notas libres (opcional)", required: false },
    ];

    res.json({
      state: "valid",
      purpose: "ema",
      firstName,
      items,
      moodThreshold: emaConfig.moodThreshold ?? 4,
      anxietyThreshold: emaConfig.anxietyThreshold ?? 7,
    });
  } catch (err: any) {
    console.error("[portal] fallo consultando EMA:", err.message);
    res.status(500).json({ error: "Fallo al consultar el diario", code: "PORTAL_EMA_LOOKUP_FAILED" });
  }
});

// (c) Público — envío de check-in EMA (una entrada por fecha por paciente).
// Claim atómico: solo se procesa si el token no ha sido usado.
app.post("/api/portal/ema/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error: lookupErr } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    const preState = classifyToken(row, Date.now());
    if (preState !== "valid" || !row || row.purpose !== "ema") {
      return res.json({ state: preState === "valid" ? "not_found" : preState });
    }

    const { mood, sleep, anxiety, freeText, date } = req.body || {};
    if (typeof mood !== "number" || mood < 1 || mood > 10) {
      return res.status(400).json({ error: "Ánimo inválido (1-10)", code: "BAD_MOOD" });
    }
    if (sleep !== undefined && (typeof sleep !== "number" || sleep < 0 || sleep > 24)) {
      return res.status(400).json({ error: "Sueño inválido (0-24 horas)", code: "BAD_SLEEP" });
    }
    if (anxiety !== undefined && (typeof anxiety !== "number" || anxiety < 1 || anxiety > 10)) {
      return res.status(400).json({ error: "Ansiedad inválida (1-10)", code: "BAD_ANXIETY" });
    }
    const entryDate = typeof date === "string" ? date : new Date().toISOString().slice(0, 10);

    // Claim atómico del token (el paciente puede reintentar tras error de red;
    // no queremos duplicar entradas por un segundo envío).
    const { data: claimed, error: claimErr } = await supabaseAdmin
      .from("portal_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("token", req.params.token)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("id, owner_id, patient_id, meta")
      .maybeSingle();
    if (claimErr) throw claimErr;

    if (!claimed) {
      const { data: freshRow } = await supabaseAdmin
        .from("portal_tokens")
        .select("used_at, expires_at")
        .eq("token", req.params.token)
        .maybeSingle();
      const state = classifyToken(freshRow, Date.now());
      return res.json({ state: state === "valid" ? "used" : state });
    }

    // Guardar la entrada EMA
    const entryId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const { error: entryErr } = await supabaseAdmin.from("ema_entries").insert({
      id: entryId,
      owner_id: claimed.owner_id,
      patient_id: claimed.patient_id,
      date: entryDate,
      mood,
      sleep: sleep ?? null,
      anxiety: anxiety ?? null,
      free_text: (freeText && typeof freeText === "string" && freeText.length > 0) ? freeText.slice(0, 500) : null,
      created_at: createdAt,
    });
    if (entryErr) {
      // Si ya existe una entrada para esa fecha (unique constraint), es ok —
      // el paciente ya envió hoy. Devolvemos ok idempotente.
      if (entryErr.code === "23505") {
        return res.json({ state: "ok" });
      }
      throw entryErr;
    }

    // Notificar al profesional (streak se comprueba en el cliente tras el pull).
    // El mensaje NO contiene free_text (RGPD Art. 9).
    await supabaseAdmin.from("notifications").upsert({
      id: `notif-ema-${entryId}`,
      owner_id: claimed.owner_id,
      recipient_type: "doctor",
      recipient_name: "",
      message: `Nuevo check-in EMA recibido de tu paciente.`,
      type: "ema_streak_alert",
      date: createdAt,
      channel: "system",
      status: "pending",
    });

    // Audit log
    await supabaseAdmin.from("audit_logs").insert({
      id: crypto.randomUUID(),
      owner_id: claimed.owner_id,
      patient_id: claimed.patient_id,
      action: "portal_ema_entry_received",
      details: "Entrada EMA recibida vía portal (token de un solo uso).",
      timestamp: createdAt,
    });

    res.json({ state: "ok" });
  } catch (err: any) {
    console.error("[portal] fallo procesando EMA:", err.message);
    res.status(500).json({ error: "Fallo al procesar el check-in", code: "PORTAL_EMA_FAILED" });
  }
});

// 5. Recordatorios REALES de cita (email vía Resend / WhatsApp vía Twilio).
// Respeta el consentimiento del paciente: sin consentimiento NO se envía y se
// devuelve estado 'blocked_no_consent'. Si no hay proveedor configurado, el
// envío se marca como 'simulated' para no romper el modo local/desarrollo.
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const RESEND_FROM = process.env.RESEND_FROM; // p. ej. "Consulta <citas@tudominio.com>"
const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP_FROM = process.env.TWILIO_WHATSAPP_FROM; // p. ej. "whatsapp:+14155238886"

async function sendEmailResend(to: string, subject: string, text: string) {
  if (!RESEND_API_KEY || !RESEND_FROM) return { status: "simulated" as const };
  const resp = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: RESEND_FROM, to, subject, text }),
  });
  if (!resp.ok) {
    const detail = await resp.text();
    throw new Error(`Resend ${resp.status}: ${detail}`);
  }
  const data: any = await resp.json();
  return { status: "sent" as const, providerId: data?.id };
}

async function sendWhatsAppTwilio(to: string, body: string) {
  if (!TWILIO_SID || !TWILIO_TOKEN || !TWILIO_WHATSAPP_FROM) return { status: "simulated" as const };
  const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`;
  const form = new URLSearchParams({
    From: TWILIO_WHATSAPP_FROM,
    To: to.startsWith("whatsapp:") ? to : `whatsapp:${to}`,
    Body: body,
  });
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${TWILIO_SID}:${TWILIO_TOKEN}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  if (!resp.ok) {
    const detail = await resp.text();
    throw new Error(`Twilio ${resp.status}: ${detail}`);
  }
  const data: any = await resp.json();
  return { status: "sent" as const, providerId: data?.sid };
}

app.post("/api/notify/appointment-reminder", requireAuth, async (req, res) => {
  const { channel, to, consent, patientName, date, time, appointmentId, patientId } = req.body || {};

  // RGPD: sin consentimiento de notificaciones del paciente, no se envía.
  if (consent !== true) {
    return res.json({ status: "blocked_no_consent" });
  }
  if (!to) {
    return res.status(400).json({ error: "Falta el destinatario", code: "NO_RECIPIENT" });
  }

  const fecha = date ? new Date(date).toLocaleDateString("es-ES") : "";
  let texto = `Hola ${patientName || ""}, te recordamos tu cita el ${fecha}${time ? ` a las ${time}` : ""}. Por favor confirma tu asistencia.`;

  // Portal del paciente (PSI-25): si hay Supabase y sabemos qué cita/paciente
  // es, generamos un token de un solo uso y añadimos el link al mensaje. Un
  // fallo aquí (o la ausencia de ids) nunca bloquea el envío del recordatorio.
  const ownerId = (req as any).userId;
  if (supabaseAdmin && appointmentId && patientId && ownerId) {
    const startsAt = date && time ? Date.parse(`${date}T${time}`) : Date.now();
    const tok = await createPortalToken({ ownerId, patientId, appointmentId, appointmentStart: startsAt });
    if (tok) texto += `\n\nGestiona tu cita aquí: ${buildPortalLink(tok)}`;
  }

  try {
    let result: { status: string; providerId?: string };
    if (channel === "email") {
      result = await sendEmailResend(to, "Recordatorio de tu cita", texto);
    } else if (channel === "whatsapp") {
      result = await sendWhatsAppTwilio(to, texto);
    } else {
      return res.status(400).json({ error: "Canal no soportado", code: "BAD_CHANNEL" });
    }
    res.json({ channel, ...result });
  } catch (error: any) {
    console.error("Envío de recordatorio fallido:", error.message);
    res.json({ channel, status: "failed", error: error.message });
  }
});

// =============================================================================
// SCHEDULER: secuencias de mensajes automatizados (PSI-27)
// =============================================================================
// runSequenceSweep unifica los tres barridos periódicos. Cada secuencia es
// idempotente (usa notification ID determinista para no duplicar envíos).
const REMINDER_WINDOW_HOURS = 48;
const REMINDER_SWEEP_INTERVAL_MS = 60 * 60 * 1000; // cada hora

async function runReminderSweep(): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    const now = Date.now();
    const todayStr = new Date(now).toISOString().split("T")[0];
    const maxDateStr = new Date(now + REMINDER_WINDOW_HOURS * 3600_000).toISOString().split("T")[0];

    const { data: apps, error } = await supabaseAdmin
      .from("appointments")
      .select("*")
      .eq("status", "scheduled")
      .eq("reminder_sent", false)
      .gte("date", todayStr)
      .lte("date", maxDateStr);
    if (error) throw error;

    for (const app of apps || []) {
      // Solo citas cuyo inicio cae dentro de la ventana (y no en el pasado).
      const startsAt = new Date(`${app.date}T${app.time || "00:00"}:00`).getTime();
      const hoursAway = (startsAt - now) / 3600_000;
      if (hoursAway < 0 || hoursAway > REMINDER_WINDOW_HOURS) continue;

      const { data: patient } = await supabaseAdmin
        .from("patients")
        .select("id, email, phone, notification_consent")
        .eq("id", app.patient_id)
        .maybeSingle();
      if (!patient) continue;

      const fecha = new Date(app.date).toLocaleDateString("es-ES");
      let texto = `Hola ${app.patient_name}, te recordamos tu cita el ${fecha} a las ${app.time}. Por favor confirma tu asistencia.`;

      const results: { channel: string; status: string }[] = [];

      if (patient.notification_consent !== true) {
        results.push({ channel: "system", status: "blocked_no_consent" });
      } else if (!(app.notify_email && patient.email) && !(app.notify_whatsapp && patient.phone)) {
        // Sin canal configurado: no se enviará nada este barrido, así que no
        // se crea token de portal (evitaría filas huérfanas — hallazgo de
        // revisión, PSI-25). Se reintentará en el siguiente barrido.
      } else {
        // Portal del paciente (PSI-25): un token por barrido — solo se crea
        // cuando SÍ va a intentarse un envío real (evita filas huérfanas si
        // el paciente no tiene canal configurado o no da consentimiento).
        const tok = await createPortalToken({ ownerId: app.owner_id, patientId: app.patient_id, appointmentId: app.id, appointmentStart: startsAt });
        if (tok) texto += `\n\nGestiona tu cita aquí: ${buildPortalLink(tok)}`;

        if (app.notify_email && patient.email) {
          try {
            const r = await sendEmailResend(patient.email, "Recordatorio de tu cita", texto);
            results.push({ channel: "email", status: r.status });
          } catch (err: any) {
            results.push({ channel: "email", status: "failed" });
            console.error(`[reminders] fallo email cita ${app.id}:`, err.message);
          }
        }
        if (app.notify_whatsapp && patient.phone) {
          try {
            const r = await sendWhatsAppTwilio(patient.phone, texto);
            results.push({ channel: "whatsapp", status: r.status });
          } catch (err: any) {
            results.push({ channel: "whatsapp", status: "failed" });
            console.error(`[reminders] fallo whatsapp cita ${app.id}:`, err.message);
          }
        }
      }

      if (results.length === 0) continue; // sin canales activos: no hay nada que hacer

      // Marca la cita como recordada si al menos un envío tuvo éxito (o quedó
      // bloqueada por consentimiento: no se debe reintentar).
      const anyDone = results.some(r => r.status === "sent" || r.status === "simulated" || r.status === "blocked_no_consent");
      if (anyDone) {
        await supabaseAdmin.from("appointments").update({ reminder_sent: true }).eq("id", app.id);
      }

      // Registra el resultado como notificaciones del sistema (visibles en la app).
      for (const r of results) {
        const status = r.status === "simulated" ? "sent" : r.status;
        await supabaseAdmin.from("notifications").upsert({
          id: `notif-remind-${app.id}-${r.channel}`,
          owner_id: app.owner_id,
          recipient_type: "patient",
          recipient_name: app.patient_name,
          message: status === "blocked_no_consent"
            ? `Recordatorio automático NO enviado a ${app.patient_name} (cita ${fecha} ${app.time}): sin consentimiento de notificaciones.`
            : status === "failed"
              ? `Fallo en el recordatorio automático (${r.channel}) a ${app.patient_name} para la cita del ${fecha} ${app.time}.`
              : `Recordatorio automático (${r.channel}) enviado a ${app.patient_name} para la cita del ${fecha} ${app.time}.`,
          type: "appointment_reminder",
          channel: r.channel === "system" ? "system" : r.channel,
          status,
          date: new Date().toISOString(),
        }, { onConflict: "id" });
      }
    }
  } catch (err: any) {
    console.error("[reminders] barrido de recordatorios fallido:", err.message);
  }
}

// =============================================================================
// SCHEDULER: secuencias de mensajes automatizados (PSI-27)
// =============================================================================
// Cada barrido consume la configuración de secuencias desde app_settings del
// owner y es idempotente (mismo notification ID = no duplica).
// No requiere Supabase: si no hay conexión, el barrido se salta (nada que hacer).

// Importación perezosa de las funciones puras de secuencia (se evitan imports
// circulares con los módulos del frontend — estas no dependen de ellos).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const seqUtils = require("./src/utils/messageSequences") as typeof import("./src/utils/messageSequences");

const SEQ_SWEEP_INTERVAL_MS = 60 * 60 * 1000; // cada hora (misma frecuencia que recordatorios)

/**
 * Construye un portal link de reenganche para una cita cancelada/no-show.
 * Lo usa runNoShowSweep para añadir el link al mensaje.
 */
async function buildReengagementPortalLink(
  ownerId: string,
  patientId: string,
  appointmentId: string,
  appointmentDate: string,
  appointmentTime: string,
): Promise<string | undefined> {
  if (!supabaseAdmin) return undefined;
  try {
    const startsAt = new Date(`${appointmentDate}T${appointmentTime}:00`).getTime();
    const tok = await createPortalToken({ ownerId, patientId, appointmentId, appointmentStart: startsAt });
    return tok ? buildPortalLink(tok) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Barra todas las citas canceladas/no-show cuya ventana de 48h ha transcurrido
 * y envía el mensaje de reenganche si procede (consentimiento + no enviado aún).
 */
async function runNoShowSweep(): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    const now = Date.now();
    const cutoff48h = new Date(now - 48 * 3600_000).toISOString(); // ≥48h atrás

    // Citas canceladas o no-show con fecha+hora ya pasadas hace ≥48h.
    const { data: apps, error } = await supabaseAdmin
      .from("appointments")
      .select("id, owner_id, patient_id, patient_name, date, time")
      .in("status", ["canceled", "no_show"])
      .lt("date", cutoff48h.split("T")[0]); // fecha ya pasó
    if (error || !apps?.length) return;

    for (const app of apps) {
      const startsAt = new Date(`${app.date}T${app.time || "00:00"}:00`).getTime();
      if (now < startsAt + 48 * 3600_000) continue; // ventana aún no transcurrida

      // Obtener settings del owner para la configuración de secuencias.
      const { data: settings } = await supabaseAdmin
        .from("app_settings")
        .select("clinic_name, sequences")
        .eq("user_id", app.owner_id)
        .maybeSingle();

      const seq = seqUtils.getSequenceSettings(settings ?? {});
      if (!seq.enabled || !seq.noShowReengagement.enabled) continue;

      const patient = await (
        await import("@supabase/supabase-js")
      ).createClient(
        supabaseUrl!,
        supabaseServiceKey!,
        { auth: { persistSession: false } },
      );
      const { data: p } = await patient
        .from("patients")
        .select("id, name, email, phone, notification_consent")
        .eq("id", app.patient_id)
        .maybeSingle();
      if (!p) continue;

      // Verificar idempotencia: ¿ya se envió seq-noshow-{appointmentId}?
      const notifId = seqUtils.noShowNotifId(app.id);
      const { data: existing } = await supabaseAdmin
        .from("notifications")
        .select("id")
        .eq("owner_id", app.owner_id)
        .eq("id", notifId)
        .maybeSingle();
      if (existing) continue;

      if (p.notification_consent !== true) {
        await supabaseAdmin.from("notifications").upsert({
          id: notifId, owner_id: app.owner_id,
          recipient_type: "patient", recipient_name: p.name,
          message: `Mensaje de reenganche NO enviado a ${p.name} (cita ${app.date}): sin consentimiento de notificaciones.`,
          type: "no_show_reengagement", channel: "system",
          status: "blocked_no_consent", date: new Date().toISOString(),
        }, { onConflict: "id" });
        continue;
      }

      const channel = seq.noShowReengagement.channel;
      const recipient = channel === "email" ? p.email : p.phone;
      if (!recipient) continue;

      const portalLink = await buildReengagementPortalLink(
        app.owner_id, app.patient_id, app.id, app.date, app.time,
      );
      const fecha = new Date(`${app.date}T${app.time || "00:00"}:00`).toLocaleDateString("es-ES");
      const message = seqUtils.buildNoShowMessage(seq.noShowReengagement.template, {
        nombre: p.name, fecha, portalLink: portalLink ?? "",
        clinicName: settings?.clinic_name ?? "",
      });

      const subject = "Nos gustaría saber cómo estás";
      let status: "sent" | "simulated" | "failed" | "blocked_no_consent" = "blocked_no_consent";

      if (channel === "email") {
        try {
          const r = await sendEmailResend(recipient, subject, message);
          status = r.status;
        } catch (err: any) {
          console.error(`[sequences] fallo email noshow ${app.id}:`, err.message);
          status = "failed";
        }
      } else {
        try {
          const r = await sendWhatsAppTwilio(recipient, message);
          status = r.status;
        } catch (err: any) {
          console.error(`[sequences] fallo whatsapp noshow ${app.id}:`, err.message);
          status = "failed";
        }
      }

      await supabaseAdmin.from("notifications").upsert({
        id: notifId, owner_id: app.owner_id,
        recipient_type: "patient", recipient_name: p.name,
        message: status === "failed"
          ? `Fallo en el mensaje de reenganche (${channel}) a ${p.name} (cita ${fecha}).`
          : `Mensaje de reenganche (${channel}) enviado a ${p.name} (cita ${fecha}).`,
        type: "no_show_reengagement",
        channel, status: status === "simulated" ? "sent" : status,
        date: new Date().toISOString(),
      }, { onConflict: "id" });
    }
  } catch (err: any) {
    console.error("[sequences] barrido noshow fallido:", redactError(err));
  }
}

/**
 * Barra citas canceladas que coincidan con preferencias de pacientes en espera
 * y les envía una oferta automática (PSI-49).
 */
async function runWaitlistSweep(): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    const now = Date.now();
    const cutoff = new Date(now + 7 * 24 * 3600_000).toISOString().split("T")[0]; // slots en los próximos 7 días

    // Citas canceladas en el futuro próximo (huecos disponibles)
    const { data: slots, error: slotsErr } = await supabaseAdmin
      .from("appointments")
      .select("id, owner_id, date, time, duration_minutes")
      .eq("status", "canceled")
      .gte("date", new Date().toISOString().split("T")[0])
      .lte("date", cutoff);
    if (slotsErr || !slots?.length) return;

    for (const slot of slots) {
      // Pacientes en espera whose preferences match this slot
      const slotDay = new Date(`${slot.date}T${slot.time || "00:00"}:00`).getDay();
      const slotHour = parseInt((slot.time || "09").split(":")[0], 10);

      // Obtener waitlist entries para este owner
      const { data: waitlist, error: wlErr } = await supabaseAdmin
        .from("waitlist")
        .select("*")
        .eq("owner_id", slot.owner_id)
        .eq("status", "waiting")
        .order("priority", { ascending: true })
        .limit(10);
      if (wlErr || !waitlist?.length) continue;

      for (const entry of waitlist) {
        const meta = (entry.meta ?? {}) as any;
        const prefDays: number[] = meta.preferredDays ?? [0, 1, 2, 3, 4, 5, 6];
        const prefHours: number[] = meta.preferredHours ?? [];

        if (!prefDays.includes(slotDay)) continue;
        if (prefHours.length > 0 && !prefHours.includes(slotHour)) continue;

        // Encontrado un match — crear oferta
        const token = generatePortalTokenSecret();
        const { data: settings } = await supabaseAdmin
          .from("app_settings")
          .select("clinic_name")
          .eq("user_id", slot.owner_id)
          .maybeSingle();

        // Guardar token con meta
        await supabaseAdmin.from("portal_tokens").insert({
          token,
          owner_id: slot.owner_id,
          patient_id: entry.patient_id,
          purpose: "waitlist_offer",
          expires_at: new Date(now + 4 * 3600_000).toISOString(), // 4h
          meta: {
            appointmentId: slot.id,
            slotDate: slot.date,
            slotTime: slot.time,
            durationMinutes: slot.duration_minutes,
            patientName: entry.patient_name,
            clinicName: settings?.clinic_name ?? "",
          },
        });

        // Actualizar estado del waitlist entry
        await supabaseAdmin
          .from("waitlist")
          .update({ status: "offered", last_offer_token_id: token })
          .eq("id", entry.id);

        // Enviar notificación al paciente
        const patient = await (
          await import("@supabase/supabase-js")
        ).createClient(
          supabaseUrl!,
          supabaseServiceKey!,
          { auth: { persistSession: false } },
        );
        const { data: p } = await patient
          .from("patients")
          .select("id, name, email, phone, notification_consent")
          .eq("id", entry.patient_id)
          .maybeSingle();
        if (!p) continue;

        const offerLink = `${process.env.PUBLIC_URL ?? "https://psicogestion.app"}/p/waitlist-offer/${token}`;
        const fecha = new Date(`${slot.date}T${slot.time || "00:00"}:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
        let message = `¡Hola ${p.name}! Tenemos un hueco disponible el ${fecha} a las ${slot.time}. ¿Quieres apuntarte? Accede aquí para aceptarlo (caduca en 4 horas): ${offerLink}`;
        let status: "sent" | "simulated" | "failed" | "blocked_no_consent" = "blocked_no_consent";

        if (p.notification_consent === true && p.phone) {
          try {
            const r = await sendWhatsAppTwilio(p.phone, message);
            status = r.status;
          } catch (err: any) {
            status = "failed";
            console.error("[waitlist] fallo whatsapp:", err.message);
          }
        } else if (p.notification_consent !== true) {
          status = "blocked_no_consent";
        }

        await supabaseAdmin.from("notifications").insert({
          id: `wl-${entry.id}-${slot.id}`,
          owner_id: slot.owner_id,
          recipient_type: "patient",
          recipient_name: p.name,
          message: `Oferta de cita enviada a ${p.name} para el ${slot.date} ${slot.time} (${status}).`,
          type: "waitlist_offer",
          channel: "whatsapp",
          status,
          date: new Date().toISOString(),
        });

        // Solo ofrecemos al primer match por slot
        break;
      }
    }
  } catch (err: any) {
    console.error("[waitlist] barrido fallido:", redactError(err));
  }
}

/**
 * Barra pacientes inactivos cuyo periodo de seguimiento ha transcurrido
 * y envía el mensaje de reactivación si hay consentimiento y no se ha enviado
 * para ese periodo de meses.
 */
async function runReactivationSweep(): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    const { data: patients, error } = await supabaseAdmin
      .from("patients")
      .select("id, owner_id, name, email, phone, notification_consent, updated_at")
      .eq("status", "inactive");
    if (error || !patients?.length) return;

    for (const p of patients) {
      const { data: settings } = await supabaseAdmin
        .from("app_settings")
        .select("clinic_name, sequences")
        .eq("user_id", p.owner_id)
        .maybeSingle();

      const seq = seqUtils.getSequenceSettings(settings ?? {});
      if (!seq.enabled || !seq.patientReactivation.enabled) continue;

      const months = seq.patientReactivation.followupMonths;
      const notifId = seqUtils.reactivationNotifId(p.id, months);

      const { data: existing } = await supabaseAdmin
        .from("notifications")
        .select("id")
        .eq("owner_id", p.owner_id)
        .eq("id", notifId)
        .maybeSingle();
      if (existing) continue;

      // ¿Han transcurrido followupMonths desde updated_at (momento de la baja)?
      const inactiveMs = new Date(p.updated_at).getTime();
      const requiredMs = months * 30 * 24 * 3600_000;
      if (Date.now() < inactiveMs + requiredMs) continue;

      if (p.notification_consent !== true) {
        await supabaseAdmin.from("notifications").upsert({
          id: notifId, owner_id: p.owner_id,
          recipient_type: "patient", recipient_name: p.name,
          message: `Mensaje de reactivación NO enviado a ${p.name}: sin consentimiento de notificaciones.`,
          type: "patient_reactivation", channel: "system",
          status: "blocked_no_consent", date: new Date().toISOString(),
        }, { onConflict: "id" });
        continue;
      }

      const channel = seq.patientReactivation.channel;
      const recipient = channel === "email" ? p.email : p.phone;
      if (!recipient) continue;

      // Generar un portal link genérico (sin cita específica).
      const portalLink = `${process.env.APP_URL || ""}/`;
      const message = seqUtils.buildReactivationMessage(seq.patientReactivation.template, {
        nombre: p.name, portalLink, clinicName: settings?.clinic_name ?? "",
      });

      const subject = "¿Cómo estás? Queremos saber de ti";
      let status: "sent" | "simulated" | "failed" = "failed";

      if (channel === "email") {
        try {
          const r = await sendEmailResend(recipient, subject, message);
          status = r.status;
        } catch (err: any) {
          console.error(`[sequences] fallo email reactivar ${p.id}:`, err.message);
          status = "failed";
        }
      } else {
        try {
          const r = await sendWhatsAppTwilio(recipient, message);
          status = r.status;
        } catch (err: any) {
          console.error(`[sequences] fallo whatsapp reactivar ${p.id}:`, err.message);
          status = "failed";
        }
      }

      await supabaseAdmin.from("notifications").upsert({
        id: notifId, owner_id: p.owner_id,
        recipient_type: "patient", recipient_name: p.name,
        message: status === "failed"
          ? `Fallo en el mensaje de reactivación (${channel}) a ${p.name}.`
          : `Mensaje de reactivación (${channel}) enviado a ${p.name}.`,
        type: "patient_reactivation",
        channel, status: status === "simulated" ? "sent" : status,
        date: new Date().toISOString(),
      }, { onConflict: "id" });
    }
  } catch (err: any) {
    console.error("[sequences] barrido reactivación fallido:", redactError(err));
  }
}

/**
 * Barra citas creadas en la última hora que sean la primera de su paciente
 * y envía el mensaje de preparación si hay consentimiento y no se ha enviado
 * aún para ese paciente.
 */
async function runFirstAppointmentSweep(): Promise<void> {
  if (!supabaseAdmin) return;
  try {
    const cutoff = new Date(Date.now() - 3600_000).toISOString(); // 1h atrás

    // Citas creadas en la última hora (todas las que potencialmente son nuevas).
    const { data: apps, error } = await supabaseAdmin
      .from("appointments")
      .select("id, owner_id, patient_id, patient_name, date, time, created_at")
      .gte("created_at", cutoff);
    if (error || !apps?.length) return;

    for (const app of apps) {
      const { data: settings } = await supabaseAdmin
        .from("app_settings")
        .select("clinic_name, sequences")
        .eq("user_id", app.owner_id)
        .maybeSingle();

      const seq = seqUtils.getSequenceSettings(settings ?? {});
      if (!seq.enabled || !seq.firstAppointmentPrep.enabled) continue;

      const notifId = seqUtils.firstApptNotifId(app.patient_id);

      // ¿Ya se envió un mensaje de primera cita a este paciente?
      const { data: existing } = await supabaseAdmin
        .from("notifications")
        .select("id")
        .eq("owner_id", app.owner_id)
        .eq("id", notifId)
        .maybeSingle();
      if (existing) continue;

      // ¿Es esta la primera cita del paciente? (ninguna otra cita existe).
      const { count } = await supabaseAdmin
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("patient_id", app.patient_id);
      if (!count || count > 1) continue; // no es la primera o hay error

      const patient = await (
        await import("@supabase/supabase-js")
      ).createClient(
        supabaseUrl!,
        supabaseServiceKey!,
        { auth: { persistSession: false } },
      );
      const { data: p } = await patient
        .from("patients")
        .select("id, name, email, phone, notification_consent")
        .eq("id", app.patient_id)
        .maybeSingle();
      if (!p) continue;

      if (p.notification_consent !== true) {
        await supabaseAdmin.from("notifications").upsert({
          id: notifId, owner_id: app.owner_id,
          recipient_type: "patient", recipient_name: p.name,
          message: `Mensaje de preparación de primera cita NO enviado a ${p.name}: sin consentimiento de notificaciones.`,
          type: "first_appointment_prep", channel: "system",
          status: "blocked_no_consent", date: new Date().toISOString(),
        }, { onConflict: "id" });
        continue;
      }

      const channel = seq.firstAppointmentPrep.channel;
      const recipient = channel === "email" ? p.email : p.phone;
      if (!recipient) continue;

      const fecha = new Date(`${app.date}T${app.time || "00:00"}:00`)
        .toLocaleDateString("es-ES", { dateStyle: "full" });
      const message = seqUtils.buildFirstAppointmentMessage(seq.firstAppointmentPrep.template, {
        nombre: p.name, fecha,
        clinicName: settings?.clinic_name ?? "",
      });

      const subject = `Bienvenido/a a ${settings?.clinic_name ?? "nuestra consulta"}`;
      let status: "sent" | "simulated" | "failed" = "failed";

      if (channel === "email") {
        try {
          const r = await sendEmailResend(recipient, subject, message);
          status = r.status;
        } catch (err: any) {
          console.error(`[sequences] fallo email primera cita ${app.id}:`, err.message);
          status = "failed";
        }
      } else {
        try {
          const r = await sendWhatsAppTwilio(recipient, message);
          status = r.status;
        } catch (err: any) {
          console.error(`[sequences] fallo whatsapp primera cita ${app.id}:`, err.message);
          status = "failed";
        }
      }

      await supabaseAdmin.from("notifications").upsert({
        id: notifId, owner_id: app.owner_id,
        recipient_type: "patient", recipient_name: p.name,
        message: status === "failed"
          ? `Fallo en el mensaje de preparación de primera cita (${channel}) a ${p.name}.`
          : `Mensaje de preparación de primera cita (${channel}) enviado a ${p.name} (cita ${fecha}).`,
        type: "first_appointment_prep",
        channel, status: status === "simulated" ? "sent" : status,
        date: new Date().toISOString(),
      }, { onConflict: "id" });
    }
  } catch (err: any) {
    console.error("[sequences] barrido primera cita fallido:", redactError(err));
  }
}

/**
 * Corre los tres barridos de secuencia. Cada uno es independiente
 * y no falla los demás (try/catch individual).
 */
async function runSequenceSweep(): Promise<void> {
  await Promise.allSettled([
    runNoShowSweep(),
    runReactivationSweep(),
    runFirstAppointmentSweep(),
    runWaitlistSweep(),
  ]);
}

if (supabaseAdmin) {
  setInterval(runReminderSweep, REMINDER_SWEEP_INTERVAL_MS);
  setInterval(runSequenceSweep, SEQ_SWEEP_INTERVAL_MS);
  // Primer barrido al arrancar (tras un pequeño margen para no competir con el boot).
  setTimeout(runReminderSweep, 15_000);
  setTimeout(runSequenceSweep, 20_000);
  console.log(`[reminders] Scheduler activo: barrido cada ${REMINDER_SWEEP_INTERVAL_MS / 60000} min, ventana ${REMINDER_WINDOW_HOURS}h.`);
  console.log(`[sequences] Scheduler activo: barrido cada ${SEQ_SWEEP_INTERVAL_MS / 60000} min.`);
}

// --- Server & Vite Middleware Configuration ---

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    // Portal del paciente (PSI-25): DEBE registrarse ANTES del middleware SPA
    // de Vite, porque `appType: "spa"` sirve `index.html` (el shell autenticado)
    // para cualquier ruta que no resuelva a un archivo — incluida `/p/:token`.
    app.get(["/p", "/p/*"], async (req, res, next) => {
      try {
        const raw = readFileSync(path.join(process.cwd(), "portal.html"), "utf8");
        const html = await vite.transformIndexHtml(req.originalUrl, raw);
        res.status(200).set("Content-Type", "text/html").end(html);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {

// =============================================================================
// Portal: Waitlist offer acceptance (PSI-49)
// =============================================================================

/** GET /api/portal/waitlist-offer/:token — consulta el estado de una oferta. */
app.get("/api/portal/waitlist-offer/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error: lookupErr } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    const state = classifyToken(row, Date.now());
    if (state !== "valid" || !row || row.purpose !== "waitlist_offer") {
      return res.json({ state: state === "valid" ? "not_found" : state });
    }

    // Meta contiene: appointmentId, slotDate, slotTime, patientName, clinicName
    const meta = (row.meta as any) ?? {};
    res.json({
      state: "valid",
      patientName: meta.patientName ?? "",
      slotDate: meta.slotDate ?? "",
      slotTime: meta.slotTime ?? "",
      clinicName: meta.clinicName ?? "",
    });
  } catch (err: any) {
    console.error("[waitlist-offer GET]", err.message);
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/portal/waitlist-offer/:token — acepta la oferta de cita. */
app.post("/api/portal/waitlist-offer/:token", portalRateLimit, async (req, res) => {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Supabase no configurado", code: "NO_SUPABASE" });
  }
  try {
    const { data: row, error: lookupErr } = await supabaseAdmin
      .from("portal_tokens")
      .select("id, owner_id, patient_id, purpose, expires_at, used_at, meta")
      .eq("token", req.params.token)
      .maybeSingle();
    if (lookupErr) throw lookupErr;

    const state = classifyToken(row, Date.now());
    if (state !== "valid" || !row || row.purpose !== "waitlist_offer") {
      return res.json({ state: "expired" });
    }

    const meta = (row.meta as any) ?? {};
    const { appointmentId, slotDate, slotTime, durationMinutes } = meta;
    if (!appointmentId || !slotDate || !slotTime) {
      return res.status(400).json({ error: "Metadatos de oferta incompletos" });
    }

    // Verificar que la cita original sigue cancelada y disponible
    const { data: existing, error: appErr } = await supabaseAdmin
      .from("appointments")
      .select("id, status")
      .eq("id", appointmentId)
      .maybeSingle();
    if (appErr) throw appErr;

    if (!existing) {
      return res.status(404).json({ error: "Cita no encontrada" });
    }

    if (existing.status !== "canceled") {
      return res.json({ state: "taken", message: "Este horario ya no está disponible. Por favor, contacta con la consulta." });
    }

    // Reservar la cita: cambiar status a scheduled, asignar paciente
    const { error: updateErr } = await supabaseAdmin
      .from("appointments")
      .update({
        status: "scheduled",
        patient_id: row.patient_id,
        patient_name: meta.patientName ?? "",
        reminder_sent: false,
      })
      .eq("id", appointmentId);
    if (updateErr) throw updateErr;

    // Marcar token como usado
    await supabaseAdmin
      .from("portal_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("id", row.id);

    res.json({ state: "accepted", message: "¡Cita confirmada! Te esperamos el " + slotDate + " a las " + slotTime + "." });
  } catch (err: any) {
    console.error("[waitlist-offer POST]", err.message);
    res.status(500).json({ error: err.message });
  }
});

    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Portal del paciente (PSI-25): también antes del catch-all del SPA principal.
    app.get(["/p", "/p/*"], (req, res) => {
      res.sendFile(path.join(distPath, "portal.html"));
    });
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Express] Servidor corriendo en http://localhost:${PORT}`);
  });
}

startServer();
