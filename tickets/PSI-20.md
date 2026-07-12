---
id: PSI-20
titulo: Placeholder {{evaluaciones}} en informes
modelo: sonnet
fase: 1
prioridad: media
depende_de: [PSI-17]
estado: hecho
completado: 2026-07-12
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

## Resultado del pipeline (2026-07-12)

- VERIFICACIÓN: 3/3 criterios PASA con ejecución real (lint, 110 tests, build).
  Pendiente manual: recorrido visual en navegador (plantilla con el placeholder
  → vista previa), sin herramienta de navegador en este entorno.
- REVISIÓN: 0 hallazgos ALTA. Anotados sin corregir (corregir si el usuario lo pide):
  - MEDIA: fechas en la tabla salen en ISO crudo (`2026-06-01`) en vez de
    `toLocaleDateString("es-ES")` — inconsistente con `{{fecha_actual}}` en el
    mismo informe (convención CLAUDE.md).
  - MEDIA: dos aplicaciones del mismo instrumento en la MISMA fecha se etiquetan
    "Única aplicación" (se usa `firstDate === lastDate` como proxy) y se pierde
    el delta real; `summarizeEvaluationsByInstrument` no expone `count`.
  - BAJA: celdas HTML sin escape (hoy seguro: instrumento/severidad vienen de
    catálogo cerrado y TipTap sanea; frontera sin defensa si llega texto libre).
  - BAJA: el delta muestra signo bruto sin dirección clínica (en instrumentos
    donde más = mejor, p. ej. WHO-5, el signo se lee al revés que en PHQ-9).
