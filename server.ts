/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import { TRIAGE_SYMPTOMS } from "./src/generated/triageSymptoms";
import { filterTriageToDictionary } from "./src/utils/triage";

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
    console.error("Gemini report generation failed:", error);
    res.status(500).json({ error: "Fallo en la generación con Gemini API: " + error.message });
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
    console.error("Gemini autocomplete failed:", error);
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
    console.error("Gemini triage failed:", error);
    res.status(500).json({ error: "Fallo en la extracción de triaje con Gemini API: " + error.message });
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
    console.error("Retention review failed:", error);
    res.status(500).json({ error: "Fallo en la revisión de retención", code: "REVIEW_FAILED" });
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
  const { channel, to, consent, patientName, date, time } = req.body || {};

  // RGPD: sin consentimiento de notificaciones del paciente, no se envía.
  if (consent !== true) {
    return res.json({ status: "blocked_no_consent" });
  }
  if (!to) {
    return res.status(400).json({ error: "Falta el destinatario", code: "NO_RECIPIENT" });
  }

  const fecha = date ? new Date(date).toLocaleDateString("es-ES") : "";
  const texto = `Hola ${patientName || ""}, te recordamos tu cita el ${fecha}${time ? ` a las ${time}` : ""}. Por favor confirma tu asistencia.`;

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
// SCHEDULER: recordatorios automáticos de cita (24-48h antes)
// =============================================================================
// Cada hora busca citas programadas con recordatorio pendiente dentro de la
// ventana y las envía por los canales activos, respetando SIEMPRE el
// consentimiento de notificaciones del paciente (RGPD). Sin consentimiento se
// registra 'blocked_no_consent' y no se envía nada. Requiere Supabase
// configurado (en modo 100% local no hay datos en el servidor).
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
      const texto = `Hola ${app.patient_name}, te recordamos tu cita el ${fecha} a las ${app.time}. Por favor confirma tu asistencia.`;

      const results: { channel: string; status: string }[] = [];

      if (patient.notification_consent !== true) {
        results.push({ channel: "system", status: "blocked_no_consent" });
      } else {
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

if (supabaseAdmin) {
  setInterval(runReminderSweep, REMINDER_SWEEP_INTERVAL_MS);
  // Primer barrido al arrancar (tras un pequeño margen para no competir con el boot).
  setTimeout(runReminderSweep, 15_000);
  console.log(`[reminders] Scheduler activo: barrido cada ${REMINDER_SWEEP_INTERVAL_MS / 60000} min, ventana ${REMINDER_WINDOW_HOURS}h.`);
}

// --- Server & Vite Middleware Configuration ---

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Express] Servidor corriendo en http://localhost:${PORT}`);
  });
}

startServer();
