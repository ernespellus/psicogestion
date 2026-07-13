---
id: PSI-40
titulo: Facturación legal española por defecto
modelo: opus
fase: 5
prioridad: alta
depende_de: []
estado: hecho
completado: 2026-07-13
---

# Contexto

Base del bloque financiero (TICKETS.md §PSI-40): hoy `Invoice` tiene `taxRate`
genérico y se puede editar/borrar una factura emitida — ambas cosas incorrectas
en España. Cumplimiento legal, prioritario si se emiten facturas reales.
Plan ejecutable: `docs/PLAYBOOK-TICKETS.md` §PSI-40. Decisión vinculante:
**ADR-12** (rectificativa por sustitución). NO tocar Verifactu (PSI-41,
bloqueado por decisión pendiente del usuario).

## Tareas

- [x] `src/utils/invoicing.ts` (nuevo, +test — aquí vive TODA la lógica):
      `nextInvoiceNumber(invoices, series, year)` pura, correlativo sin huecos
      por serie+año (formato `F-2026-001`, ver hallazgo de diseño sobre el
      prefijo de serie); serie `R-` para rectificativas. Número asignado al
      EMITIR, no al crear borrador (estado `draft` introducido).
- [x] Exención de IVA sanitaria por defecto (art. 20.Uno.3º LIVA): `taxRate = 0`
      + `legalNote` impresa en el PDF. Activar IVA = acción explícita (toggle
      con aviso) en `BillingManager.tsx`.
- [x] Inmutabilidad: emitida no se edita ni borra (UI bloquea); "Corregir" abre
      flujo de rectificativa por sustitución (ADR-12): serie R, importes completos,
      `rectifies` + motivo obligatorio; la original se marca `rectifiedBy` y se
      excluye de totales.
- [x] Retención IRPF: receptor empresa/profesional → preguntar y aplicar
      `withholdingRate` (15/7 %) con explicación; particulares nunca (checkbox
      "receptor profesional/empresa" desmarcada por defecto).
- [x] `types.ts` (`Invoice`: `series?, rectifies?, rectifiedBy?,
      rectificationReason?, legalNote?, withholdingRate?`) → `schema.sql`
      (migración idempotente) → `mappers.ts` → `BillingManager.tsx` + modal de
      factura de la ficha → `src/utils/billing.ts` (facturación automática usa
      la numeración nueva).

## Criterios de aceptación (verificables)

- [x] Tests de numeración: sin huecos, series separadas, cambio de año.
      (`src/utils/invoicing.test.ts`, 16 tests — incluye numeración F-/R-,
      cambio de año y robustez frente a borrados de drafts).
- [x] Una factura nueva sale exenta con la mención legal y el número correlativo
      correcto. (`BillingManager.tsx`: nace `draft` sin número; "Emitir" llama a
      `issueInvoice` → asigna `F-<año>-NNN` vía `nextInvoiceNumber`; `legalNote`
      = `IVA_EXEMPTION_NOTE` por defecto, mostrado en `InvoicePrintModal` con
      `invoice.legalNote ?? IVA_EXEMPTION_NOTE`). Verificación manual en
      navegador pendiente (crear → emitir → imprimir/PDF).
- [x] Editar/borrar una emitida es imposible en la UI; corregir solo vía
      rectificativa enlazada (original marcada `rectifiedBy`, excluida de
      totales). (`BillingManager.tsx`: botones Emitir/Borrar solo se renderizan
      si `isEditable(inv)`; emitidas muestran "Corregir" → modal con motivo
      obligatorio → `buildRectificativa`, guarda original + rectificativa).
      Verificación manual en navegador pendiente.
- [x] Test de idempotencia con `billing.ts` (facturación automática no duplica
      y usa la numeración legal). (`src/utils/billing.test.ts`, 6 tests en
      verde sin cambios — `createInvoiceForCompletedAppointment` sigue
      importando `nextInvoiceNumber` de `invoicing.ts`).
- [x] `npm run lint` y `npm test` en verde. (`tsc --noEmit` sin errores;
      `npx vitest run` → 12 archivos, 128 tests en verde).

### Notas de la sub-entrega 40c/40d (verificación manual pendiente en navegador)

- Toggle "Aplicar IVA (solo servicios no sanitarios)" y casilla de receptor
  profesional/empresa (retención IRPF 15/7%) añadidos al formulario de nueva
  factura y al modal de rectificativa.
- Badges "Borrador" / "Rectificada" / "Rectificativa" en la tabla de
  `BillingManager`.
- Totales de `BillingManager`, `DashboardView` y `patientDossier.ts` (ficha
  del paciente) filtran por `isCountableForTotals` (excluyen borradores y
  originales rectificadas).
- `InvoicePrintModal`: línea de IVA real si `taxRate>0`, línea de retención
  IRPF si `withholdingRate`, bloque "Factura rectificativa de la factura
  {rectifies} — Motivo: …" cuando `invoice.rectifies` está presente.
- Pendiente de verificar a mano en el navegador: flujo completo
  crear→emitir→cobrar→corregir, y que el PDF impreso muestre correctamente
  las líneas nuevas (queda para la etapa de VERIFICACIÓN del pipeline).

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- NO renumerar facturas existentes: las anteriores conservan su número; la
  correlatividad empieza con la serie nueva (documentarlo).
- El número se genera en local (offline): la unicidad la garantiza la serie por
  año + flujo de emisión única (test).
- Cálculos de facturación SIEMPRE en `src/utils/` (invariante 6 de la
  Constitución), nunca en componentes ni en el LLM.

## Diseño aprobado

(Arquitecto, 2026-07-13. Verificado contra código real. Dos correcciones al
playbook y una decisión de continuidad de numeración documentadas abajo.)

### Hallazgos que corrigen el playbook / ticket

1. **Formato de número: se conserva el prefijo de serie `F-`, NO se migra a
   `2026-001`.** El código ya emite `F-2026-001` (`src/utils/billing.ts:21-29`,
   `types.ts:199`, todas las facturas existentes y `src/utils/billing.test.ts:62-64`).
   Migrar a `2026-001` a secas rompería la trampa explícita del propio ticket
   ("NO renumerar facturas existentes"). Decisión: `F-` es la **serie por defecto**
   y `R-` la de rectificativas; el literal `2026-001` del playbook §PSI-40 paso 1
   es ilustrativo. Así la correlatividad de las emitidas nuevas continúa la de
   las viejas sin huecos.
2. **`types.ts` línea 184 (playbook) es incorrecta:** `interface Invoice` está en
   `types.ts:195-211` (línea 184 es `AuditLog`). El implementador edita 195-211.
3. **Parte del alcance ya existe informalmente y hay que formalizarlo:**
   `taxRate = 0` por exención y el texto legal ya están hardcodeados en
   `billing.ts:72`, `BillingManager.tsx:44,232-238` e `InvoicePrintModal.tsx:130-136`.
   PSI-40 lo consolida en `src/utils/invoicing.ts` + campo `legalNote`, y elimina
   la duplicación del texto.

### Modelo de datos — campos nuevos de `Invoice` (`types.ts:195-211`)

| Campo TS | Tipo | snake_case (schema/mappers) | Semántica |
|---|---|---|---|
| `status` (ampliar) | `"draft" \| "unpaid" \| "paid" \| "overdue"` | `invoice_status` enum | añadir valor `draft` |
| `series?` | `string` | `series text` | `"F-"` (defecto) \| `"R-"`; ausente = tratar como `"F-"` |
| `rectifies?` | `string` | `rectifies text` | id de la factura original (solo en rectificativas) |
| `rectifiedBy?` | `string` | `rectified_by text` | id de la rectificativa (marca la original, la excluye de totales) |
| `rectificationReason?` | `string` | `rectification_reason text` | motivo obligatorio en la rectificativa |
| `legalNote?` | `string` | `legal_note text` | mención de exención impresa en el PDF |
| `withholdingRate?` | `number` | `withholding_rate numeric(5,2)` | % IRPF (15/7); ausente = sin retención |

Migración idempotente en `supabase/schema.sql` (tras el bloque `invoices`,
patrón de `schema.sql:34,259`):

```sql
alter type invoice_status add value if not exists 'draft';
alter table invoices add column if not exists series text;
alter table invoices add column if not exists rectifies text;
alter table invoices add column if not exists rectified_by text;
alter table invoices add column if not exists rectification_reason text;
alter table invoices add column if not exists legal_note text;
alter table invoices add column if not exists withholding_rate numeric(5,2);
```

### Contrato de `src/utils/invoicing.ts` (nuevo — TODA la lógica, ADR-8)

```ts
export const DEFAULT_SERIES = "F-";
export const RECTIFICATIVA_SERIES = "R-";
export const STANDARD_IVA_RATE = 21;
export const IRPF_RATES = [15, 7] as const;
export const IVA_EXEMPTION_NOTE =
  "Factura exenta de IVA según el artículo 20.Uno.3º de la Ley 37/1992 del IVA "
  + "(servicios de asistencia sanitaria prestados por profesional colegiado).";

// Numeración correlativa por serie+año, sin huecos, robusta a borrados de drafts.
// Reemplaza a billing.ts:21 (billing.ts pasa a importarla).
export function nextInvoiceNumber(
  invoices: Invoice[],
  series?: string,          // default DEFAULT_SERIES
  year?: number,            // default new Date().getFullYear()
): string;                  // p.ej. "F-2026-001" | "R-2026-001"

export interface InvoiceTotals {
  subtotal: number; taxAmount: number; withholdingAmount: number; total: number;
}
// total = subtotal + taxAmount - withholdingAmount  (redondeo 2 decimales)
export function computeInvoiceTotals(
  items: InvoiceItem[],
  opts?: { taxRate?: number; withholdingRate?: number },
): InvoiceTotals;

export function isIssued(inv: Invoice): boolean;            // status !== "draft"
export function isEditable(inv: Invoice): boolean;          // status === "draft"
export function isRectified(inv: Invoice): boolean;         // !!inv.rectifiedBy
export function isCountableForTotals(inv: Invoice): boolean;// !draft && !rectified

// Draft -> emitida: asigna número de la serie y fija issueDate.
export function issueInvoice(
  draft: Invoice, invoices: Invoice[], opts?: { year?: number },
): Invoice;

// Rectificativa por sustitución (ADR-12): importes correctos completos.
export function buildRectificativa(
  original: Invoice,
  correction: { items: InvoiceItem[]; reason: string; taxRate?: number; withholdingRate?: number },
  invoices: Invoice[], opts?: { year?: number },
): { rectificativa: Invoice; updatedOriginal: Invoice };
```

### Decisiones de diseño y alternativas descartadas

- **Estado `draft` sin romper lo existente:** las facturas manuales nacen `draft`
  (`invoiceNumber = ""`, editables/borrables); "Emitir" llama a `issueInvoice`.
  La **facturación automática (`billing.ts`) NACE emitida** (`unpaid`, número
  asignado): una cita completada es un hecho real, no un borrador → preserva la
  idempotencia de PSI-14 (`billing.test.ts`). *Descartado* que auto-billing cree
  drafts: complicaría el flujo y rompería tests.
- **Numeración con serie como prefijo** (arriba). *Descartado* renumerar a
  `2026-NNN`: viola la trampa del ticket.
- **Receptor profesional/empresa a nivel de factura, no de `Patient`:** casilla
  en el modal de emisión que habilita `withholdingRate`. *Descartado* modelar
  tipo fiscal en `Patient`: cambio de schema mayor fuera de alcance; particulares
  nunca llevan retención.
- **Inmutabilidad por UI + guardas puras:** `isEditable`/`isIssued` gobiernan
  botones; el borrado físico (`localDB.deleteInvoice`) queda solo para drafts
  (no son documentos legales; coherente con ADR-5, que protege datos emitidos).
  Emitida solo se corrige vía rectificativa.
- **Exclusión de totales centralizada** en `isCountableForTotals` (drafts +
  originales rectificadas), aplicada en los 4 puntos que agregan hoy.

### Troceo (esfuerzo M-L → 4 sub-entregas verificables)

| Sub | Alcance | Verificable |
|---|---|---|
| **40a** | Modelo de datos: `types.ts:195-211` (nuevos campos + `status` con `draft`), `supabase/schema.sql` (migración idempotente de arriba), `src/lib/mappers.ts:137-169` (`invoiceToRow`/`rowToInvoice` con los 6 campos nuevos + round-trip). Sin cambio de comportamiento aún. | `npm run lint`; test de round-trip de mappers |
| **40b** | `src/utils/invoicing.ts` + `invoicing.test.ts` (toda la lógica y firmas de arriba). Refactor: `billing.ts` importa `nextInvoiceNumber` (borra su copia local, sigue emitiendo directo con serie `F-`), actualiza import en `BillingManager.tsx:11`. Tests: numeración sin huecos / series `F-` vs `R-` / cambio de año; `computeInvoiceTotals` reproduce totales exentos existentes y aplica IRPF 15/7; `buildRectificativa` enlaza `rectifies`+`rectifiedBy`+motivo; `isCountableForTotals` excluye draft y rectificada; idempotencia de `billing.test.ts` sigue verde. | `npx vitest run` |
| **40c** | `BillingManager.tsx`: (1) crear = `draft`; botón "Emitir" por fila draft → `issueInvoice`; (2) exención por defecto + toggle "Aplicar IVA (solo servicios no sanitarios)" con aviso, usando `computeInvoiceTotals`; (3) casilla receptor profesional/empresa → selector `withholdingRate` (15/7) con explicación; (4) editar/borrar solo en draft (`isEditable`); en emitidas, botón "Corregir" abre modal de rectificativa (motivo obligatorio → `buildRectificativa`, guarda ambas con `saveInvoice`); (5) badge "Borrador"/"Rectificada"/"Rectificativa"; (6) totales y export Excel (`BillingManager.tsx:166-168,130-139`) filtran por `isCountableForTotals`. | manual: crear→emitir→corregir; edición de emitida imposible |
| **40d** | `InvoicePrintModal.tsx`: usar `invoice.legalNote ?? IVA_EXEMPTION_NOTE` (sustituye texto hardcodeado `:130-136`), línea de IVA real si `taxRate>0`, línea "Retención IRPF −X%" si `withholdingRate`, y bloque "Factura rectificativa de {rectifies} — Motivo: …" cuando aplique. Excluir originales rectificadas y drafts de los agregados en `DashboardView.tsx:259-264,302-303` y `patientDossier.ts:54` vía `isCountableForTotals`. | manual: PDF exenta con mención + rectificativa con referencia; dashboard no doble-cuenta |

### Riesgos clave

1. **`alter type ... add value 'draft'`** no puede ir dentro de un bloque `do $$`
   transaccional: dejarlo como sentencia suelta antes de los `add column`.
2. **Doble conteo si la exclusión de rectificadas/drafts no es consistente** en
   los 4 puntos de agregación (BillingManager, DashboardView, patientDossier,
   export Excel). Todos deben pasar por `isCountableForTotals`.
3. **Idempotencia y numeración de auto-billing:** `billing.ts` sigue emitiendo
   directo (no draft) con la nueva `nextInvoiceNumber` serie `"F-"`;
   `billing.test.ts` no debe romper.
4. **Facturas sin `series`** (todas las previas): `nextInvoiceNumber` filtra por
   `${series}${year}-` (que `F-2026-` ya cumple) y las agregaciones tratan
   `series` ausente como `"F-"`. Test con seed.
5. **Rectificar una rectificativa encadena, no bifurca** (ADR-12): nueva `R-`
   con `rectifies` = id de la anterior. Test explícito.
6. **`invoiceNumber` es `not null` en schema pero draft = `""`:** aceptable
   (string vacío, no null); el número real se asigna al emitir (documentarlo).

### Fuera de alcance (SIEMPRE)

Verifactu / hash encadenado / QR / `BillingRecord` (**PSI-41**, bloqueado por
decisión de usuario en `DECISIONES.md`); PSI-42/43/44/45; modelar tipo fiscal
del receptor en `Patient`; contraseña en el PDF de `InvoicePrintModal` (usa
`window.print`, no `protectedExport`; ADR-7 aplica al Excel, que ya va protegido).

**Archivos que se tocan:** `src/utils/invoicing.ts` (nuevo) ·
`src/utils/invoicing.test.ts` (nuevo) · `src/types.ts:195-211` ·
`supabase/schema.sql:37,239-263` · `src/lib/mappers.ts:137-169` ·
`src/utils/billing.ts:21-29,50-77` · `src/components/BillingManager.tsx` ·
`src/components/patient-details/InvoicePrintModal.tsx` ·
`src/components/DashboardView.tsx:259-303` · `src/utils/patientDossier.ts:54`.
