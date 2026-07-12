---
id: PSI-20
titulo: Placeholder {{evaluaciones}} en informes
modelo: sonnet
fase: 1
prioridad: media
depende_de: [PSI-17]
estado: hecho
---

# Contexto

Cierra el bloque de Evaluaciones y Baremos (PSI-16 → PSI-20). Ver `TICKETS.md`
(sección "🟢 PSI-20 — Placeholder `{{evaluaciones}}` en informes · Esfuerzo: S")
y el plan ejecutable en `docs/PLAYBOOK-TICKETS.md` §PSI-20.

Nuevo placeholder en plantillas de informes (`ReportGenerator.tsx`,
`TipTapReportEditor.tsx`), junto a `{{adherencia}}`/`{{notas_sesiones}}`: tabla
con instrumento, fecha, puntuación, severidad y delta pre/post (primera vs
última aplicación). Especialmente útil en informes de prórroga (justificación
objetiva de continuidad).

## Tareas

- [x] `renderEvaluationsPlaceholder(patient)` en `src/utils/evaluations.ts`
      (+tests): genera tabla HTML instrumento/fecha/puntuación/severidad +
      fila delta primera-vs-última aplicación por instrumento, usando solo
      `results` estructurados (PSI-17), nunca el texto libre.
- [x] Registrar el placeholder `{{evaluaciones}}` junto a los existentes en
      `ReportGenerator.tsx` y `TipTapReportEditor.tsx` (calcar el patrón de
      `{{adherencia}}` / `{{notas_sesiones}}`).

## Criterios de aceptación (verificables)

- [x] Una plantilla con `{{evaluaciones}}` genera la tabla.
- [x] Paciente sin evaluaciones estructuradas → "Sin evaluaciones registradas"
      (no rompe la generación del informe).
- [x] `npm run lint` y `npm test` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Trampa (playbook): sin evaluaciones estructuradas → texto neutro, nunca
  romper el informe. Usar solo `results` (PSI-17), no el texto libre de
  evaluaciones antiguas.
- No tocar nada fuera de este alcance (PSI-21+ es otro bloque).
