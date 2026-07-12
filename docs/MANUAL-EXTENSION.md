# Manual de extensión — PsicoGestión

> **Las manos del proyecto.** Recetas paso a paso para las tareas de crecimiento más
> habituales. Cada receta sigue el mismo orden porque el orden importa: primero el
> modelo, luego la persistencia, luego el sync, y la UI al final.
>
> Contexto en [`ARQUITECTURA.md`](./ARQUITECTURA.md) · Porqués en [`DECISIONES.md`](./DECISIONES.md)
> · Backlog en [`../TICKETS.md`](../TICKETS.md).

---

## Receta 1 — Añadir una entidad nueva (ej. "Consentimiento firmado")

El camino completo de un dato por la app. Tocarás 5 archivos, siempre en este orden:

1. **`src/types.ts`** — define la interfaz en camelCase. Obligatorio: `id: string`
   (generado en cliente), y si pertenece a un paciente, `patientId: string`.
2. **`supabase/schema.sql`** — añade la tabla (snake_case) de forma **idempotente**
   (`create table if not exists` / `alter table ... add column if not exists`):
   - PK `id text primary key` (NUNCA serial/uuid autogenerado — ver ADR-4).
   - `owner_id uuid not null default auth.uid()` + política RLS calcada de otra tabla.
   - `updated_at timestamptz` (lo usa el merge last-write-wins).
3. **`src/lib/mappers.ts`** — funciones `toDb`/`fromDb` siguiendo el patrón existente.
   Test en `mappers.test.ts` (ida y vuelta sin pérdida).
4. **`src/utils/localDB.ts`** — `getXs()` / `saveX()` copiando el patrón de otra entidad:
   `save` debe hacer upsert por id, poner `updatedAt`, y llamar `this.enqueue(tabla, "upsert", id)`.
5. **`src/lib/sync.ts`** — registra la tabla en las listas de push/pull (busca cómo están
   registradas `invoices` o `reports` y replica).

Después: componente en `src/components/` (o `src/features/<dominio>/` si ya migraste esa
zona), y auditoría con `localDB.addAuditLog()` si la entidad tiene datos sensibles.

**Prueba de fuego:** crea el registro en modo avión → reconecta → aparece en Supabase.
Y al revés: créalo en Supabase → pull → aparece en la UI.

## Receta 2 — Añadir un campo a una entidad existente

1. `types.ts` — campo **opcional** (`campo?: tipo`) para no romper datos ya guardados.
2. `schema.sql` — `alter table ... add column if not exists` (migración idempotente,
   se re-ejecuta el schema entero sin miedo).
3. `mappers.ts` + su test.
4. Si la UI debe mostrar algo cuando falta el dato, decide el default en el componente,
   no en `localDB` (la caché no inventa datos).

## Receta 3 — Añadir un endpoint al backend

1. En `server.ts`: `app.post("/api/...", requireAuth, async (req, res) => …)`.
   `requireAuth` SIEMPRE salvo `/api/health`.
2. Errores con el formato `{ error: string, code: string }` y el HTTP status correcto.
3. **Nunca** loguear cuerpo de notas clínicas ni PII (invariante nº 2). Loguea ids.
4. Si envía datos de paciente a un tercero (IA, email…), valida el consentimiento
   correspondiente en el servidor, no solo en la UI (patrón `403 NO_AI_CONSENT`).
5. Consumo desde el frontend vía `src/lib/api.ts` (adjunta el JWT), nunca `fetch` a pelo.
6. El endpoint debe degradar con elegancia sin claves configuradas (patrón `simulated`
   de PSI-2): el modo 100% local nunca se rompe.

## Receta 4 — Añadir una vista/feature de UI

1. Si es dominio nuevo, créala en `src/features/<dominio>/` (ARQUITECTURA.md §7);
   si es retoque de vista existente, respeta su ubicación actual.
2. Lógica de negocio (cálculos, validaciones, reglas) → función pura en `src/utils/`
   con test Vitest. El componente solo llama y pinta (ADR-8).
3. Navegación: se registra en `App.tsx` (shell). Componentes grandes: partir en
   subcarpeta como `patient-details/` cuando pasen de ~800 líneas.
4. Fechas: ISO 8601 en datos, `toLocaleDateString("es-ES")` solo al pintar.
5. Si la vista muestra notas clínicas, debe vivir tras `EncryptedDataGate` (ya lo está
   todo el shell) y no cachear contenido descifrado fuera del estado de React.

## Receta 5 — Añadir un trabajo programado en el server

Copia el patrón de `runReminderSweep` (PSI-13):
- Idempotente (marca en BD lo ya procesado, p. ej. `reminder_sent`).
- Respeta consentimientos.
- Sobrevive a reinicios del server (estado en BD, nunca en memoria — ADR-2).
- Intervalo con `setInterval` + ejecución inmediata al arrancar.

## Receta 6 — Integrar un proveedor externo nuevo (email, SMS, IA…)

1. Claves solo en servidor (`.env.local` SIN prefijo `VITE_`); añade a `.env.example`.
2. Llamadas HTTP directas antes que añadir SDK como dependencia (patrón Resend/Twilio).
3. Sin claves → estado `simulated`, la app sigue funcionando.
4. Consentimiento por finalidad: campo nuevo en `Patient` con fecha (ADR-6).
5. Registra el resultado real (`sent`/`failed`/`blocked_no_consent`) como
   `SystemNotification` y en auditoría.

---

## Checklist antes de cerrar cualquier tarea

- [ ] `npm run lint` (tsc) sin errores y `npx vitest run` en verde.
- [ ] Probado en modo local puro (sin Supabase) Y con sync activo.
- [ ] ¿Toca datos de paciente? → auditoría, sin PII en logs, export protegida si aplica.
- [ ] ¿Decisión con consecuencias a futuro? → entrada en `DECISIONES.md`.
- [ ] ¿Cambia arquitectura, esquema o convenciones? → actualizar `ARQUITECTURA.md`
      y `CLAUDE.md`.
- [ ] `TICKETS.md` actualizado (estado + fecha).

## Cómo trabajar con una IA (Claude u otra) en este repo

El contexto mínimo que necesita cualquier asistente para no romper nada:
1. `CLAUDE.md` (resumen operativo) → 2. `docs/ARQUITECTURA.md` (invariantes §6) →
3. `docs/DECISIONES.md` (para no "des-decidir" nada) → 4. el ticket de `TICKETS.md`.

Pídele siempre que termine con typecheck + tests, y que la feature pase la prueba de
fuego offline de la Receta 1. Si la IA propone algo que contradice un ADR, la carga de
la prueba es suya: que escriba primero el ADR que lo sustituye.
