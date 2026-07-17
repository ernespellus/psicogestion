---
id: PSI-26
titulo: Escalas auto-administrables + tareas en el portal
modelo: opus
fase: 4
prioridad: media
depende_de: [PSI-17, PSI-25]
estado: hecho
completado: 2026-07-17
---

# Contexto

Bloque "Portal del paciente" (PSI-25→26). Formaliza el ítem del roadmap de `CLAUDE.md`
(escalas PHQ-9/GAD-7 auto-administrables con link tokenizado y corrección automática).
Especificación completa: `TICKETS.md` §PSI-26. Depende de PSI-17 (catálogo de
instrumentos + `scoreToSeverity`, ya hecho) y PSI-25 (portal por token, ya hecho:
`portal_tokens` con `purpose` extensible, endpoints públicos, página `/p/:token`,
rate-limit, patrón de un-solo-uso/caducidad).

## Tareas

- [ ] Ítems completos de PHQ-9/GAD-7 en `src/utils/instruments.ts` (hoy el catálogo
      de PSI-17 solo tiene puntos de corte/severidad, no los ítems para
      autoadministración — verificar el estado real antes de asumir qué falta).
- [ ] Nuevo `purpose: "assessment"` de `portal_tokens` (el tipo ya lo permite,
      `PortalToken.purpose` es `"appointment_confirm" | string` — no requiere
      migración de esquema, solo implementar el flujo).
- [ ] El profesional puede "enviar escala" desde la ficha del paciente → genera un
      token de portal con `purpose: "assessment"` y los metadatos del instrumento
      (qué escala, para qué paciente/evaluación pendiente).
- [ ] Página del portal (`/p/:token`) extendida para renderizar el cuestionario del
      instrumento y permitir responder desde el móvil sin login.
- [ ] Corrección automática de la respuesta con `scoreToSeverity` (PSI-17, ya
      existente en `src/utils/instruments.ts`) — el cálculo determinista vive en
      `src/utils/`, nunca en el cliente del portal de forma no reutilizada ni en el LLM.
- [ ] El resultado entra como `PastEvaluation.results` del paciente (mismo modelo de
      PSI-17) y alimenta la gráfica/alerta de deterioro (PSI-18) y los flujos de
      decisión (PSI-21) igual que una evaluación registrada por el profesional.
- [ ] Ítem 9 del PHQ-9 (ideación) positivo → notificación **urgente** al profesional
      (reutilizar el patrón de `SystemNotification`/banderas rojas de PSI-21 donde
      aplique; no reimplementar la lógica de bandera roja, solo disparar el aviso).
- [ ] Tareas entre sesiones (si ya existen desde PSI-23 — verificar si PSI-23 está
      implementado; si no, dejar el enganche preparado pero no bloquear este ticket
      por PSI-23) visibles en el portal con marca de completada.

## Criterios de aceptación (verificables)

- [ ] Ciclo completo: el profesional envía PHQ-9 desde la ficha → el paciente lo
      responde desde el portal sin login → el resultado aparece estructurado en la
      ficha con severidad calculada automáticamente (test + verificación manual).
- [ ] Ítem 9 del PHQ-9 positivo genera una notificación urgente al profesional (test).
- [ ] El token de evaluación sigue las mismas garantías de PSI-25: un solo uso o
      caducidad corta, error amable si se reutiliza/caduca, rate-limit activo (test:
      reutilizar el mismo `classifyToken`/claim atómico de PSI-25, no reimplementarlo).
- [ ] El portal en modo `assessment` nunca expone datos del paciente fuera de lo
      necesario para responder la escala (nombre de pila como mucho, nunca DNI,
      notas, diagnósticos ni otras evaluaciones).
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- **Reutilizar, no reimplementar**: el motor de tokens (`src/utils/portal.ts`,
  `classifyToken`, claim atómico, rate-limit) y el motor de corrección
  (`src/utils/instruments.ts`, `scoreToSeverity`) de PSI-17/PSI-25 ya existen y están
  testeados — este ticket es una extensión de `purpose`, no un sistema nuevo.
  Verificar leyendo el código real antes de asumir qué falta (invariante de la
  Constitución: nunca inventar).
- Cálculos deterministas (corrección de la escala) siempre en `src/utils/`, nunca en
  el LLM ni en el componente del portal.
- El portal es superficie pública sin autenticación de sesión — igual que en PSI-25,
  tratar cada entrada como no confiable.
- Coordinar la persistencia del resultado con el modelo `PastEvaluation` existente
  (PSI-17) para no duplicar el modelo de datos de evaluaciones.

## Diseño aprobado

(Arquitecto. Hallazgos verificados leyendo el código real de `main` tras la integración de PSI-25 — no asumidos. PSI-26 es una **extensión de `purpose`** sobre el motor de tokens ya existente, no un sistema nuevo.)

### Hallazgos de verificación (leídos, no inventados)

1. **El catálogo NO tiene los ítems.** `src/utils/instruments.ts` solo modela `acronym/name/maxScore/source/cutoffs[]` y la función `scoreToSeverity(acronym, rawScore)`. Confirmado: **faltan los ítems/preguntas** de PHQ-9 (9 ítems) y GAD-7 (7 ítems) y la escala Likert (0-3). Hay que añadirlos como **datos**.
2. **El motor de tokens de PSI-25 está completo y testeado** (`src/utils/portal.ts`: `classifyToken`, `actionToAppointmentUpdate`, `toPortalView`, `isValidPortalAction`). En `server.ts`: `generatePortalTokenSecret` (:274), `buildPortalLink` (:278), `createPortalToken` (:289), `portalRateLimit` (:320), y los endpoints `GET/POST /api/portal/appointment/:token` (:330/:369) con **claim atómico** (`update … .is("used_at", null).gt("expires_at", now).select().maybeSingle()`, :382-389). Todo esto se **reutiliza**, no se reimplementa.
3. **`portal_tokens` no tiene columna para metadatos de instrumento.** Sus columnas son `id, owner_id, token, patient_id, appointment_id, purpose, expires_at, used_at, action, created_at` (`supabase/schema.sql:117-131` de PSI-25). `purpose` es `text` extensible (default `appointment_confirm`), pero **no hay dónde guardar `instrument` ni `evaluationId`**. → Se requiere **una migración additive mínima**: `alter table portal_tokens add column if not exists meta jsonb;` (ver Decisiones — el "no requiere migración" de la nota del ticket se refería a `purpose`, que es cierto).
4. **`PastEvaluation` vive SOLO como jsonb en `patients.past_evaluations`** (`schema.sql:119`, mapper `mappers.ts:32/59`). No existe tabla de evaluaciones. `PastEvaluation.results?: EvaluationResult[]` (`types.ts:79`); `EvaluationResult = { instrument, rawScore, maxScore?, severity?, percentile? }` (`types.ts:6-12`); `status: "pendiente" | "pasado"`.
5. **`portal_tokens` se sincroniza solo-lectura al cliente** (`sync.ts:162`, `rowToPortalToken`, `localDB.savePortalToken`), NO está en `buildRow`/`RECONCILABLE`. El cliente ya pulldea los tokens → **este es el canal por el que el profesional recibe el resultado** sin que el servidor escriba en `patients.past_evaluations`.
6. **El motor de banderas rojas es puro y server-importable.** `src/utils/redFlags.ts#evaluateRedFlags(ctx)` lee `ctx.answers["phq9_item9"]` (regla `riesgo_suicida_phq9`, trigger `answer / phq9_item9 / gt / 0`, ver `src/generated/redFlags.ts:26-38`). **El ítem 9 se lee del answer individual, JAMÁS del total** — invariante ya codificado. Importable en `server.ts` igual que `triage.ts`/`portal.ts`.
7. **`SystemNotification.type`** (`types.ts:307`) = `"appointment_reminder" | "invoice_payment" | "session_evolution" | "psychometric_decline" | "portal_action"`. Sin campo de prioridad → la urgencia se expresa con un **valor de `type` nuevo**.
8. **Patrón de escritura server-side sin sesión**: `supabaseAdmin` (service key, bypassa RLS) con `owner_id` explícito en cada insert (audit_logs/notifications), porque `auth.uid()` es null con service key (`server.ts:424-447`). `requireAuth` fija `req.userId` = owner (`server.ts:38-49`); `apiFetch` (`src/lib/api.ts`) adjunta el Bearer.
9. **`PatientEvaluationsTable`** (`src/components/patient-details/PatientEvaluationsTable.tsx`) recibe callbacks del padre (`onCreate/onEdit/onDelete/onMarkApplied`). Punto de enganche del botón "Enviar escala".
10. **PSI-23 está PENDIENTE** (`TICKETS.md:264`, "🟠 … PENDIENTE"). → Las "tareas entre sesiones en el portal" **se dejan preparadas pero no se implementan ni bloquean** este ticket (ver Fuera de alcance).

### Decisiones de diseño (y alternativas descartadas)

- **El resultado NO se escribe desde el servidor en `patients.past_evaluations`.** El servidor solo guarda el resultado calculado en `portal_tokens.meta`; el **cliente del profesional lo materializa** al pulldear el token (append a la jsonb del paciente + `enqueue`). *Alternativa descartada:* escritura server-side directa en la jsonb del paciente — reintroduciría la carrera last-write-wins sobre un agregado jsonb propiedad del cliente (la misma clase de bug que ya se corrigió en PSI-21, "flowRun se perdía"). PSI-26 sería la primera escritura server→`patients` jsonb; se evita a propósito.
- **La alerta urgente del ítem 9 SÍ se dispara server-side e inmediata** (no depende de que el cliente pulldee). El servidor ejecuta `evaluateRedFlags` (util puro) y crea la `SystemNotification` urgente al recibir la respuesta. *Alternativa descartada:* que el cliente evalúe el ítem 9 al materializar — retrasaría un aviso de riesgo suicida hasta la próxima sincronización del profesional.
- **Columna `meta jsonb` nullable additive** en `portal_tokens` (`add column if not exists`). *Alternativa descartada:* codificar `instrument`/`evaluationId` dentro del string `purpose` — ilegible y frágil para un id aleatorio. La additive es no-rompiente y coherente con "jsonb/text extensible" (ADR-15/16, nota PSI-25 línea 100).
- **Se pre-crea una `PastEvaluation` `status:"pendiente"`** (id conocido, client-owned) al enviar la escala. El token guarda ese `evaluationId` en `meta`. La materialización = rellenar ESA evaluación (idempotente: si ya está `pasado`, se salta). *Alternativa descartada:* crear una evaluación nueva al recibir la respuesta — no dejaría un placeholder visible en la ficha ni resolvería limpio con "vencidas/re-test" de PSI-19.
- **El cálculo determinista corre en el servidor vía el util compartido** (`scoreAssessment`→`scoreToSeverity`), no en el cliente del portal ni en el LLM. El cliente del profesional al materializar **copia** el resultado ya calculado (recálculo sería redundante; el número es determinista). Invariante cumplido: sin LLM, `src/utils/`.
- **El portal NO muestra la puntuación ni la severidad al paciente** — solo un "gracias, tu profesional ha recibido tus respuestas". Decisión de seguridad clínica: evita auto-diagnóstico no supervisado, crítico con el ítem 9 (ideación).
- **Endpoints de assessment separados de los de appointment** (los de PSI-25 quedan intactos). Un resolver ligero `GET /api/portal/token/:token → {state, purpose}` deja que la página elija el modo. *Alternativa descartada:* ramificar dentro del endpoint de appointment — tocaría código testeado de PSI-25 sin necesidad.
- **Token de assessment de un solo uso, caducidad 14 días** (`ASSESSMENT_TTL_MS`), claim atómico idéntico al de appointment. Más largo que el de cita (2h) porque el paciente puede tardar días en responder una escala; sigue siendo "caducidad corta" y un solo uso (criterio de aceptación).

### Troceo (esfuerzo L → 5 sub-entregas verificables)

| Sub | Alcance | Verificable |
|---|---|---|
| **26a** | Catálogo autoadministrable: tipos `InstrumentItem`/`InstrumentScale` + campos `scale`/`items` en `Instrument`; ítems PHQ-9/GAD-7 (datos); util puro `src/utils/assessments.ts` (`getSelfAdministrableInstrument`, `validateAssessmentAnswers`, `scoreAssessment`) + tests. **Sin Supabase.** | `npx vitest run assessments` |
| **26b** | Modelo/sync: `meta jsonb` en `schema.sql`; mapper `meta`+`purpose` roundtrip; `PortalToken.meta` en `types.ts`; `SystemNotification.type` += `"portal_assessment"` `"clinical_risk"`; materialización en `sync.ts` (`materializeAssessmentResults`) + helper `localDB`. | `npm run lint` + test mapper roundtrip + test unit materialización |
| **26c** | Endpoints server: autenticado `POST /api/portal/assessment` (crea token, `requireAuth`, ownership); resolver `GET /api/portal/token/:token`; públicos `GET/POST /api/portal/assessment/:token` (claim atómico, `scoreAssessment`, `evaluateRedFlags`, notificaciones, audit). | `npx vitest run` (parte pura) + `curl` GET/POST |
| **26d** | Página portal: refactor `PortalApp.tsx` a resolver+router; extraer `AppointmentView.tsx` (mover UI actual sin cambios); nuevo `AssessmentView.tsx` (cuestionario móvil, sin mostrar score). | `npm run build` + navegador |
| **26e** | UI profesional: botón "Enviar escala" en la ficha (evaluaciones) → crea `PastEvaluation` pendiente + llama al endpoint + modal con link copiable. Test e2e integración. | `npx vitest run` + navegador |

### 26a — Catálogo autoadministrable + corrección pura

**`src/utils/instruments.ts`** — ampliar el tipo (additive, campos opcionales; el resto del catálogo sigue igual):
```ts
export interface InstrumentOption { value: number; label: string; }
export interface InstrumentScale { preamble: string; options: InstrumentOption[]; } // Likert compartida por todos los ítems
export interface InstrumentItem { id: string; text: string; redFlagStepId?: string; } // p. ej. phq9_9 → "phq9_item9"

export interface Instrument {
  acronym: string; name: string; maxScore: number; source: string; cutoffs: CutoffBand[];
  selfAdministrable?: boolean;   // true solo si tiene items+scale para el portal
  scale?: InstrumentScale;
  items?: InstrumentItem[];      // ordenados; rawScore = suma de respuestas
}
```
Añadir a `INSTRUMENTS["PHQ-9"]` y `["GAD-7"]`: `selfAdministrable: true`, `scale` y `items`. **Escala Likert (ambos):**
```
preamble: "Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?"
options: [ {0,"Nunca"}, {1,"Varios días"}, {2,"Más de la mitad de los días"}, {3,"Casi todos los días"} ]
```
**Ítems PHQ-9** (ids `phq9_1`…`phq9_9`, adaptación española validada Diez-Quevedo et al. 2001; el `phq9_9` lleva `redFlagStepId:"phq9_item9"`):
1. Poco interés o placer en hacer las cosas. 2. Se ha sentido decaído/a, deprimido/a o sin esperanza. 3. Dificultad para dormir, mantenerse dormido/a o ha dormido demasiado. 4. Cansancio o poca energía. 5. Poco apetito o comer en exceso. 6. Sentirse mal consigo mismo/a, un fracaso, o haber decepcionado a su familia. 7. Dificultad para concentrarse (leer, ver televisión). 8. Moverse o hablar tan despacio que otros lo notarían, o lo contrario, inquieto/a y agitado/a. **9. Pensamientos de que estaría mejor muerto/a o de hacerse daño de alguna manera.**

**Ítems GAD-7** (ids `gad7_1`…`gad7_7`, Spitzer et al. 2006, adaptación española):
1. Nervioso/a, ansioso/a o con los nervios de punta. 2. No poder parar o controlar la preocupación. 3. Preocuparse demasiado por diferentes cosas. 4. Dificultad para relajarse. 5. Tan inquieto/a que cuesta quedarse quieto/a. 6. Molestarse o irritarse fácilmente. 7. Miedo a que algo terrible pudiera pasar.

> Nota para el implementador: usar exactamente estos textos (son datos citados, no decisión de diseño). Ninguno lleva `redFlagStepId` salvo `phq9_9`.

**`src/utils/assessments.ts`** (nuevo, puro, isomórfico, importable por `server.ts` y por `sync.ts`):
```ts
import { INSTRUMENTS, scoreToSeverity, type Instrument } from "./instruments";
import type { EvaluationResult } from "../types";

/** Devuelve el instrumento solo si es autoadministrable (tiene items+scale); si no, undefined. */
export function getSelfAdministrableInstrument(acronym: string): Instrument | undefined;

/** Valida que `answers` sea un array de nº con longitud = nº de ítems y cada valor en el rango de la escala.
 *  Entrada NO confiable (portal público). */
export function validateAssessmentAnswers(
  acronym: string, answers: unknown,
): { ok: true; values: number[] } | { ok: false; error: string };

/** Corrección determinista. rawScore = suma; severity via scoreToSeverity.
 *  redFlagAnswers mapea cada item.redFlagStepId → su respuesta (p. ej. {phq9_item9: 2}). */
export function scoreAssessment(acronym: string, values: number[]): {
  result: EvaluationResult;                    // { instrument, rawScore, maxScore, severity }
  redFlagAnswers: Record<string, number>;      // {} si el instrumento no define redFlagStepId
};
```
*Verificación 26a:* `src/utils/assessments.test.ts` — PHQ-9 con `[0,0,0,0,0,0,0,0,0]`→raw 0/"Mínima", `redFlagAnswers={phq9_item9:0}`; PHQ-9 con item9=2 → `redFlagAnswers.phq9_item9===2`; longitud incorrecta / valor 4 / no-array → `validateAssessmentAnswers` `ok:false`; GAD-7 corte 15→"Grave".

### 26b — Modelo de token + sync de materialización

**`supabase/schema.sql`** (tras la definición de `portal_tokens`, idempotente):
```sql
alter table portal_tokens add column if not exists meta jsonb;
```
No cambia RLS (misma policy `owner_all`). `used_at`/claim atómico ya existen.

**`src/types.ts`** — `PortalToken` (`:317`): añadir `meta?: PortalTokenMeta;` y
```ts
export interface PortalTokenMeta {
  instrument?: string;          // acrónimo (assessment)
  evaluationId?: string;        // PastEvaluation pendiente a rellenar
  result?: EvaluationResult;    // relleno al enviar (materialización cliente)
  redFlagAnswers?: Record<string, number>;
  submittedAt?: string;
}
```
`SystemNotification.type` (`:307`): añadir `| "portal_assessment" | "clinical_risk"`.

**`src/lib/mappers.ts`** — `portalTokenToRow`/`rowToPortalToken`: añadir `meta: t.meta ?? null` y `meta: r.meta ?? undefined`. (`purpose` ya viaja.)

**`src/utils/localDB.ts`** — ya existe `getPortalTokens`/`savePortalToken`. Añadir un marcador idempotente de materializados: `getMaterializedAssessmentIds(): string[]` + `markAssessmentMaterialized(tokenId: string)` (patrón `STORAGE_KEYS`, sin `enqueue`).

**`src/lib/sync.ts`** — nueva función llamada al final de `pullAll()` (tras `pullTable("portal_tokens", …)`, antes de `reconcileDeletions()`):
```ts
function materializeAssessmentResults(): void
```
Lógica (100% cliente, idempotente):
- Para cada token en `localDB.getPortalTokens()` con `purpose === "assessment"` && `usedAt` && `meta?.result` && `meta.evaluationId` && no en `getMaterializedAssessmentIds()`:
  - Busca el paciente por `patientId`; localiza la `PastEvaluation` con `id === meta.evaluationId`.
  - Si existe y `status !== "pasado"`: `results = [meta.result]`, `status = "pasado"`; `savePatient` + `enqueue` (patrón de mutación existente).
  - `markAssessmentMaterialized(token.id)` siempre (evita reprocesar).
- Envolver en `localDB.applyRemote`/patrón usado por el resto del pull para no re-encolar en bucle.

*Verificación 26b:* mapper roundtrip con `meta` en `mappers.test.ts`; test unit de `materializeAssessmentResults` (token usado con `meta.result` → paciente pasa a `pasado` con `results`; segunda llamada → no-op; token de otro `purpose` → ignorado).

### 26c — Endpoints (server.ts)

Constante e imports:
```ts
import { getSelfAdministrableInstrument, validateAssessmentAnswers, scoreAssessment } from "./src/utils/assessments";
import { evaluateRedFlags } from "./src/utils/redFlags";
const ASSESSMENT_TTL_MS = 14 * 24 * 3600_000;
```

**(a) Autenticado — el profesional genera la escala.** `POST /api/portal/assessment` con `requireAuth`:
- Body `{ patientId: string; evaluationId: string; instrument: string }`.
- `if (!supabaseAdmin) return 503 {code:"NO_SUPABASE"}`.
- `if (!getSelfAdministrableInstrument(instrument)) return 400 {code:"BAD_INSTRUMENT"}`.
- **Ownership**: `select id from patients where id=patientId and owner_id=req.userId` → si no existe, `404 {code:"PATIENT_NOT_FOUND"}` (defensa en profundidad).
- Inserta token vía `supabaseAdmin`: `{ id: crypto.randomUUID(), owner_id: req.userId, token: generatePortalTokenSecret(), patient_id, purpose:"assessment", expires_at: new Date(Date.now()+ASSESSMENT_TTL_MS).toISOString(), meta:{ instrument, evaluationId } }`.
- Responde `200 { link: buildPortalLink(token), expiresAt }`. **Nunca** devuelve datos de otros pacientes.

**(b) Resolver público** `GET /api/portal/token/:token` (con `portalRateLimit`): lee `select used_at, expires_at, purpose` por token; `const state = classifyToken(row, Date.now())`; responde `200 { state, purpose: state==="valid" ? row.purpose : undefined }`. No expone nada más.

**(c) Público — cuestionario** `GET /api/portal/assessment/:token` (`portalRateLimit`):
- `if (!supabaseAdmin) return 503`. Lee `id, owner_id, patient_id, purpose, expires_at, used_at, meta`.
- `classifyToken` → si `!== "valid"` o `purpose !== "assessment"` → `200 { state }` (amable, sin filtrar).
- `const inst = getSelfAdministrableInstrument(row.meta.instrument)`; si falta → `200 {state:"not_found"}`.
- Lee `patients.name` por `patient_id`, extrae **solo el nombre de pila** (misma técnica que `toPortalView`).
- Responde `200 { state:"valid", purpose:"assessment", firstName, instrument: { acronym: inst.acronym, name: inst.name, scale: inst.scale, items: inst.items.map(i=>({id:i.id, text:i.text})) } }`. **Nunca** `patient_id`, dni, notas, diagnósticos, cortes ni otras evaluaciones.

**(d) Público — envío** `POST /api/portal/assessment/:token` (`portalRateLimit`):
- `if (!supabaseAdmin) return 503`. Body `{ answers: number[] }`. Cualquier `patientId`/`instrument` del body **se ignora**: todo se deriva del token.
- **Claim atómico** (idéntico a appointment): `update portal_tokens set used_at=now() where token=? and used_at is null and expires_at>now() returning id, owner_id, patient_id, meta`. Sin fila → re-clasificar y `200 { state: used|expired }`.
- `const v = validateAssessmentAnswers(meta.instrument, answers)`; si `!v.ok` → **liberar el claim no es necesario** (token de un solo uso; respuesta inválida = enlace consumido) pero devolver `400 {code:"BAD_ANSWERS"}`. → *ver Riesgos: preferimos validar ANTES de marcar `used_at`* (ver nota abajo).
- `const { result, redFlagAnswers } = scoreAssessment(meta.instrument, v.values)`.
- `const flags = evaluateRedFlags({ answers: redFlagAnswers, results: [result] })`.
- Persistir resultado en el token: `update portal_tokens set meta = {...meta, result, redFlagAnswers, submittedAt: now} where id=?` (para la materialización del cliente).
- **Notificaciones (owner_id explícito):**
  - Completado (`type:"portal_assessment"`, upsert id `notif-assess-<tokenId>`): "«Nombre» ha completado el cuestionario «PHQ-9»." **Sin puntuación en el mensaje** (evitar dato clínico en un mensaje que podría verse en previews; el score va estructurado en la ficha).
  - Si `flags.length` (ítem 9): **notificación urgente** `type:"clinical_risk"`, upsert id `notif-risk-<tokenId>`, mensaje: "🚨 URGENTE: «Nombre» ha marcado indicadores de riesgo en «PHQ-9». Revisa la ficha y contacta con el paciente." **Sin reproducir la respuesta literal** del ítem 9.
  - `audit_logs`: `action:"portal_escala_completada"`, `details:"Escala autoadministrada recibida vía portal (token de un solo uso)."` — sin categoría especial en claro.
- `200 { state:"ok" }`. **El body de respuesta NO incluye score ni severidad** (el portal no lo muestra al paciente).

> **Nota de orden crítico (ver Riesgos):** validar `answers` **antes** del claim atómico para no "quemar" el token por un envío malformado; pero la escritura de `used_at` + `meta.result` debe seguir siendo atómica frente a doble envío. Diseño recomendado: (1) `validateAssessmentAnswers` primero; (2) claim atómico `used_at`; (3) `update meta`. Un doble POST legítimo simultáneo lo corta el claim (segundo → `used`).

*Verificación 26c:* parte pura ya cubierta en 26a; test de integración con `supabaseAdmin` mockeado (26e). Manual: `curl` create (autenticado) → GET assessment (devuelve items, nunca dni) → POST con `answers` de item9=2 → genera notificación `clinical_risk`; segundo POST → `used`; token caducado → `expired`.

### 26d — Página del portal

**`src/portal/PortalApp.tsx`** → convertir en router por `purpose`:
1. `GET /api/portal/token/:token` → `{state, purpose}`.
2. Si `state !== "valid"` → mensaje único amable (reutiliza el bloque actual).
3. Si `purpose === "appointment_confirm"` → `<AppointmentView token={token}/>`.
4. Si `purpose === "assessment"` → `<AssessmentView token={token}/>`.
5. Aviso de privacidad RGPD **común** (adaptado: "este enlace solo muestra tu nombre de pila y las preguntas del cuestionario; no accede a tus notas ni diagnósticos").

**`src/portal/AppointmentView.tsx`** (nuevo): mover **sin cambios funcionales** la UI actual de `PortalApp.tsx` (GET/POST `/api/portal/appointment/:token`). Esto preserva PSI-25 intacto.

**`src/portal/AssessmentView.tsx`** (nuevo, `fetch` plano, sin auth, sin Supabase):
- `GET /api/portal/assessment/:token` → `{firstName, instrument:{name, scale:{preamble,options}, items[]}}`.
- Render móvil: `preamble` + una fila por ítem con `options` como radios (grupos `name={item.id}`). Estado `answers: Record<itemId, number>`.
- Botón **Enviar** deshabilitado hasta que **todos** los ítems tengan respuesta (validación de completitud en cliente; la fuente de verdad la revalida el server).
- `POST { answers: items.map(i=>answers[i.id]) }` (array ordenado por `items`).
- Éxito → pantalla neutra: "Gracias, «Nombre». Tu profesional ha recibido tus respuestas." **No muestra puntuación ni severidad.**
- Estados `used`/`expired`/error → mensaje único amable.

`portal.html` y el multi-entry de Vite ya existen (PSI-25) — sin cambios. `<meta name="referrer" content="no-referrer">` ya protege el token.

*Verificación 26d:* `npm run build` (bundle del portal no importa `supabaseClient`/`App.tsx`); navegador: `/p/<token assessment válido>` renderiza los 9 ítems, enviar sin completar bloqueado, enviar completo → gracias; `/p/<token appointment>` sigue mostrando la cita (no-regresión PSI-25).

### 26e — UI del profesional + e2e

**Ficha (evaluaciones).** En `PatientEvaluationsTable` añadir prop `onSendScale?: (instrument: string) => void` y un botón/menú "Enviar escala (PHQ-9 / GAD-7)" junto a "Nueva Evaluación". El **handler vive en el padre** (`PatientDetailsPage` o el contenedor de la pestaña de evaluaciones):
```ts
async function handleSendScale(patient: Patient, instrument: string) {
  // 1. crear PastEvaluation pendiente (client-owned, mismo path que crear evaluación):
  const evalId = crypto.randomUUID();
  const pend: PastEvaluation = { id: evalId, patientId: patient.id, date: toISODateLocal(),
    tests: instrument, status: "pendiente" };
  // append a patient.pastEvaluations + savePatient + enqueue (patrón existente de la ficha)
  // 2. pedir el token al backend:
  const resp = await apiFetch("/api/portal/assessment", { method:"POST",
    body: JSON.stringify({ patientId: patient.id, evaluationId: evalId, instrument }) });
  const { link } = await resp.json();
  // 3. mostrar `link` en un modal copiable (v1: copiar/compartir manual)
}
```
- El **envío del link por email/WhatsApp queda fuera de v1** (ver Fuera de alcance): se muestra un modal con el enlace copiable. El profesional lo pega en su canal.
- Cuando el paciente responde y el cliente sincroniza, `materializeAssessmentResults` (26b) rellena esa `PastEvaluation` → aparece con `results`/severidad, alimentando PSI-18/PSI-20/PSI-21 automáticamente.

*Test e2e (`src/utils/portal.integration.test.ts` o nuevo `assessment.integration.test.ts`)* con `supabaseAdmin` en memoria: create token → GET assessment devuelve items sin dni → POST answers (item9=2) marca `used_at`, escribe `meta.result`+`redFlagAnswers`, crea notificación `clinical_risk`; segundo POST → `used`; POST con `patientId` ajeno en el body → ignorado; `materializeAssessmentResults` sobre el token resultante → la `PastEvaluation` pasa a `pasado` con `results`.

---

### Cumplimiento de los criterios de aceptación

- *Ciclo completo (enviar → responder sin login → resultado estructurado con severidad)* → 26e (crea pendiente + token) → 26d (`AssessmentView`) → 26c (`scoreAssessment`) → 26b (`materializeAssessmentResults` rellena `PastEvaluation.results`). Test e2e + verificación manual.
- *Ítem 9 positivo → notificación urgente* → 26c: `evaluateRedFlags({answers:{phq9_item9}})` server-side inmediato → `SystemNotification type:"clinical_risk"`. Test con `answers[8]≥1`.
- *Mismas garantías de token que PSI-25 (un solo uso / caducidad / error amable / rate-limit)* → **reutiliza** `classifyToken` + claim atómico + `portalRateLimit`; caducidad 14 días. Tests: segundo POST→`used`, caducado→`expired`.
- *Nunca expone datos fuera de lo necesario* → GET assessment devuelve `firstName` + preguntas del instrumento; jamás `patient_id`/dni/notas/diagnósticos/cortes; la escala se deriva del token, el body ignora ids del cliente. Test de aislamiento.
- *`lint`/`test`/`build` verdes* → lógica pura testeada sin Supabase; multi-entry ya compila `portal.html`.

### Riesgos clave / verificar con cuidado

1. **Cómo distingue el portal `appointment_confirm` de `assessment`**: vía el resolver `GET /api/portal/token/:token` que devuelve `purpose`. Verificar que un token de assessment abierto en la ruta de appointment (o viceversa) devuelve estado amable, no datos cruzados: cada endpoint específico **valida `purpose` server-side** y responde `not_found`/estado si no coincide.
2. **El ítem 9 no debe perderse ni pasar por el LLM**: viaja como `answers[8]` (array crudo, portal→server), se mapea a `redFlagAnswers.phq9_item9` vía `item.redFlagStepId` y se evalúa con `evaluateRedFlags` (determinista). Verificar en test que un total idéntico con distinto reparto de ítems produce la bandera solo cuando el ítem 9 es >0 (nunca derivado del total).
3. **Orden validar-antes-de-claim**: `validateAssessmentAnswers` **antes** del `update used_at` para no quemar el token con un envío malformado; el claim atómico sigue protegiendo el doble envío. Revisar con cuidado esta secuencia en 26c.
4. **Materialización idempotente**: `materializeAssessmentResults` debe saltar si la evaluación ya está `pasado` y marcar el token en `localDB` para no re-encolar en cada pull (riesgo de bucle de outbox). Verificar que dos pulls seguidos no generan dos mutaciones.
5. **Migración `meta jsonb`**: es additive/idempotente; el `mapper` debe tolerar tokens antiguos sin `meta` (`?? undefined`). Verificar que PSI-25 (tokens de cita sin `meta`) siguen funcionando.
6. **No mostrar score al paciente**: confirmar que ni el body de `POST` ni `AssessmentView` exponen `rawScore`/`severity` (seguridad clínica, ítem 9).
7. **Datos de categoría especial en `portal_tokens.meta`**: `result`/`redFlagAnswers` son datos de salud; quedan bajo RLS `owner_all` y cifrado en reposo de Supabase. **Nunca loguear `meta` ni las respuestas** (invariante: notas/datos clínicos jamás en logs) — `console.error` del portal solo debe emitir `err.message`, nunca el body.
8. **Requiere Supabase** (igual que PSI-25): sin service key, los endpoints responden 503. No es bug en modo local.

### Fuera de alcance (v1)

- **Envío automático del link** por email/WhatsApp (reutilizaría PSI-2): v1 muestra link copiable. Enganche natural, no implementado aquí.
- **Tareas entre sesiones en el portal** (PSI-23 PENDIENTE): no se implementa; el modelo de token (`purpose` extensible + `meta`) queda preparado para un futuro `purpose:"task"`. No bloquea este ticket.
- **Más instrumentos autoadministrables** que PHQ-9/GAD-7 (BDI-II/BAI/etc.): el catálogo queda extensible (`selfAdministrable`+`items`); solo se cargan PHQ-9 y GAD-7 en v1.
- **Recordatorio/re-envío** de escalas no respondidas, subescalas (STAI/MBI), percentiles, y mostrar el resultado al paciente. **Reimplementar el motor de tokens o el de corrección** (ambos existen — se reutilizan).

### Archivos a tocar (en orden)

- `src/utils/instruments.ts`, `src/utils/assessments.ts` (+ `assessments.test.ts`) — 26a
- `supabase/schema.sql`, `src/types.ts`, `src/lib/mappers.ts`, `src/utils/localDB.ts`, `src/lib/sync.ts` — 26b
- `server.ts` — 26c
- `src/portal/PortalApp.tsx`, `src/portal/AppointmentView.tsx` (extraído), `src/portal/AssessmentView.tsx` — 26d
- `src/components/patient-details/PatientEvaluationsTable.tsx`, su contenedor padre (`PatientDetailsPage`), `src/lib/api.ts` (solo uso), test de integración — 26e

Rutas absolutas de referencia (código gemelo): `C:\Users\Usuario\Desktop\gestión-de-psicología-clínica (1)\server.ts` (portal PSI-25 :266-457, `requireAuth` :38, `createPortalToken` :289, claim atómico :382), `...\src\utils\portal.ts`, `...\src\utils\redFlags.ts` (:49), `...\src\utils\instruments.ts` (:159 `scoreToSeverity`), `...\src\lib\sync.ts` (:149 `pullAll`), `...\src\lib\mappers.ts` (:32/:59), `...\src\portal\PortalApp.tsx`, `...\supabase\schema.sql` (:117 `portal_tokens`, :119 `past_evaluations`).
