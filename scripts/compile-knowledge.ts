/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Compilador de `knowledge/` → `src/generated/` (PSI-21a).
//
// Lee `knowledge/flows/*.flow.md` y `knowledge/red-flags.md` (frontmatter YAML +
// bloque ```yaml``` con los datos), valida referencias (rutas `knowledge/...` deben
// existir; `next`/`evidences`/`hypotheses[].criteria` deben apuntar a ids declarados
// en el propio flujo) y emite TypeScript versionado y determinista en `src/generated/`.
//
// Falla el build (`process.exit(1)`) ante cualquier referencia rota — regla
// anti-alucinación de ADR-10: nada se referencia si no existe.
//
// Ejecutar: `npm run compile:knowledge` (encadenado a `npm run build`).
// NUNCA editar a mano los archivos de `src/generated/` — se regeneran aquí.

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { INSTRUMENTS } from "../src/utils/instruments";
import { CIE11_DIAGNOSES } from "../src/utils/cie11";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const KNOWLEDGE_DIR = path.join(ROOT, "knowledge");
const FLOWS_DIR = path.join(KNOWLEDGE_DIR, "flows");
const RED_FLAGS_FILE = path.join(KNOWLEDGE_DIR, "red-flags.md");
const TRIAGE_SYMPTOMS_FILE = path.join(KNOWLEDGE_DIR, "06-triaje-sintomas.md");
const INTERVIEW_TEMPLATE_FILE = path.join(KNOWLEDGE_DIR, "07-entrevista-inicial.md");
const OUT_DIR = path.join(ROOT, "src", "generated");

class CompileError extends Error {}

function fail(message: string): never {
  throw new CompileError(message);
}

// ---------------------------------------------------------------------------
// Parseo de "frontmatter + bloque yaml" de un archivo .md
// ---------------------------------------------------------------------------

interface ParsedMdKnowledge {
  frontmatter: Record<string, unknown>;
  body: unknown;
}

function parseFrontmatterAndYamlBlock(filePath: string): ParsedMdKnowledge {
  const raw = readFileSync(filePath, "utf-8");
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!fmMatch) {
    fail(`${relPath(filePath)}: falta el frontmatter YAML (--- ... ---) al inicio del archivo.`);
  }
  const frontmatter = (parseYaml(fmMatch[1]) ?? {}) as Record<string, unknown>;

  const blockMatch = raw.match(/```yaml\r?\n([\s\S]*?)\r?\n```/);
  if (!blockMatch) {
    fail(`${relPath(filePath)}: falta el bloque \`\`\`yaml\`\`\` con los datos del flujo/reglas.`);
  }
  const body = parseYaml(blockMatch[1]);

  return { frontmatter, body };
}

function relPath(filePath: string): string {
  return path.relative(ROOT, filePath).split(path.sep).join("/");
}

// ---------------------------------------------------------------------------
// Validación de fuentes (`source`): si referencia una ruta `knowledge/...`, debe existir.
// ---------------------------------------------------------------------------

function validateSourceRefs(source: unknown, context: string): void {
  if (typeof source !== "string" || source.trim() === "") {
    fail(`${context}: "source" vacío o ausente — toda recomendación/bandera/criterio debe citar una fuente (ADR-10).`);
  }
  // Un `source` puede citar varias rutas separadas por ";". Cada fragmento que
  // empieza por "knowledge/" debe apuntar a un archivo real.
  const fragments = source.split(";").map(s => s.trim());
  for (const fragment of fragments) {
    const pathMatch = fragment.match(/knowledge\/[^\s()]+?\.md/);
    if (pathMatch) {
      const refPath = path.join(ROOT, pathMatch[0]);
      if (!existsSync(refPath)) {
        fail(`${context}: la referencia "${pathMatch[0]}" en "source" no existe en el repo.`);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Tipos de los datos compilados (idénticos en forma a los tipos de dominio de
// `src/utils/decisionFlows.ts` y `src/utils/redFlags.ts` — PSI-21b — para que la
// asignación sea estructuralmente compatible sin casts).
// ---------------------------------------------------------------------------

interface RawCondition {
  scoreGte?: number;
  scoreLte?: number;
  answer?: string | number;
}

interface RawRecommendation {
  text: string;
  source: string;
}

interface RawBranch {
  condition: RawCondition;
  next?: string;
  recommendation?: RawRecommendation;
  evidences?: string[];
}

interface RawStep {
  question?: string;
  instrument?: string;
  branches: RawBranch[];
}

interface RawCriterion {
  id: string;
  label: string;
  source: string;
}

interface RawHypothesis {
  id: string;
  label: string;
  /** Instrumento cuya severidad alimenta el score de ESTA hipótesis (score v2). */
  instrument?: string;
  /** Código CIE-11 sugerido al cerrar diagnóstico; validado contra el catálogo de la app. */
  cie11Code?: string;
  criteria: string[];
}

interface RawFlow {
  id: string;
  title: string;
  source: string;
  firstStep: string;
  steps: Record<string, RawStep>;
  criteria?: RawCriterion[];
  hypotheses?: RawHypothesis[];
}

interface RawRedFlagRule {
  id: string;
  label: string;
  source: string;
  trigger:
    | { kind: "answer"; stepId: string; op: "gt" | "gte" | "eq"; value: number }
    | { kind: "resultScore"; instrument: string; op: "gt" | "gte" | "eq"; value: number };
  action: string;
}

// ---------------------------------------------------------------------------
// Diccionario de síntomas para el triaje de motivo de consulta (PSI-48, ADR-16)
// ---------------------------------------------------------------------------

interface RawTriageSymptom {
  id: string;
  label: string;
  synonyms: string[];
  flows: string[];
  evidences?: string[];
  source: string;
}

// ---------------------------------------------------------------------------
// Plantilla de entrevista inicial estructurada (anamnesis)
// ---------------------------------------------------------------------------

const INTERVIEW_ITEM_TYPES = ["text", "yesno_notes", "number"] as const;

interface RawInterviewItem {
  id: string;
  label: string;
  type: (typeof INTERVIEW_ITEM_TYPES)[number];
  required?: boolean;
  alertOnYes?: boolean;
  source: string;
}

interface RawInterviewSection {
  id: string;
  title: string;
  source: string;
  items: RawInterviewItem[];
}

interface RawInterviewTemplate {
  templateId: string;
  sections: RawInterviewSection[];
}

// ---------------------------------------------------------------------------
// Compilación de flujos
// ---------------------------------------------------------------------------

function compileFlows(): RawFlow[] {
  if (!existsSync(FLOWS_DIR)) fail(`No existe ${relPath(FLOWS_DIR)}.`);
  const files = readdirSync(FLOWS_DIR).filter(f => f.endsWith(".flow.md")).sort();
  if (files.length === 0) fail(`No hay ningún *.flow.md en ${relPath(FLOWS_DIR)}.`);

  const flows: RawFlow[] = [];
  const seenIds = new Set<string>();

  for (const file of files) {
    const filePath = path.join(FLOWS_DIR, file);
    const ctx = relPath(filePath);
    const { frontmatter, body } = parseFrontmatterAndYamlBlock(filePath);

    const id = frontmatter.id;
    const title = frontmatter.title;
    const source = frontmatter.source;
    if (typeof id !== "string" || id.trim() === "") fail(`${ctx}: frontmatter.id ausente.`);
    if (typeof title !== "string" || title.trim() === "") fail(`${ctx}: frontmatter.title ausente.`);
    if (typeof source !== "string" || source.trim() === "") fail(`${ctx}: frontmatter.source ausente.`);
    validateSourceRefs(source, `${ctx} (frontmatter.source)`);

    if (seenIds.has(id)) fail(`${ctx}: id de flujo duplicado "${id}".`);
    seenIds.add(id);

    const data = body as { firstStep?: unknown; steps?: unknown; criteria?: unknown; hypotheses?: unknown };
    if (typeof data?.firstStep !== "string") fail(`${ctx}: falta "firstStep" en el bloque yaml.`);
    if (typeof data.steps !== "object" || data.steps === null) fail(`${ctx}: falta "steps" en el bloque yaml.`);

    const steps = data.steps as Record<string, RawStep>;
    const stepIds = new Set(Object.keys(steps));
    if (!stepIds.has(data.firstStep)) {
      fail(`${ctx}: firstStep "${data.firstStep}" no es un step declarado (${[...stepIds].join(", ")}).`);
    }

    const criteria = (data.criteria ?? []) as RawCriterion[];
    const criterionIds = new Set(criteria.map(c => c.id));
    for (const criterion of criteria) {
      if (!criterion.id || !criterion.label) fail(`${ctx}: criterio sin "id" o "label".`);
      validateSourceRefs(criterion.source, `${ctx} (criterio "${criterion.id}")`);
    }

    for (const [stepId, step] of Object.entries(steps)) {
      if (!Array.isArray(step.branches) || step.branches.length === 0) {
        fail(`${ctx}: el step "${stepId}" no tiene "branches".`);
      }
      for (const [i, branch] of step.branches.entries()) {
        const branchCtx = `${ctx} (step "${stepId}", branch #${i})`;
        if (!branch.condition || typeof branch.condition !== "object") {
          fail(`${branchCtx}: falta "condition" (debe ser un objeto de datos, nunca código evaluable).`);
        }
        if (branch.next !== undefined && !stepIds.has(branch.next)) {
          fail(`${branchCtx}: "next" referencia el step inexistente "${branch.next}".`);
        }
        if (branch.recommendation) {
          if (!branch.recommendation.text) fail(`${branchCtx}: recommendation sin "text".`);
          validateSourceRefs(branch.recommendation.source, `${branchCtx} (recommendation)`);
        }
        if (branch.evidences) {
          for (const evidenceId of branch.evidences) {
            if (!criterionIds.has(evidenceId)) {
              fail(`${branchCtx}: evidences referencia el criterio inexistente "${evidenceId}".`);
            }
          }
        }
      }
    }

    const hypotheses = (data.hypotheses ?? []) as RawHypothesis[];
    for (const hyp of hypotheses) {
      if (!hyp.id || !hyp.label) fail(`${ctx}: hipótesis sin "id" o "label".`);
      for (const critId of hyp.criteria ?? []) {
        if (!criterionIds.has(critId)) {
          fail(`${ctx}: la hipótesis "${hyp.id}" referencia el criterio inexistente "${critId}".`);
        }
      }
      if (hyp.instrument !== undefined && !INSTRUMENTS[hyp.instrument]) {
        fail(`${ctx}: la hipótesis "${hyp.id}" declara el instrumento desconocido "${hyp.instrument}" (debe existir en src/utils/instruments.ts).`);
      }
      if (hyp.cie11Code !== undefined && !CIE11_DIAGNOSES.some(d => d.code === hyp.cie11Code)) {
        fail(`${ctx}: la hipótesis "${hyp.id}" declara el código CIE-11 "${hyp.cie11Code}", que no existe en el catálogo de la app (src/utils/cie11.ts) — ADR-10, nada se referencia si no existe.`);
      }
    }

    flows.push({
      id,
      title,
      source,
      firstStep: data.firstStep,
      steps,
      criteria: criteria.length > 0 ? criteria : undefined,
      hypotheses: hypotheses.length > 0 ? hypotheses : undefined,
    });
  }

  return flows;
}

// ---------------------------------------------------------------------------
// Compilación de banderas rojas
// ---------------------------------------------------------------------------

function compileRedFlags(): RawRedFlagRule[] {
  if (!existsSync(RED_FLAGS_FILE)) fail(`No existe ${relPath(RED_FLAGS_FILE)}.`);
  const ctx = relPath(RED_FLAGS_FILE);
  const { frontmatter, body } = parseFrontmatterAndYamlBlock(RED_FLAGS_FILE);

  if (typeof frontmatter.source !== "string" || frontmatter.source.trim() === "") {
    fail(`${ctx}: frontmatter.source ausente.`);
  }
  validateSourceRefs(frontmatter.source, `${ctx} (frontmatter.source)`);

  const data = body as { rules?: unknown };
  if (!Array.isArray(data?.rules) || data.rules.length === 0) {
    fail(`${ctx}: falta "rules" (lista no vacía) en el bloque yaml.`);
  }

  const rules = data.rules as RawRedFlagRule[];
  const seenIds = new Set<string>();
  for (const [i, rule] of rules.entries()) {
    const ruleCtx = `${ctx} (rule #${i})`;
    if (!rule.id || !rule.label) fail(`${ruleCtx}: falta "id" o "label".`);
    if (seenIds.has(rule.id)) fail(`${ruleCtx}: id de regla duplicado "${rule.id}".`);
    seenIds.add(rule.id);
    validateSourceRefs(rule.source, ruleCtx);
    if (!rule.action || typeof rule.action !== "string") fail(`${ruleCtx}: falta "action".`);
    if (!rule.trigger || typeof rule.trigger !== "object") fail(`${ruleCtx}: falta "trigger".`);
    if (rule.trigger.kind === "answer") {
      if (!rule.trigger.stepId) fail(`${ruleCtx}: trigger.kind="answer" requiere "stepId".`);
    } else if (rule.trigger.kind === "resultScore") {
      if (!rule.trigger.instrument) fail(`${ruleCtx}: trigger.kind="resultScore" requiere "instrument".`);
    } else {
      fail(`${ruleCtx}: trigger.kind desconocido "${(rule.trigger as { kind?: unknown }).kind}".`);
    }
    if (!["gt", "gte", "eq"].includes(rule.trigger.op)) {
      fail(`${ruleCtx}: trigger.op inválido "${rule.trigger.op}" (debe ser gt|gte|eq).`);
    }
    if (typeof rule.trigger.value !== "number") fail(`${ruleCtx}: trigger.value debe ser numérico.`);
  }

  return rules;
}

// ---------------------------------------------------------------------------
// Compilación del diccionario de síntomas para triaje (PSI-48, ADR-16)
// ---------------------------------------------------------------------------

function compileTriageSymptoms(flows: RawFlow[]): RawTriageSymptom[] {
  if (!existsSync(TRIAGE_SYMPTOMS_FILE)) fail(`No existe ${relPath(TRIAGE_SYMPTOMS_FILE)}.`);
  const ctx = relPath(TRIAGE_SYMPTOMS_FILE);
  const { frontmatter, body } = parseFrontmatterAndYamlBlock(TRIAGE_SYMPTOMS_FILE);

  if (typeof frontmatter.source !== "string" || frontmatter.source.trim() === "") {
    fail(`${ctx}: frontmatter.source ausente.`);
  }
  validateSourceRefs(frontmatter.source, `${ctx} (frontmatter.source)`);

  const data = body as { symptoms?: unknown };
  if (!Array.isArray(data?.symptoms) || data.symptoms.length === 0) {
    fail(`${ctx}: falta "symptoms" (lista no vacía) en el bloque yaml.`);
  }

  const flowsById = new Map(flows.map(f => [f.id, f]));
  const symptoms = data.symptoms as RawTriageSymptom[];
  const seenIds = new Set<string>();

  for (const [i, symptom] of symptoms.entries()) {
    const symptomCtx = `${ctx} (symptom #${i})`;
    if (!symptom.id || symptom.id.trim() === "") fail(`${symptomCtx}: falta "id".`);
    if (seenIds.has(symptom.id)) fail(`${symptomCtx}: id de síntoma duplicado "${symptom.id}".`);
    seenIds.add(symptom.id);
    if (!symptom.label || symptom.label.trim() === "") fail(`${symptomCtx} "${symptom.id}": falta "label".`);
    if (!Array.isArray(symptom.synonyms) || symptom.synonyms.length === 0) {
      fail(`${symptomCtx} "${symptom.id}": "synonyms" debe ser una lista no vacía.`);
    }
    validateSourceRefs(symptom.source, `${symptomCtx} "${symptom.id}"`);

    if (!Array.isArray(symptom.flows) || symptom.flows.length === 0) {
      fail(`${symptomCtx} "${symptom.id}": "flows" debe ser una lista no vacía.`);
    }
    const referencedFlows: RawFlow[] = [];
    for (const flowId of symptom.flows) {
      const flow = flowsById.get(flowId);
      if (!flow) fail(`${symptomCtx} "${symptom.id}": flows referencia el flujo inexistente "${flowId}".`);
      referencedFlows.push(flow!);
    }

    if (symptom.evidences) {
      const criterionIds = new Set(referencedFlows.flatMap(f => (f.criteria ?? []).map(c => c.id)));
      for (const evidenceId of symptom.evidences) {
        if (!criterionIds.has(evidenceId)) {
          fail(`${symptomCtx} "${symptom.id}": evidences referencia el criterio inexistente "${evidenceId}" (debe ser un "criteria[].id" de uno de sus "flows").`);
        }
      }
    }
  }

  return symptoms;
}

// ---------------------------------------------------------------------------
// Compilación de la plantilla de entrevista inicial (anamnesis estructurada)
// ---------------------------------------------------------------------------

function compileInterviewTemplate(): RawInterviewTemplate {
  if (!existsSync(INTERVIEW_TEMPLATE_FILE)) fail(`No existe ${relPath(INTERVIEW_TEMPLATE_FILE)}.`);
  const ctx = relPath(INTERVIEW_TEMPLATE_FILE);
  const { frontmatter, body } = parseFrontmatterAndYamlBlock(INTERVIEW_TEMPLATE_FILE);

  if (typeof frontmatter.source !== "string" || frontmatter.source.trim() === "") {
    fail(`${ctx}: frontmatter.source ausente.`);
  }
  validateSourceRefs(frontmatter.source, `${ctx} (frontmatter.source)`);

  const data = body as { templateId?: unknown; sections?: unknown };
  if (typeof data?.templateId !== "string" || data.templateId.trim() === "") {
    fail(`${ctx}: falta "templateId" en el bloque yaml.`);
  }
  if (!Array.isArray(data.sections) || data.sections.length === 0) {
    fail(`${ctx}: falta "sections" (lista no vacía) en el bloque yaml.`);
  }

  const sections = data.sections as RawInterviewSection[];
  const seenSectionIds = new Set<string>();
  const seenItemIds = new Set<string>();

  for (const [i, section] of sections.entries()) {
    const sectionCtx = `${ctx} (section #${i})`;
    if (!section.id || section.id.trim() === "") fail(`${sectionCtx}: falta "id".`);
    if (seenSectionIds.has(section.id)) fail(`${sectionCtx}: id de sección duplicado "${section.id}".`);
    seenSectionIds.add(section.id);
    if (!section.title || section.title.trim() === "") fail(`${sectionCtx} "${section.id}": falta "title".`);
    validateSourceRefs(section.source, `${sectionCtx} "${section.id}"`);
    if (!Array.isArray(section.items) || section.items.length === 0) {
      fail(`${sectionCtx} "${section.id}": "items" debe ser una lista no vacía.`);
    }
    for (const [j, item] of section.items.entries()) {
      const itemCtx = `${sectionCtx} "${section.id}" (item #${j})`;
      if (!item.id || item.id.trim() === "") fail(`${itemCtx}: falta "id".`);
      if (seenItemIds.has(item.id)) fail(`${itemCtx}: id de ítem duplicado "${item.id}".`);
      seenItemIds.add(item.id);
      if (!item.label || item.label.trim() === "") fail(`${itemCtx} "${item.id}": falta "label".`);
      if (!INTERVIEW_ITEM_TYPES.includes(item.type)) {
        fail(`${itemCtx} "${item.id}": type inválido "${item.type}" (debe ser ${INTERVIEW_ITEM_TYPES.join("|")}).`);
      }
      if (item.alertOnYes && item.type !== "yesno_notes") {
        fail(`${itemCtx} "${item.id}": "alertOnYes" solo es válido en ítems de tipo "yesno_notes".`);
      }
      validateSourceRefs(item.source, `${itemCtx} "${item.id}"`);
    }
  }

  return { templateId: data.templateId, sections };
}

// ---------------------------------------------------------------------------
// Hash de versión: sha256 sobre el contenido de todos los archivos de knowledge/,
// ordenados por ruta — determinista, cambia solo si cambia el contenido fuente.
// ---------------------------------------------------------------------------

function listKnowledgeFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listKnowledgeFiles(full));
    } else if (entry.name.endsWith(".md")) {
      files.push(full);
    }
  }
  return files;
}

function computeKnowledgeHash(): string {
  const files = listKnowledgeFiles(KNOWLEDGE_DIR).sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(relPath(file));
    hash.update(" ");
    hash.update(readFileSync(file));
    hash.update(" ");
  }
  return hash.digest("hex");
}

// ---------------------------------------------------------------------------
// Emisión de src/generated/*.ts
// ---------------------------------------------------------------------------

const GENERATED_HEADER = `/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// AUTO-GENERADO por \`scripts/compile-knowledge.ts\` a partir de \`knowledge/\`.
// NO EDITAR A MANO — los cambios se pierden en la siguiente compilación.
// Regenerar con: npm run compile:knowledge
`;

function emitDecisionFlows(flows: RawFlow[]): string {
  return `${GENERATED_HEADER}
export interface GeneratedCondition {
  scoreGte?: number;
  scoreLte?: number;
  answer?: string | number;
}

export interface GeneratedRecommendation {
  text: string;
  source: string;
}

export interface GeneratedBranch {
  condition: GeneratedCondition;
  next?: string;
  recommendation?: GeneratedRecommendation;
  evidences?: string[];
}

export interface GeneratedStep {
  question?: string;
  instrument?: string;
  branches: GeneratedBranch[];
}

export interface GeneratedCriterion {
  id: string;
  label: string;
  source: string;
}

export interface GeneratedHypothesis {
  id: string;
  label: string;
  instrument?: string;
  cie11Code?: string;
  criteria: string[];
}

export interface GeneratedFlow {
  id: string;
  title: string;
  source: string;
  firstStep: string;
  steps: Record<string, GeneratedStep>;
  criteria?: GeneratedCriterion[];
  hypotheses?: GeneratedHypothesis[];
}

export const DECISION_FLOWS: GeneratedFlow[] = ${JSON.stringify(flows, null, 2)};
`;
}

function emitRedFlags(rules: RawRedFlagRule[]): string {
  return `${GENERATED_HEADER}
export interface GeneratedRedFlagTrigger {
  kind: "answer" | "resultScore";
  stepId?: string;
  instrument?: string;
  op: "gt" | "gte" | "eq";
  value: number;
}

export interface GeneratedRedFlagRule {
  id: string;
  label: string;
  source: string;
  trigger: GeneratedRedFlagTrigger;
  action: string;
}

export const RED_FLAG_RULES: GeneratedRedFlagRule[] = ${JSON.stringify(rules, null, 2)};
`;
}

function emitTriageSymptoms(symptoms: RawTriageSymptom[]): string {
  return `${GENERATED_HEADER}
export interface GeneratedTriageSymptom {
  id: string;
  label: string;
  synonyms: string[];
  flows: string[];
  evidences?: string[];
  source: string;
}

export const TRIAGE_SYMPTOMS: GeneratedTriageSymptom[] = ${JSON.stringify(symptoms, null, 2)};
`;
}

function emitInterviewTemplate(template: RawInterviewTemplate): string {
  return `${GENERATED_HEADER}
export interface GeneratedInterviewItem {
  id: string;
  label: string;
  type: "text" | "yesno_notes" | "number";
  required?: boolean;
  alertOnYes?: boolean;
  source: string;
}

export interface GeneratedInterviewSection {
  id: string;
  title: string;
  source: string;
  items: GeneratedInterviewItem[];
}

export interface GeneratedInterviewTemplate {
  templateId: string;
  sections: GeneratedInterviewSection[];
}

export const INTERVIEW_TEMPLATE: GeneratedInterviewTemplate = ${JSON.stringify(template, null, 2)};
`;
}

function emitKnowledgeVersion(hash: string): string {
  const version = `${new Date().toISOString().slice(0, 10)}-${hash.slice(0, 12)}`;
  return `${GENERATED_HEADER}
/** Versión legible de \`knowledge/\` (fecha de compilación + prefijo del hash). */
export const KNOWLEDGE_VERSION = ${JSON.stringify(version)};

/** sha256 sobre el contenido íntegro de \`knowledge/\` (todas las rutas .md, ordenadas). */
export const KNOWLEDGE_HASH = ${JSON.stringify(hash)};
`;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function main(): void {
  try {
    const flows = compileFlows();
    const redFlags = compileRedFlags();
    const triageSymptoms = compileTriageSymptoms(flows);
    const interviewTemplate = compileInterviewTemplate();
    const hash = computeKnowledgeHash();

    if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

    writeFileSync(path.join(OUT_DIR, "decisionFlows.ts"), emitDecisionFlows(flows), "utf-8");
    writeFileSync(path.join(OUT_DIR, "redFlags.ts"), emitRedFlags(redFlags), "utf-8");
    writeFileSync(path.join(OUT_DIR, "triageSymptoms.ts"), emitTriageSymptoms(triageSymptoms), "utf-8");
    writeFileSync(path.join(OUT_DIR, "interviewTemplate.ts"), emitInterviewTemplate(interviewTemplate), "utf-8");
    writeFileSync(path.join(OUT_DIR, "knowledgeVersion.ts"), emitKnowledgeVersion(hash), "utf-8");

    const interviewItems = interviewTemplate.sections.reduce((n, s) => n + s.items.length, 0);
    console.log(`compile-knowledge: OK — ${flows.length} flujo(s), ${redFlags.length} regla(s) de bandera roja, ${triageSymptoms.length} síntoma(s) de triaje, ${interviewItems} ítem(s) de entrevista, hash ${hash.slice(0, 12)}.`);
  } catch (err) {
    if (err instanceof CompileError) {
      console.error(`compile-knowledge: ERROR — ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
}

main();
