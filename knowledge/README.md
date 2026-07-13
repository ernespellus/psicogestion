# `knowledge/` — fuente única de contenido clínico (PSI-21, ADR-15)

Este directorio es la **fuente única** compartida entre la app (PsicoGestión) y la skill
`psico-supervisor` de Claude Code. Los archivos `00-*.md` a `05-*.md` y `protocolos/*.md`
son **copia verbatim** de `~/.claude/skills/psico-supervisor/references/` — no se editan
aquí de forma independiente; cualquier actualización del contenido clínico se hace en la
skill y se vuelve a copiar (bucle formalizado en PSI-46).

Lo que SÍ es nuevo de este ticket:

- `flows/*.flow.md` — flujos de decisión clínica estructurados (frontmatter + bloque
  `yaml`) que el compilador (`scripts/compile-knowledge.ts`) valida y traduce a
  `src/generated/decisionFlows.ts`.
- `red-flags.md` — banderas rojas deterministas (frontmatter + bloque `yaml`) →
  `src/generated/redFlags.ts`.

**Regla anti-alucinación (ADR-10):** todo `source` de una recomendación o bandera roja
debe citar, cuando es posible, un archivo real de este directorio (el compilador falla
el build si la referencia no existe). Las citas a guías externas (CIE-11, DSM-5-TR, NICE,
Div.12…) que no están transcritas aquí se marcan explícitamente como curadas
provisionalmente, pendientes de revisión en el bucle de aprendizaje (PSI-46).

**Nunca editar `src/generated/*.ts` a mano** — se regeneran con `npm run compile:knowledge`.
