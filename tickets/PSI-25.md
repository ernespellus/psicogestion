---
id: PSI-25
titulo: Portal mínimo del paciente (citas por token)
modelo: opus
fase: 4
prioridad: alta
depende_de: []
estado: hecho
completado: 2026-07-14
---

# Contexto

Bloque "Portal del paciente" (PSI-25→26). Formaliza el ítem del roadmap de `CLAUDE.md`.
Especificación completa: `TICKETS.md` §PSI-25. Base para PSI-26 (escalas
tokenizadas), PSI-34 (EMA), PSI-37 (consentimientos firmados) y PSI-39
(psicoeducación) — el diseño de tokens debe ser reutilizable por esos tickets
futuros (campo `purpose` extensible), pero SOLO implementar el alcance v1 de
este ticket (confirmar/cancelar cita).

## Tareas

- [ ] Ruta pública `/p/:token` servida por Express, **fuera** del shell autenticado
      de React (sin sesión Supabase, sin clave maestra).
- [ ] Tabla/entidad `portal_tokens` (id, patientId, purpose, expiresAt, usedAt),
      sincronizada como el resto de entidades (patrón `localDB` + outbox + RLS).
      `purpose` v1 = `"appointment_confirm"` (dejar el tipo abierto a valores
      futuros como `"assessment"` de PSI-26, sin implementarlos aquí).
- [ ] v1: confirmar / cancelar / pedir cambio de una cita concreta desde el link
      del recordatorio (el link se añade al mensaje de email/WhatsApp de PSI-2,
      `src/lib/notifications.ts` / `server.ts` scheduler de recordatorios).
- [ ] Cambio de estado del paciente → outbox → refleja en la agenda del
      profesional + genera notificación de sistema.
- [ ] Sin login de paciente: el token ES la autorización. Rate-limit en el
      endpoint Express. El portal solo expone lo mínimo de ESA cita (fecha/hora,
      nunca notas, diagnósticos, ni datos de otros pacientes/citas).
- [ ] Página con aviso de privacidad del portal (RGPD). Acción del paciente
      queda auditada (`audit_logs`, patrón existente).
- [ ] Token de un solo uso o caducidad corta; usarlo dos veces o caducado →
      error amable, sin exponer detalles internos.

## Criterios de aceptación (verificables)

- [ ] Un recordatorio real (o de prueba) incluye el link `/p/:token`.
- [ ] El paciente confirma/cancela sin login; la agenda del profesional refleja
      el cambio (test de integración local + verificación manual en navegador).
- [ ] Un token usado o caducado muestra error amable (test).
- [ ] El portal nunca devuelve datos fuera del alcance de la cita/paciente
      autorizado por ESE token (test: pedir otro patientId/appointmentId con el
      mismo token falla).
- [ ] Rate-limit activo en el endpoint (test o verificación de configuración).
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Esfuerzo L: trocear en sub-entregas verificables (patrón de PSI-21/PSI-40:
  a = modelo de datos + tabla `portal_tokens`, b = generación/validación de
  tokens + endpoint Express, c = página `/p/:token` (confirmar/cancelar), d =
  wiring con recordatorios de PSI-2 + auditoría + rate-limit).
- Nunca borrar datos (invariante del proyecto): cancelar una cita vía portal
  usa el mismo flujo que cancelar desde la agenda (`status: "canceled"`), no
  un borrado.
- El portal es superficie pública sin autenticación de sesión — tratar cada
  entrada como no confiable; validar `token`, `expiresAt`, `usedAt` en servidor,
  nunca solo en cliente.
- Coordinar con RLS de Supabase: el token no es una sesión Supabase, así que el
  endpoint Express probablemente necesita usar la `service_key` (backend) para
  leer/escribir con los permisos mínimos imprescindibles — verificar el patrón
  ya usado por los endpoints de IA (`requireAuth`) y por el scheduler de
  recordatorios (`runReminderSweep`) en `server.ts`, que ya opera fuera del
  contexto de sesión de usuario.

## Diseño aprobado

(Arquitecto. Hallazgos verificados leyendo el código real, no asumidos — ver §"Hallazgos de verificación".)

### Hallazgos de verificación (leídos, no inventados)

1. **No hay React Router.** `src/main.tsx` monta `<App/>` desde un único `index.html`. En prod el catch-all `app.get("*")` (`server.ts:462`) sirve `dist/index.html`; en dev se usa el middleware SPA de Vite (`server.ts:454-458`). Para servir `/p/:token` **fuera del shell** hace falta un entry de Vite separado + rutas Express propias antes del middleware SPA.
2. **`requireAuth`** (`server.ts:34-45`) hace `next()` si no hay `supabaseAdmin`, y si lo hay valida `supabaseAdmin.auth.getUser(token)`. Los endpoints del portal **NO** deben usar `requireAuth`: el token del portal no es una sesión Supabase.
3. **`supabaseAdmin`** (service key, `server.ts:26-29`) **bypassa RLS**. Es el mecanismo obligatorio del portal: leer/escribir la cita autorizada por el token sin sesión de usuario. Solo existe si `SUPABASE_URL` + `SUPABASE_SERVICE_KEY` están configuradas → **el portal es una funcionalidad que requiere Supabase** (igual que el scheduler de recordatorios `runReminderSweep`, que ya opera server-side sin sesión). En modo 100% local no hay datos en el servidor y no aplica.
4. **El mensaje del recordatorio se construye en el servidor, en DOS sitios**, no en `notifications.ts`:
   - `runReminderSweep` (scheduler automático, `server.ts:381`) — vía principal.
   - `/api/notify/appointment-reminder` (endpoint del botón manual "Enviar recordatorio", `server.ts:322`).
   - `src/lib/notifications.ts:73-77` solo redacta el mensaje del `SystemNotification` **de log local**, no el texto enviado. Por tanto **el link `/p/:token` se inyecta en `server.ts` (líneas 322 y 381)** y el token se genera server-side ahí mismo.
5. **El endpoint manual está autenticado** (`requireAuth`) y no recibe hoy `appointmentId`/`patientId` (`server.ts:311`). `req.userId` = owner (lo fija `requireAuth`). Para generar token hay que ampliar el payload con `appointmentId`+`patientId` (los tiene `notifications.ts`).
6. **`audit_logs` y `notifications` tienen `owner_id default auth.uid()`** (`schema.sql:352,321`). Con service key `auth.uid()` es `null` → viola `not null`. Hay que **pasar `owner_id` explícito** (desde `portal_tokens.owner_id`). `runReminderSweep` ya lo hace así (`server.ts:421,423`) — patrón a replicar.
7. **Patrón de sync/entidad** (para `portal_tokens`): tabla con `owner_id`+RLS `owner_all` (`schema.sql:380-397`), mapper `xToRow`/`rowToX` (`mappers.ts`), `SyncTable` (`mappers.ts:14`), `pullTable` en `pullAll` (`sync.ts:149-160`), y almacenamiento en `localDB`. Los IDs son `text` generados en cliente (offline-first). **En v1 el token lo genera el servidor** (porque el link vive en el mensaje que redacta el servidor) → `portal_tokens` fluye servidor→Supabase→(pull)→cliente; el cliente no lo crea (no se añade a `buildRow`/`enqueue`).
8. **No existe dependencia de rate-limit** ni `src/server/`. PSI-2 evitó dependencias nuevas a propósito → se implementa un limitador in-memory propio (proceso único, `CLAUDE.md`).
9. **`APP_URL`** está en `.env` (plantilla en `CLAUDE.md`) pero no se usa aún en `server.ts`. Se usará para construir el link absoluto.

### Decisiones de diseño (y alternativas descartadas)

- **Token generado server-side al enviar el recordatorio** (no en cliente vía outbox). Alternativa descartada: generación cliente + push por outbox — el scheduler server-side no tendría token y crearía enlaces muertos offline.
- **Secreto opaco separado del id de fila**: columna `token` (32 bytes `base64url`, `crypto.randomBytes`) distinta del `id` uuid. Descartado usar el `id` como secreto (acopla URL a la PK y facilita enumeración).
- **Un solo uso atómico** vía `UPDATE ... WHERE token=? AND used_at IS NULL AND expires_at > now() RETURNING *`. Descartado validar-luego-marcar en dos pasos (condición de carrera → doble uso).
- **Página en entry Vite separado** (`portal.html`). Descartada la ramificación dentro de `main.tsx` por `location.pathname`: arriesga arrastrar el shell autenticado/`EncryptedDataGate`/cliente Supabase al bundle del portal; el ticket exige "fuera del shell".
- **`confirm` no cambia `status`**: se registra como `SystemNotification` + `audit_log`. `cancel` → `status:"canceled"` (mismo flujo que la agenda, **nunca borrado** — invariante). `reschedule` → mantiene `scheduled` + notificación "pide cambio". Descartado añadir columna `patient_confirmed` (fuera de alcance v1; la notificación ya hace visible la confirmación en la app del profesional).
- **`purpose` como `text` (sin enum de BD)** con default `'appointment_confirm'`, validado en app. Deja abierto `'assessment'` (PSI-26), `'ema'` (PSI-34), `'consent'` (PSI-37) **sin migración** — coherente con el hallazgo de PSI-48 (jsonb/text extensible).
- **Lógica determinista pura en `src/utils/`** (isomórfica, testeable con vitest sin Supabase), siguiendo el patrón de `triage.ts` importado por `server.ts`. La generación con `node:crypto` queda en el servidor.

### Troceo (esfuerzo L → 4 sub-entregas verificables)

| Sub | Alcance | Verificable |
|---|---|---|
| **25a** | Modelo de datos: `portal_tokens` en `schema.sql` (+RLS), `PortalToken` en `types.ts` (+ `SystemNotification.type` `"portal_action"`), mappers, `SyncTable`, pull en `sync.ts`, almacenamiento en `localDB`. | `npm run lint` + test roundtrip de mapper |
| **25b** | Lógica pura (`src/utils/portal.ts` + `src/utils/rateLimit.ts` + tests) + endpoints públicos `GET/POST /api/portal/appointment/:token` en `server.ts` (validación, un-solo-uso atómico, cambio de estado de cita, `audit_log` + `notification`, rate-limit). | `npx vitest run portal rateLimit` + curl manual |
| **25c** | Página pública: `portal.html` + `src/portal/main.tsx` + `src/portal/PortalApp.tsx` (confirmar/cancelar/pedir cambio + aviso de privacidad RGPD) + servido por Express (dev+prod) + multi-entry en `vite.config.ts`. | `npm run build` + navegador |
| **25d** | Wiring recordatorios: helper `createPortalToken`+`buildPortalLink`, inyección del link en `runReminderSweep` y `/api/notify/appointment-reminder`, ampliación del payload en `notifications.ts`. Test de integración e2e. | `npx vitest run` + recordatorio de prueba con link |

### 25a — Modelo de datos

**`supabase/schema.sql`** (tras `notifications`, antes de RLS). Idempotente:

```sql
create table if not exists portal_tokens (
  id             text primary key default gen_random_uuid()::text,
  owner_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token          text not null unique,               -- secreto opaco (32B base64url)
  patient_id     text not null references patients(id) on delete cascade,
  appointment_id text references appointments(id) on delete cascade,
  purpose        text not null default 'appointment_confirm', -- abierto: assessment, ema, consent…
  expires_at     timestamptz not null,
  used_at        timestamptz,                         -- null = sin usar
  action         text,                                -- confirm|cancel|reschedule (null hasta usar)
  created_at     timestamptz not null default now()
);
create index if not exists idx_portal_tokens_owner on portal_tokens(owner_id);
create index if not exists idx_portal_tokens_token on portal_tokens(token);
```
Añadir `'portal_tokens'` al array de tablas del bloque RLS (`schema.sql:367-369`) y crear `policy owner_all on portal_tokens for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())`.

**`src/types.ts`**:
```ts
export interface PortalToken {
  id: string;
  token: string;
  patientId: string;
  appointmentId?: string;
  purpose: "appointment_confirm" | string; // abierto a valores futuros (PSI-26/34/37)
  expiresAt: string;   // ISO
  usedAt?: string;     // ISO; ausente = sin usar
  action?: "confirm" | "cancel" | "reschedule";
  createdAt: string;
}
```
Extender `SystemNotification.type` (`types.ts:307`) añadiendo `| "portal_action"`.

**`src/lib/mappers.ts`**: añadir `"portal_tokens"` a `SyncTable` (`:14-16`) y:
```ts
export const portalTokenToRow = (t: PortalToken) => ({
  id: t.id, token: t.token, patient_id: t.patientId,
  appointment_id: t.appointmentId || null, purpose: t.purpose,
  expires_at: t.expiresAt, used_at: t.usedAt || null, action: t.action || null,
});
export const rowToPortalToken = (r: any): PortalToken => ({
  id: r.id, token: r.token, patientId: r.patient_id,
  appointmentId: r.appointment_id ?? undefined, purpose: r.purpose,
  expiresAt: r.expires_at, usedAt: r.used_at ?? undefined,
  action: r.action ?? undefined, createdAt: r.created_at ?? new Date().toISOString(),
});
```

**`src/lib/sync.ts`**: en `pullAll()` añadir `await pullTable("portal_tokens", rowToPortalToken, t => localDB.savePortalToken(t));`. **No** se añade a `buildRow` ni a `RECONCILABLE` (el cliente no genera ni borra tokens en v1; solo lectura para mostrar estado en agenda).

**`src/utils/localDB.ts`**: nueva `STORAGE_KEYS.PORTAL_TOKENS = "psico_portal_tokens"`, y `getPortalTokens(): PortalToken[]` + `savePortalToken(t: PortalToken): void` (patrón `saveNotification`, **sin** `enqueue` — es read-only desde sync).

*Verificación 25a:* `npm run lint` verde; test `mappers.test.ts` con roundtrip `rowToPortalToken(portalTokenToRow(x)) ≈ x`.

### 25b — Lógica pura + endpoints públicos

**`src/utils/portal.ts`** (isomórfico, sin `node:crypto`, testeable):
```ts
export type TokenState = "valid" | "used" | "expired" | "not_found";
export type PortalAction = "confirm" | "cancel" | "reschedule";

/** Clasifica una fila de token (o null) contra el instante actual. Pura. */
export function classifyToken(
  row: { used_at?: string | null; expires_at: string } | null,
  now: number,
): TokenState;

/** Traduce la acción del paciente a la actualización de la cita. Pura.
 *  confirm/reschedule → sin cambio de status; cancel → {status:"canceled"}. */
export function actionToAppointmentUpdate(
  action: PortalAction,
  currentStatus: string,
): { status?: "canceled"; rejected?: boolean };
// rechaza cancelar/confirmar citas ya 'completed'/'canceled' (idempotencia amable)

/** Datos MÍNIMOS que el portal expone (nunca id, dni, notas, diagnósticos). */
export function toPortalView(appt: { patient_name: string; date: string; time: string; duration_minutes: number }, clinicName?: string): {
  firstName: string; date: string; time: string; durationMinutes: number; clinicName?: string;
};
export function isValidPortalAction(x: unknown): x is PortalAction;
```

**`src/utils/rateLimit.ts`** (isomórfico, in-memory, reloj inyectable):
```ts
export function createRateLimiter(opts: { windowMs: number; max: number; now?: () => number }): {
  check(key: string): { allowed: boolean; retryAfterMs: number };
};
```
Ventana fija por clave (IP). Middleware en `server.ts` que usa `req.ip` y responde `429 {error, code:"RATE_LIMITED"}`. Config sugerida: `windowMs: 5*60_000`, `max: 30` para `/api/portal/*`. Nota de despliegue: tras proxy inverso añadir `app.set("trust proxy", 1)` para que `req.ip` sea real.

**`server.ts`** — helpers server-side (con `node:crypto`):
```ts
import crypto from "node:crypto";
function generatePortalTokenSecret(): string { return crypto.randomBytes(32).toString("base64url"); }
function buildPortalLink(token: string): string { return `${process.env.APP_URL || ""}/p/${token}`; }
```

**Endpoints públicos (sin `requireAuth`), con el rate-limiter aplicado:**

`GET /api/portal/appointment/:token`
- `if (!supabaseAdmin) return 503 {code:"NO_SUPABASE"}`.
- Lee `select id, owner_id, patient_id, appointment_id, purpose, expires_at, used_at` `.eq("token", req.params.token).maybeSingle()`.
- `const state = classifyToken(row, Date.now())`. Si no es `"valid"` → `200 { state }` (amable, sin filtrar detalles internos; `not_found` no revela si el token existió).
- Si válido: lee la cita (`appointments` por `appointment_id`, solo columnas necesarias) + `clinic_name` de `app_settings` por `owner_id`. Responde `200 { state:"valid", data: toPortalView(appt, clinicName), action: null }`. **Nunca** `patientId`/`dni`/`notas`/`diagnósticos`/otras citas.

`POST /api/portal/appointment/:token`
- Body: `{ action }`. **Cualquier `patientId`/`appointmentId` del body se ignora**: la cita se deriva del token server-side (criterio de aceptación de aislamiento). `if(!isValidPortalAction(action)) return 400`.
- **Un-solo-uso atómico**: `update portal_tokens set used_at=now(), action=? where token=? and used_at is null and expires_at > now() returning *`. Si no devuelve fila → `200 { state: "used" | "expired" }` (re-clasificar leyendo la fila para el mensaje correcto).
- Con la fila marcada: leer la cita; `const upd = actionToAppointmentUpdate(action, appt.status)`; si `upd.rejected` → `200 {state:"valid", info:"already_resolved"}`. Si `upd.status` → `supabaseAdmin.from("appointments").update({status:"canceled"}).eq("id", appt.appointment_id)`.
- **Auditoría + notificación** (con `owner_id` explícito del token):
  - `audit_logs`: `{ id:crypto uuid, owner_id, patient_id, patient_name: appt.patient_name, action: "portal_cita_"+{confirm:"confirmada",cancel:"cancelada",reschedule:"cambio_solicitado"}, details:"Acción del paciente vía portal (token de un solo uso).", timestamp: now }`. Sin datos de categoría especial.
  - `notifications` (upsert idempotente `id:"notif-portal-"+appointment_id+"-"+action`): `{ owner_id, recipient_type:"doctor", recipient_name: appt.patient_name, message: "<Nombre> ha <confirmado|cancelado|solicitado cambiar> su cita del <fecha> <hora> desde el portal.", type:"portal_action", channel:"system", status:"sent", date: now }`.
- `200 { state:"ok", action }`.

*Verificación 25b:* `src/utils/portal.test.ts` (classifyToken: valid/used/expired/not_found con reloj fijo; actionToAppointmentUpdate: cancel→canceled, confirm→sin status, rechazo sobre completed; toPortalView solo devuelve firstName/date/time/duration, nunca id/dni) + `rateLimit.test.ts` (permite `max`, bloquea el `max+1`, reabre pasada la ventana). Manual: `curl` GET/POST con token válido, usado y caducado.

### 25c — Página pública `/p/:token`

**`vite.config.ts`**: añadir multi-entry:
```ts
build: { rollupOptions: { input: {
  main: path.resolve(__dirname, "index.html"),
  portal: path.resolve(__dirname, "portal.html"),
}, output: { manualChunks: { /* ...igual... */ } } } }
```
**`portal.html`** (raíz): copia mínima de `index.html` con `<meta name="referrer" content="no-referrer">` (evita filtrar el token por Referer) y `<script type="module" src="/src/portal/main.tsx">`.

**`src/portal/main.tsx`**: monta `<PortalApp/>`. **No importa** `App.tsx`, `supabaseClient`, `sync`, ni el gate de clave maestra.

**`src/portal/PortalApp.tsx`** (React aislado, `fetch` plano, sin auth header):
1. Lee el token de `location.pathname` (`/p/:token`).
2. `GET /api/portal/appointment/:token` → estados: cargando / válido (muestra `firstName`, fecha `toLocaleDateString("es-ES")`, hora, duración, `clinicName`) / `used`/`expired`/`not_found`/`503` → **mensaje amable único** sin detalles internos ("Este enlace ya no está disponible. Contacta con tu profesional.").
3. Tres botones: **Confirmar asistencia**, **Cancelar cita**, **Solicitar cambio de hora** → `POST` con `{action}` → pantalla de éxito ("Hemos avisado a tu profesional.").
4. **Aviso de privacidad RGPD** siempre visible: qué datos se muestran (solo los de esta cita), que la acción queda registrada, responsable del tratamiento, sin login. Texto estático (sin PII).

**`server.ts`** — servir el portal ANTES del middleware SPA:
- Registrar las rutas `/api/portal/*` y luego, dentro de `startServer()`:
  - **prod**: `app.get(["/p", "/p/*"], (req,res)=> res.sendFile(path.join(distPath, "portal.html")))` antes del catch-all `*`.
  - **dev**: `app.get(["/p","/p/*"], async (req,res,next)=>{ const html = await vite.transformIndexHtml(req.originalUrl, readFileSync("portal.html","utf8")); res.status(200).set("Content-Type","text/html").end(html); })` registrado **antes** de `app.use(vite.middlewares)`.

*Verificación 25c:* `npm run build` genera `dist/portal.html` + su bundle; navegador: abrir `/p/<token válido>` muestra solo fecha/hora, confirmar/cancelar funciona; `/p/<token caducado>` muestra mensaje amable; DevTools confirma que el bundle del portal no carga el cliente Supabase.

### 25d — Wiring con recordatorios + e2e

**`server.ts`** — helper único:
```ts
async function createPortalToken(p: {
  ownerId: string; patientId: string; appointmentId: string; appointmentStart: number;
  purpose?: string;
}): Promise<string | null>; // inserta fila via supabaseAdmin; expires_at = appointmentStart + 2h de gracia; devuelve el secreto o null si no hay supabaseAdmin. Nunca lanza (un fallo no debe bloquear el recordatorio).
```

- **`runReminderSweep`** (`server.ts:381`): tras calcular `startsAt`, `const tok = await createPortalToken({ownerId: app.owner_id, patientId: app.patient_id, appointmentId: app.id, appointmentStart: startsAt})`; si `tok`, `texto += \`\n\nGestiona tu cita aquí: ${buildPortalLink(tok)}\``. Un token por barrido (idempotencia: el barrido ya solo procesa `reminder_sent=false`, así que se crea una vez por cita).
- **`/api/notify/appointment-reminder`** (`server.ts:310`): ampliar el body con `appointmentId`, `patientId`; si `supabaseAdmin` y ambos presentes, `createPortalToken({ownerId: req.userId, patientId, appointmentId, appointmentStart: Date.parse(\`${date}T${time}\`)})` y añadir el link a `texto`.
- **`src/lib/notifications.ts:52-59`**: añadir `appointmentId: app.id, patientId: patient.id` al `body` del `apiFetch`. Sin cambios en la firma pública de `sendAppointmentReminder`.

**Test e2e (`src/utils/portal.test.ts` o nuevo `portal.integration.test.ts`)**: con un `supabaseAdmin` mockeado (objeto con `from().update().eq()` en memoria), simular: token válido → `POST confirm` marca `used_at`, deja `status:"scheduled"`, genera notification `portal_action`; segundo `POST` con el mismo token → `used`; token caducado → `expired`; `POST` con `patientId` ajeno en el body → se ignora y afecta solo a la cita del token.

*Verificación 25d:* enviar un recordatorio de prueba (o inspeccionar el `texto`) y comprobar que incluye `…/p/<token>`; en navegador, confirmar desde el link y ver en la app del profesional la `SystemNotification` "portal" y (para cancel) la cita en `canceled`.

### Cumplimiento de los criterios de aceptación

- *Recordatorio incluye link `/p/:token`* → 25d (inyección en ambos builders server-side).
- *Paciente confirma/cancela sin login; la agenda del profesional refleja el cambio* → 25b (cancel→`status:"canceled"`, notificación `portal_action`; ambos pull-down a la app) + 25c (página sin auth) + test e2e 25d.
- *Token usado/caducado → error amable* → `classifyToken` + `UPDATE ... WHERE used_at IS NULL AND expires_at>now()` + pantalla única amable (25b/25c), con test.
- *Nunca datos fuera del alcance del token* → `toPortalView` (solo firstName/fecha/hora/duración); la cita se deriva del token, el body ignora ids del cliente; test de aislamiento (25b/25d).
- *Rate-limit activo* → `createRateLimiter` + middleware en `/api/portal/*` con test (25b).
- *`lint`/`test`/`build` verdes* → lógica pura testeada sin Supabase; multi-entry compila `portal.html`.

### Riesgos clave / verificar con cuidado

1. **Multi-entry Vite + servir `portal.html` en dev** (pieza de mayor riesgo): el `app.get(["/p","/p/*"])` debe ir **antes** de `app.use(vite.middlewares)` y usar `vite.transformIndexHtml`; verificar que `/p/x` en dev no cae en el SPA principal.
2. **Requiere Supabase**: sin service key el portal responde `503` y los recordatorios no llevan link. Documentarlo (no es un bug en modo local).
3. **Carrera de doble uso**: exigir el `UPDATE ... RETURNING` condicional; no validar-y-luego-marcar.
4. **`owner_id` explícito** en inserts con service key (audit_logs/notifications/portal_tokens) — si se omite, `not null` falla.
5. **Fuga del token por URL** (logs/Referer): `referrer-policy: no-referrer` en `portal.html`; el servidor no debe loguear el token completo.
6. **Rate-limit in-memory**: se reinicia con el proceso y no es multi-instancia (aceptable: proceso único); tras proxy, `trust proxy` para `req.ip`.
7. **`purpose` extensible sin implementar PSI-26**: v1 solo valida/emite `'appointment_confirm'`; el GET/POST rechazan (o ignoran) cualquier otro `purpose`.

### Fuera de alcance (v1)

Escalas tokenizadas / `purpose:"assessment"` (PSI-26), EMA (PSI-34), consentimientos firmados (PSI-37); reprogramación real con selección de hueco (v1 solo "solicita cambio" → notificación); columna `patient_confirmed` en `appointments`; push de `portal_tokens` desde el cliente (v1 solo pull de lectura); i18n del portal; personalización visual del portal (dependería de PSI-24).

### Archivos a tocar (en orden)

- `supabase/schema.sql`, `src/types.ts`, `src/lib/mappers.ts`, `src/lib/sync.ts`, `src/utils/localDB.ts` (25a)
- `src/utils/portal.ts` (+ `src/utils/portal.test.ts`), `src/utils/rateLimit.ts` (+ test), `server.ts` (25b)
- `vite.config.ts`, `portal.html`, `src/portal/main.tsx`, `src/portal/PortalApp.tsx`, `server.ts` (25c)
- `server.ts`, `src/lib/notifications.ts` (+ test de integración) (25d)

Rutas absolutas de referencia (código gemelo): `C:\Users\Usuario\Desktop\gestión-de-psicología-clínica (1)\server.ts` (`requireAuth` :34, endpoint IA :65, scheduler :351, endpoint manual :310), `...\src\lib\notifications.ts` :34, `...\src\lib\sync.ts` :149, `...\src\lib\mappers.ts` :14, `...\src\utils\localDB.ts` :372/:601, `...\supabase\schema.sql` :319/:380.
