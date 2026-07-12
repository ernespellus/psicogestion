# PLAN.md — Fases de la fábrica de tickets

> Vista de dependencias para `/fabrica fase N`. El detalle de cada ticket (qué) vive en
> `TICKETS.md` y su plan ejecutable (cómo) en `docs/PLAYBOOK-TICKETS.md`. Prioridades:
> 🔴 alta · 🟠 media · 🟢 baja. Los tickets ya hechos (PSI-1…9, 11…19) no se listan.

| Fase | Objetivo | Tickets | Depende de |
|------|----------|---------|------------|
| 1 | Cierre del bloque Evaluaciones + deuda técnica | 🟢 PSI-20, 🟢 PSI-10 | — |
| 2 | Apoyo a la decisión clínica basada en evidencia | 🔴 PSI-21 → 🟠 PSI-48 → 🟠 PSI-22 → 🟠 PSI-23 → 🟠 PSI-46 → 🟠 PSI-47 | Fase 1 (PSI-20) |
| 3 | Portal del paciente + comunicaciones | 🔴 PSI-25 → 🟠 PSI-26, 🟠 PSI-37, 🟠 PSI-27, 🟠 PSI-28 | — |
| 4 | Eficiencia en consulta + UI | 🔴 PSI-29, 🟠 PSI-30, 🟢 PSI-31, 🟠 PSI-24 | — |
| 5 | Facturación legal España | 🔴 PSI-40 → 🔴 PSI-41, 🟠 PSI-42, 🟠 PSI-43, 🟠 PSI-44, 🟢 PSI-45 | — |
| 6 | Measurement-based care y visión | 🔴 PSI-32, 🟠 PSI-33, 🟠 PSI-34, 🟠 PSI-35, 🟢 PSI-36, 🟢 PSI-38, 🟢 PSI-39 | Fase 2 (parcial) |

Notas:
- `→` indica orden obligatorio dentro de la fase; comas = paralelizables (worktrees).
- Las fases 3, 4 y 5 son independientes entre sí; el orden 2→3→4→5 refleja la prioridad
  actual del usuario, no una dependencia técnica.
- Antes de ejecutar un ticket con `/fabrica PSI-NN`: si no existe `tickets/PSI-NN.md`,
  crearlo desde `tickets/_plantilla.md` volcando su entrada de `TICKETS.md` +
  `docs/PLAYBOOK-TICKETS.md`.
