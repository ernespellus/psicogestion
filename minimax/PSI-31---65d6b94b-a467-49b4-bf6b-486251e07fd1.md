# PSI-31 — Micro-herramientas de consulta

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-31: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- **Snippets/atajos de texto** en notas (p. ej. `/mse` → exploración del estado mental)
  reutilizando el motor de vocabulario existente (`localDB.getSuggestions`).
- **Temporizador de sesión** discreto al pasar una cita a `in_progress` (aviso a 5 min
  del fin según `sessionDurationMin`).
- **Duplicar factura / cita recurrente semanal** en un clic.
- **UI de ajustes para `defaultSessionPrice`** (hoy solo BD/localStorage — cierra el
  ítem del roadmap).

**Aceptación:** cada micro-herramienta funciona offline; el temporizador avisa sin
bloquear; el precio por defecto es editable desde Ajustes.

---

# Bloque visionario: la app pionera (PSI-32 → PSI-39)

> **Tesis:** lo que convierte esto en pionero no es más IA, sino cerrar el bucle de la
> *measurement-based care*: medir resultados en cada caso, comparar con trayectorias
> esperadas, avisar cuando un tratamiento no funciona y devolver al profesional datos
> sobre su propia práctica. Casi ningún software clínico en español lo hace. Todo el
> bloque se apoya en PSI-17/18/25/26 — el orden ya sugerido sigue valiendo.
