---
id: PSI-56
titulo: Deudas del checklist - solapamientos en backend + logs sin PII
modelo: opus
fase: 5
prioridad: alta
depende_de: []
estado: pendiente
---

# Contexto

Bloque "Automatización operativa y resiliencia" (PSI-49→56). Dos casillas abiertas del
checklist de seguridad de `CLAUDE.md`. Sin funcionalidad nueva: endurecimiento.
Especificación completa: `TICKETS.md` §PSI-56.

## Tareas

- [ ] **Validación de solapamientos en servidor**: la validación actual es solo frontend
      (`src/utils/scheduling.ts`); añadir verificación al persistir citas en el flujo de
      sync/endpoints (reutilizando la misma función pura) para que un cliente defectuoso
      o una escritura concurrente no cuele dos citas activas en el mismo tramo.
      ⚠️ Verificar primero CÓMO se persisten las citas realmente (el sync va del cliente
      a Supabase directo vía anon key + RLS, no por Express) — el arquitecto debe decidir
      dónde vive la validación server-side (trigger/función SQL en Supabase vs endpoint)
      leyendo el código real, sin inventar.
- [ ] **Auditoría de logs sin datos clínicos**: revisar `server.ts` y todos los
      `console.*` del backend y frontend; garantizar que notas, motivos de consulta y PII
      no salen en claro en logs ni mensajes de error (invariante de la Constitución).
      Añadir helper de log que trunca/redacta y test-lint (grep en CI o test) que falle
      si un endpoint loguea cuerpos de request de rutas sensibles.

## Criterios de aceptación (verificables)

- [ ] Un intento de crear cita solapada vía API/persistencia es rechazado con
      `{ error, code }` (o el mecanismo equivalente que decida el diseño para el canal
      real de persistencia), con test.
- [ ] El test/grep de logs pasa y falla si se introduce un `console.log` de un cuerpo
      sensible (demostrar con un caso de prueba).
- [ ] Casillas correspondientes del checklist de `CLAUDE.md` marcadas.
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Reutilizar la función pura de solapamientos existente en `src/utils/scheduling.ts`
  (testeada en `scheduling.test.ts`), no reimplementarla.
- Invariante: notas clínicas y PII jamás en logs, mensajes de error, commits ni salidas.
- Nada fuera del alcance; lo descubierto de más se anota en `docs/state.md`.

## Diseño aprobado

(Arquitecto. Hallazgos verificados leyendo el código real de `main` — no asumidos. PSI-56 es **endurecimiento sin funcionalidad nueva**: el enforcement de solapamiento ya existe físicamente en Postgres; lo que falta es *cablearlo al flujo real de persistencia* y *auditar los logs*.)

### Hallazgos de verificación (leídos, no inventados)

1. **La validación server-side de solapamientos YA EXISTE en la BD.** `supabase/schema.sql:228-238` define un `exclude using gist (owner_id with =, tsrange(date+time, date+time+duration) with &&) where (status in ('scheduled','in_progress'))`, con `create extension btree_gist` (`schema.sql:20`). Semántica `[)` → dos citas pegadas (fin==inicio) no solapan, idéntico a `findAppointmentConflict` (`scheduling.ts:56`). El enforcement server-side físico ya está; nunca se cableó ni probó el manejo del rechazo.
2. **El canal real de persistencia es cliente→Supabase directo** (`sync.ts:100-107`, `upsert` con anon key + RLS). Las citas NO pasan por Express → la validación server-side vive en la constraint de Postgres, ya presente.
3. **El gap real está en `flushOutbox` (`sync.ts:82-117`).** Trata todos los errores igual: `catch` → `incrementOutboxRetries` + `console.warn(..., err)` (`sync.ts:110-114`); tras `MAX_RETRIES=10` (`sync.ts:28`) descarta la op en silencio (`sync.ts:90-93`). Un rechazo por constraint (`23P01`) es permanente: reintentar es inútil y la cita fantasma queda en la caché local sin sincronizar y sin aviso. Este es el verdadero trabajo de la parte (a).
4. **El pre-check de UI ya existe y es completo.** `ProfessionalAgenda.tsx` llama `findAppointmentConflict` en los 5 caminos (crear :252, drag-move :315, reprogramar :341, auto-agendar :370, editar :438). No se toca la UI de agenda.
5. **`OutboxOp`** (`localDB.ts:27-33`) = `{table, op, id, ts, retries?}`. No hay dead-letter ni canal de errores de sync.
6. **El estado de sync se muestra en `SyncStatusBadge.tsx`** vía `pendingSyncCount()`/`isSyncing()` (`sync.ts:334/344`). Punto natural para el surfacing.
7. **Logs sensibles reales (parte b):** los tres endpoints de IA loguean el objeto `error` completo: `server.ts:124` (report), `:168` (autocomplete), `:244` (triage). El error de `@google/genai` puede incrustar el prompt (con `note.content`/`sessionNotes` en report — `server.ts:97` — y el `motivo` en triage). Además `server.ts:125` y `:245` devuelven `error.message` al cliente. El resto de logs de `server.ts` ya usan `err.message`. Los `console.*` de `src/` loguean ids/errores de red, sin cuerpos clínicos.
8. **`notifications` con nombre de paciente NO es una fuga** (tabla bajo RLS + cifrado en reposo, no un log). No se toca.

### Decisiones de diseño (y alternativas descartadas)

- **La validación server-side de solapamientos = la constraint de Postgres ya existente; PSI-56 NO añade endpoint ni trigger.** *Descartado:* endpoint Express de escritura de citas — rompería offline-first y duplicaría el enforcement.
- **El rechazo permanente se maneja en `flushOutbox` con clasificación de error + dead-letter + surfacing.** Código de integridad (`23xxx`, `42501` RLS) → no se reintenta: se registra un `SyncError` `{code, message}` no-PII y se retira del outbox. *Descartados:* seguir reintentando hasta descartar en silencio (estado actual); borrar automáticamente la cita local rechazada (violaría "nunca borrar datos" — el profesional decide).
- **Surfacing vía `SyncStatusBadge` en rojo + tooltip, mensaje sin PII.** `23P01` sobre `appointments` → code `APPOINTMENT_OVERLAP`, mensaje "Una cita quedó sin guardar porque solapa con otra en la agenda. Ábrela y cámbiala de hora." Sin nombre ni fecha. *Descartado:* `SystemNotification` — es un problema técnico de sync, no un evento clínico.
- **Helper de redacción puro `src/utils/logSafety.ts`** con `redactError(err): string` (solo `.message`, truncado ≤200) y `scanSourceForUnsafeLogs(source, opts): Violation[]`. *Descartado:* plugin ESLint — sobreingeniería; el proyecto usa `tsc` + Vitest.
- **El test-lint es un test Vitest que escanea el código fuente real + casos sintéticos.** Regla A (server+src): ningún `console.*` con `req.body` ni tokens clínicos (`.content`, `motivo`, `.dni`, `sessionNotes`, `masterKey`, `.password`, `redFlagAnswers`, `.answers`, `.meta.result`). Regla B (solo `server.ts`): ningún `console.*` con objeto de error desnudo (`, error)`/`, err)`/`, e)`) — debe ser `.message` o `redactError(...)`. La Regla B habría cazado `server.ts:124/168/244`.
- **Los tres logs de IA se convierten a `redactError`** y las respuestas 500 de report/triage a mensaje genérico + `code` (patrón `{error, code}`).

### Troceo (3 sub-entregas verificables)

| Sub | Alcance | Verificable |
|---|---|---|
| **56a** | Clasificación de error permanente + dead-letter + surfacing: `localDB` (`SyncError` store), `sync.ts` (`isPermanentSyncError`, `humanizeSyncError`, catch de `flushOutbox`, exports), `SyncStatusBadge`. Tests con supabase mockeado. | `npx vitest run sync` |
| **56b** | `src/utils/logSafety.ts` (`redactError` + `scanSourceForUnsafeLogs`) + test-lint `logSafety.test.ts` (escanea `server.ts`+`src/` + casos sintéticos); conversión de `server.ts:124/168/244/125/245` y `sync.ts:113`. | `npx vitest run logSafety` |
| **56c** | Marcar 2 casillas en `CLAUDE.md`; nota en `docs/state.md`; verificación manual SQL documentada. | `npm run lint && npm test && npm run build` |

### 56a — Manejo del rechazo de persistencia

**`src/utils/localDB.ts`:** `STORAGE_KEYS.SYNC_ERRORS = "psico_sync_errors"`; tipo `SyncError { table; id; code; message; ts }` (message siempre no-PII); métodos `recordSyncError` (upsert por `table:id`), `getSyncErrors()`, `clearSyncError(table, id)`. En `enqueue(table, op, id)` llamar `clearSyncError(table, id)` (una edición nueva "resuelve" el error).

**`src/lib/sync.ts`:** funciones puras exportables `isPermanentSyncError(err)` (true si `err?.code` empieza por "23" o es "42501"; todo lo demás transitorio) y `humanizeSyncError(op, err): SyncError` (23P01+appointments → `APPOINTMENT_OVERLAP` con el mensaje de arriba; otros 23xxx → `CONSTRAINT_VIOLATION` genérico; 42501 → `PERMISSION_DENIED`; NUNCA incluye `err.message` crudo ni la fila). En el catch de `flushOutbox`: permanente → `recordSyncError` + `done.push(op)` (retirar sin reintentar, la cita local se conserva) + `console.warn` solo con table/id/code; transitorio → camino actual con `redactError(err)`. Exports: `getSyncErrors()`, `dismissSyncError(table, id)`.

**`src/components/SyncStatusBadge.tsx`:** estado `errors` refrescado en `refresh()`; si hay errores y online → variante roja (icono AlertTriangle), label "N sin guardar", `title` = mensajes concatenados (ya no-PII). Prioridad: error > offline > syncing > pending > al día.

*Verificación 56a* (`sync.test.ts` con `vi.mock("./supabaseClient")`): 23P01 sobre appointments → outbox vacío, 1 `SyncError` `APPOINTMENT_OVERLAP` sin nombre de paciente, sin reintentos; error de red sin `code` → permanece en outbox con `retries=1`, sin `SyncError`; tabla de casos de `isPermanentSyncError` (23P01/23505/42501 true; undefined/PGRST116/red false); `humanizeSyncError` no contiene `err.message` crudo.

### 56b — Redacción de logs + test-lint

**`src/utils/logSafety.ts`** (nuevo, puro): `redactError(err)` → `typeof err.message === "string" ? err.message.slice(0, 200) : "error desconocido"`; `scanSourceForUnsafeLogs(source, opts?: { bareErrorCheck?: boolean }): LogViolation[]` con reglas `clinical-arg` (siempre) y `bare-error` (solo con flag, para `server.ts`).

**`src/utils/logSafety.test.ts`** (el test-lint): (1) casos sintéticos — `console.log("x", req.body)` → violación; `console.error("y", error)` con bareErrorCheck → violación; log seguro → `[]`. (2) escaneo del código real: `server.ts` con bareErrorCheck → `[]`; todos los `src/**/*.{ts,tsx}` → sin violaciones `clinical-arg` (excluyendo `logSafety.ts`/`.test.ts`, que contienen los patrones como datos).

**Conversión:** `server.ts:124/168/244` → `redactError(error)`; `server.ts:125` → `{ error: "Fallo en la generación del informe con la IA.", code: "AI_REPORT_FAILED" }`; `server.ts:245` → `{ error: "Fallo en la extracción de triaje.", code: "AI_TRIAGE_FAILED" }`; `sync.ts:113` → `redactError(err)`; imports correspondientes.

### 56c — Cierre

`CLAUDE.md`: marcar `[x] Logs sin datos de pacientes` y `[x] Validación de solapamientos de agenda en backend`. `docs/state.md`: entrada PSI-56 (la constraint gist era preexistente; PSI-56 cableó el manejo del rechazo + redacción de logs). Verificación manual documentada (requiere Postgres): dos inserts solapados mismo owner en SQL Editor → segundo falla con `23P01`; anotar en "Pendientes de verificación manual".

### Riesgos clave

1. **No borrar la cita local rechazada** — dead-letter retira la op del outbox pero conserva la cita en `localDB`; el profesional la corrige (nueva edición → `enqueue` → `clearSyncError`). No implementar como "revertir".
2. **Clasificación conservadora**: solo `23xxx`/`42501` permanentes; un timeout/5xx/sin-code sigue el camino transitorio (si no, un corte de red descartaría datos). Test explícito.
3. **Sin falsos positivos del escáner** en logs legítimos (`note.id` no matchea `\.content`). Ejecutar el escaneo real ANTES de convertir (esperado: solo `server.ts:124/168/244` por Regla B).
4. **Excluir `logSafety.ts`/`.test.ts`** del escaneo real (contienen los patrones como datos).
5. **`redactError` en `sync.ts`** no rompe consumidores (nadie parsea el texto del warn).
6. **La constraint usa `tsrange` naive, no `tstzrange`** — coherente con `date`+`time` locales y `findAppointmentConflict`. NO cambiar (introduciría desfase por zona).

### Fuera de alcance

Endpoint Express de escritura de citas; rediseño del outbox más allá de la bifurcación permanente/transitorio; reescribir logs de `src/components/*` ya seguros; plugin ESLint/CI fuera de Vitest; UI dedicada de "bandeja de errores de sync" (el badge cumple el criterio).

### Archivos a tocar (en orden)

- **56a:** `src/utils/localDB.ts`, `src/lib/sync.ts`, `src/components/SyncStatusBadge.tsx`, `src/lib/sync.test.ts`.
- **56b:** `src/utils/logSafety.ts` (nuevo), `src/utils/logSafety.test.ts` (nuevo), `server.ts`, `src/lib/sync.ts`.
- **56c:** `CLAUDE.md`, `docs/state.md`.

Referencias (código gemelo): `supabase/schema.sql` (:20 btree_gist, :228-238 constraint), `src/lib/sync.ts` (:82-117 `flushOutbox`, :28 `MAX_RETRIES`), `src/utils/localDB.ts` (:27-33, :374-399), `src/utils/scheduling.ts` (:36), `src/components/SyncStatusBadge.tsx`, `server.ts` (:124/168/244).
