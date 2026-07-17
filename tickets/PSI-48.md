---
id: PSI-48
titulo: "Triaje híbrido: motivo de consulta → síntomas → precarga de flujos"
modelo: opus
fase: 2
prioridad: media
depende_de: [PSI-21]
estado: hecho
completado: 2026-07-14
---

# Contexto

Bloque "Apoyo a la decisión clínica basada en la evidencia". Especificación completa:
`TICKETS.md` §PSI-48 (añadido 2026-07-11). Decisión vinculante: **ADR-16** (híbrido
local + IA opcional, NUNCA sobre las notas clínicas — `docs/DECISIONES.md`).
Depende de PSI-21 (motor de flujos, banderas rojas, `flowRun`), ya integrado en `main`.

## Tareas

- [ ] Diccionario síntoma→sinónimos en `knowledge/06-triaje-sintomas.md` (nuevo,
      compilado por `scripts/compile-knowledge.ts` junto a flujos/banderas existentes).
- [ ] Matching determinista local (sin IA) sobre un campo dedicado **"motivo de
      consulta"** (nuevo en la ficha del paciente/inicio de evaluación — NO las notas
      clínicas) → síntomas estructurados + flujos de PSI-21 candidatos.
- [ ] Endpoint `/api/gemini/triage` (`requireAuth` + `aiProcessingConsent` en servidor,
      patrón PSI-1/PSI-22): recibe ÚNICAMENTE el campo "motivo de consulta", nunca
      nombre/DNI/contacto/notas; devuelve entidades más ricas (síntoma, frecuencia,
      duración) mapeadas al mismo diccionario de `knowledge/`. Sin consentimiento →
      403, la UI sigue funcionando con el matching local.
- [ ] UI: chips de síntomas detectados (editables, el clínico confirma/quita) y
      accesos directos a los flujos sugeridos de PSI-21; los chips confirmados
      precargan las primeras respuestas del árbol.
- [ ] El resultado del triaje (síntomas confirmados + flujos abiertos) se guarda en
      `flowRun.triage` (campo reservado por PSI-21, ver `src/utils/decisionFlows.ts`).

## Criterios de aceptación (verificables)

- [ ] "le cuesta levantarse y llora por las noches" detecta en local apatía y llanto
      y sugiere el flujo de depresión, sin IA ni conexión (test).
- [ ] Con `aiProcessingConsent`, la extracción IA añade matices pero mapea SOLO a
      síntomas del diccionario de `knowledge/` (test anti-alucinación: ninguna
      entidad fuera del diccionario).
- [ ] Sin consentimiento, el endpoint devuelve 403 y la UI funciona igual con el
      matching local (sin romperse).
- [ ] El payload a `/api/gemini/triage` JAMÁS incluye texto de notas, nombre, DNI
      ni contacto (test del payload).
- [ ] Los chips son editables (el clínico puede quitar/añadir) antes de precargar
      nada del flujo.
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Leer `docs/DECISIONES.md` ADR-16 completo antes de diseñar — ya resuelve la
  decisión híbrido local+IA, no re-abrirla.
- Reutilizar el motor puro de PSI-21 (`src/utils/decisionFlows.ts`,
  `src/generated/decisionFlows.ts`) para mapear síntomas → flujos candidatos; no
  reimplementar matching de flujos.
- El campo "motivo de consulta" es nuevo — verificar si ya existe algo similar en
  `src/types.ts` (`Patient`/`Appointment`) antes de asumir que hay que crearlo desde
  cero.
- Cálculos/matching determinista SIEMPRE en `src/utils/`, nunca en el LLM ni en
  componentes (invariante 6 de la Constitución).

## Diseño aprobado

(Arquitecto, 2026-07-13. Hallazgos verificados en código, no asumidos — ver §"Hallazgos".)

### Hallazgos de verificación (leídos, no inventados)

1. **El campo "motivo de consulta" YA existe** como `patient.customFields["Motivo de Consulta"]` (clave con `C` mayúscula). Se define en `src/utils/localDB.ts:426` (`customFieldKeys`), se muestra y edita en `src/components/PatientDetailsPage.tsx:1217`, `:1427-1433` (estado `editMotivo`, `src/components/PatientDetailsPage.tsx:89`), y se consume en informes (`src/components/ReportGenerator.tsx:339`, `TipTapReportEditor.tsx:345`). **Decisión: se reutiliza este campo** — es exactamente el "campo dedicado que el profesional escribe sabiendo su destino" de ADR-16. NO se crea un campo tipado nuevo en `Patient` (evita churn en `mappers.ts`/`schema.sql`/sync; coherente con ADR-4, offline-first).
2. **`FlowRun.triage` ya está reservado** en `src/types.ts:43-44` como `triage?: unknown`. Este ticket lo tipa (ver contrato). No requiere migración SQL: `past_evaluations` es jsonb (ADR-11).
3. **El compilador `scripts/compile-knowledge.ts` es extensible sin romper el patrón**: `parseFrontmatterAndYamlBlock()` (`:47`), `validateSourceRefs()` (`:72`), y `computeKnowledgeHash()` (`:311`) ya recorren **todos** los `.md` recursivamente — el nuevo `knowledge/06-triaje-sintomas.md` entra en el hash automáticamente. Solo hay que añadir un `compileTriageSymptoms()` + `emitTriageSymptoms()` y una 4.ª escritura en `main()` (`:434-436`).
4. **Patrón de consentimiento IA a replicar literalmente**: `server.ts:63-77` (`/api/gemini/generate-report`): `requireAuth` (`:32-43`) + `if (aiConsent !== true) return res.status(403).json({ error, code: "NO_AI_CONSENT" })`. El cliente adjunta el JWT vía `apiFetch` (`src/lib/api.ts:12`) y envía `aiConsent` leído de `patient.aiProcessingConsent`. El endpoint de salida estructurada de referencia es `suggest-vocabulary` (`server.ts:122-164`, usa `responseMimeType`/`responseSchema`).
5. **El motor de PSI-21 se reutiliza sin tocar su lógica**: `useDecisionFlow` deriva evidencias/hipótesis/recomendaciones leyendo `steps[].evidences` y `steps[].stepId`; un paso sintético de triaje inyectado al inicio de `steps` es inocuo para `buildResults` (filtra por `instrument`), `redFlags` (ninguna regla matchea un stepId de triaje) y `recommendations` (busca `flow.steps[stepId]`, no existe → se ignora).
6. **`server.ts` importará TS de `src/generated/`**: en dev `tsx` resuelve `.ts`; en build `esbuild --bundle` lo inlinea. `compile:knowledge` corre antes de `vite build`/`esbuild`.

### Troceo (esfuerzo S-M → 3 sub-entregas)

| Sub | Alcance | Verificable |
|---|---|---|
| **48a** | Diccionario `knowledge/06-triaje-sintomas.md` + extensión del compilador (`compileTriageSymptoms`/`emitTriageSymptoms` + 4.ª salida `src/generated/triageSymptoms.ts`) + motor puro `src/utils/triage.ts` + `src/utils/triage.test.ts`. Sin IA, sin UI. | `npm run compile:knowledge` + `npx vitest run triage` |
| **48b** | Endpoint `/api/gemini/triage` en `server.ts` (requireAuth + 403 sin consentimiento + filtro anti-alucinación contra el diccionario) + cliente `src/lib/triageApi.ts` (con `buildTriagePayload` puro y su test de minimización de payload). | `npx vitest run triageApi` + prueba manual del endpoint |
| **48c** | Tipado de `FlowRun.triage` en `src/types.ts` + UI `src/features/evaluaciones/MotivoConsultaTriage.tsx` (chips editables + accesos directos) + extensión de `DecisionFlowAssistant`/`useDecisionFlow` con `seedStep` y `triage` en el `FlowRun` + wiring en `PatientDetailsPage.tsx`. | Manual: motivo → chips → abrir flujo precargado → `flowRun.triage` guardado |

### 48a — Diccionario + compilador + motor local

**Nuevo `knowledge/06-triaje-sintomas.md`** (frontmatter + bloque yaml, formato idéntico a `flows/*.flow.md`). Cada síntoma cita `source`. `flows` referencia ids de flujo existentes (`depresion`, `ansiedad`); `evidences` (opcional) referencia ids de `criteria` declarados en esos flujos (p. ej. `dep_anhedonia`, `dep_animo_bajo` de `knowledge/flows/depresion.flow.md`).

```yaml
symptoms:
  - id: apatia
    label: "Apatía / pérdida de interés"
    synonyms: ["apatia", "sin ganas", "no le apetece", "le cuesta levantarse", "no disfruta", "perdida de interes", "anhedonia"]
    flows: [depresion]
    evidences: [dep_anhedonia]
    source: "knowledge/protocolos/adultos-depresion.md"
  - id: llanto
    label: "Llanto frecuente"
    synonyms: ["llora", "llanto", "ganas de llorar", "llora por las noches"]
    flows: [depresion]
    evidences: [dep_animo_bajo]
    source: "knowledge/protocolos/adultos-depresion.md"
  # ... ansiedad: preocupacion, nerviosismo, insomnio, evitacion → flows: [ansiedad]
```

El diccionario marca el techo de vocabulario del triaje (ADR-16). Crece vía `knowledge/` y el bucle PSI-46; ni el matching local ni la IA introducen síntomas fuera de él.

**Extensión de `scripts/compile-knowledge.ts`** (no reescribir lo existente): nueva `interface RawTriageSymptom { id; label; synonyms: string[]; flows: string[]; evidences?: string[]; source: string }`; nueva `function compileTriageSymptoms(flows: RawFlow[]): RawTriageSymptom[]` que valida id único/no vacío, `synonyms` no vacío, `validateSourceRefs(source)`, cada `flows[i]` ∈ ids de flujos compilados y cada `evidences[i]` ∈ unión de `criteria[].id` de esos flujos (falla el build si no, igual que flujos/banderas); nueva `function emitTriageSymptoms(symptoms): string`. En `main()` tras `compileRedFlags()`: `const triage = compileTriageSymptoms(flows); writeFileSync(..., emitTriageSymptoms(triage))`.

**Nuevo `src/utils/triage.ts`** (puro, sin React/localDB):

```ts
import { TRIAGE_SYMPTOMS, GeneratedTriageSymptom } from "../generated/triageSymptoms";

export type TriageSymptom = GeneratedTriageSymptom;

export interface TriageSymptomMatch {
  id: string; label: string; flows: string[]; evidences: string[];
  matchedTerm: string; source: "local";
}
export interface LocalTriageResult {
  symptoms: TriageSymptomMatch[]; suggestedFlows: string[];
}

export function normalizeText(input: string): string;
export function matchSymptomsLocal(motivo: string, dict?: TriageSymptom[]): TriageSymptomMatch[];
export function suggestedFlowsFromSymptoms(matches: { flows: string[] }[]): string[];
export function runLocalTriage(motivo: string): LocalTriageResult;
```

**`src/utils/triage.test.ts`**: `"le cuesta levantarse y llora por las noches"` → detecta `apatia` y `llanto`, `suggestedFlows` incluye `depresion`, sin IA ni red; determinismo; insensibilidad a tildes/mayúsculas; motivo vacío → listas vacías; todo id devuelto ∈ `TRIAGE_SYMPTOMS`.

### 48b — Endpoint IA + cliente

**`server.ts`**, tras el endpoint `suggest-vocabulary` (`server.ts:164`):

```ts
app.post("/api/gemini/triage", requireAuth, async (req, res) => {
  const { motivo, aiConsent } = req.body;   // SOLO estos dos campos
  if (typeof motivo !== "string" || motivo.trim() === "")
    return res.status(400).json({ error: "Motivo de consulta requerido", code: "NO_MOTIVO" });
  if (aiConsent !== true)
    return res.status(403).json({ error: "...", code: "NO_AI_CONSENT" });
  // responseSchema con symptomId enum = TRIAGE_SYMPTOMS.map(s => s.id);
  // filtro server-side obligatorio contra TRIAGE_SYMPTOMS antes de responder (garantía anti-alucinación, no confiar en el modelo)
});
```

Contrato de respuesta 200: `{ symptoms: Array<{ id: string; label: string; frequency?: string; duration?: string }>, usedAI: true }`. `frequency`/`duration` son texto libre del modelo; el `id` siempre pertenece al diccionario (filtrado server-side).

**Nuevo `src/lib/triageApi.ts`**:

```ts
export interface TriageAISymptom { id: string; label: string; frequency?: string; duration?: string; }
export function buildTriagePayload(motivo: string, aiConsent: boolean): { motivo: string; aiConsent: boolean };
export async function fetchTriageAI(motivo: string, aiConsent: boolean): Promise<TriageAISymptom[]>;
```

**`src/lib/triageApi.test.ts`**: `buildTriagePayload` devuelve exactamente `{motivo, aiConsent}` (test de minimización — nunca notas/nombre/DNI/contacto); `fetchTriageAI` ante 403 no lanza excepción no controlada. Extraer el filtro anti-alucinación a `filterTriageToDictionary(raw, TRIAGE_SYMPTOMS)` puro y testearlo con un id inventado que debe descartarse.

### 48c — Tipos, UI y wiring

**`src/types.ts`** — sustituir `triage?: unknown` (`:43-44`):

```ts
export interface TriageSymptomRef {
  id: string; label: string; source: "local" | "ia"; frequency?: string; duration?: string;
}
export interface TriageResult {
  confirmedSymptoms: TriageSymptomRef[]; suggestedFlows: string[]; usedAI: boolean; knowledgeVersion: string;
}
// en FlowRun: triage?: TriageResult;
```

Se guardan ids/labels de síntoma + flujos + usedAI + versión, NO el texto del motivo (ya vive en `customFields`).

**Nuevo `src/features/evaluaciones/MotivoConsultaTriage.tsx`** (`props: { patient: Patient; onOpenFlow: (flowId: string, triage: TriageResult) => void }`):
1. Al montar/cambiar el motivo, `runLocalTriage(motivo)` → chips iniciales (`source: "local"`).
2. Botón "Enriquecer con IA" solo visible si `patient.aiProcessingConsent === true`; llama `fetchTriageAI` → fusiona chips IA sin duplicar ids. Sin consentimiento no aparece y la UI sigue con los chips locales.
3. Chips editables (quitar / añadir desde autocompletado sobre `TRIAGE_SYMPTOMS`, nunca texto libre). El clínico confirma/quita antes de precargar nada.
4. Por cada flujo en `suggestedFlows`, botón "Abrir cribado de {título}" → `onOpenFlow(flowId, triageResult)`.

**`src/features/evaluaciones/useDecisionFlow.ts`** — parámetros opcionales `seedStep?: FlowRunStep` y `triage?: TriageResult`: `steps` inicial = `seedStep ? [seedStep] : []`; `buildFlowRun()` añade `triage`. El `seedStep` es un paso sintético `{ stepId: "__triage__", answer: "triaje", evidences: [...] }` (evidencias de los síntomas confirmados intersecadas con los `criteria` del flujo elegido) — verificado inocuo para `buildResults`/`redFlags`/`recommendations`.

**`src/features/evaluaciones/DecisionFlowAssistant.tsx`** — props opcionales `initialFlowId?: string` y `triage?: TriageResult`: si `initialFlowId`, salta la selección de flujo y construye el `seedStep` desde `triage.confirmedSymptoms`.

**`src/components/PatientDetailsPage.tsx`** — renderizar `<MotivoConsultaTriage>` junto al bloque "Motivo de Consulta" (`:1217`) o junto al botón "Evaluación guiada" (`:1881-1888`); `onOpenFlow` guarda `triageForFlow`/`initialFlowId` en estado y abre el modal existente pasándole ambas props (`onSaveEvaluation={handleSaveEvaluation}` no cambia).

### Riesgos clave

1. `evidences` del diccionario deben existir como `criteria` del flujo referenciado — validado en el compilador (falla el build).
2. `src/generated/triageSymptoms.ts` obsoleto si se edita el `.md` sin recompilar → ya encadenado a `build`; commitear el generado.
3. Import de generado en `server.ts`: confirmar resolución en dev (`tsx`) y en `esbuild --bundle`; si falla, mover el filtro anti-alucinación a `src/utils/triage.ts` (puro) e importarlo desde ahí.
4. Matching por substring sobre texto normalizado (no regex de palabra) para capturar frases multi-palabra — puede dar falsos positivos, mitigado porque el clínico confirma los chips antes de precargar.
5. Ningún punto de la UI debe pasar el `patient` completo al endpoint — solo `motivo`; el test de payload es la salvaguarda.
6. `seedStep` sintético con `stepId: "__triage__"` no debe colisionar con ningún stepId real; `recommendations`/`redFlags` deben ignorarlo (verificar en test manual del recorrido).

### Fuera de alcance

Matching fuzzy/lematización o multi-idioma; ampliar el diccionario más allá de depresión/ansiedad (vía PSI-46); ejecutar el triaje en el alta de paciente (`PatientManager` — puede añadirse después reutilizando el mismo componente); frecuencia/duración como datos estructurados con tipo propio (quedan como texto libre en `TriageSymptomRef`); cualquier cambio en el motor de score/hipótesis (ADR-15) o en las banderas rojas (PSI-21).
