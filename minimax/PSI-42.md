# PSI-42 — Panel financiero "sin jerga"

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-42: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

**El corazón de la intuitividad: traducir la fiscalidad a decisiones simples.**
- Vista "Mis finanzas" en lenguaje llano: **qué he facturado / qué he cobrado / qué me
  deben** este mes y trimestre; **"reserva para impuestos"** (estimación de IRPF sobre
  el beneficio, % configurable con default prudente ~20 %).
- **Calendario fiscal del autónomo sanitario** con avisos como tareas del panel:
  trimestres del modelo 130 (1-20 abril/julio/octubre, 1-30 enero), renta anual, y 347
  solo si algún cliente supera 3.005,06 € (la app lo detecta y avisa).
- Cada concepto con tooltip "¿qué es esto?" en una frase + qué debe hacer el usuario
  ("esto lo presenta tu gestor; tú solo guarda las facturas").
- Sin datos suficientes → estados vacíos pedagógicos, nunca un dashboard en blanco.

**Aceptación:** un usuario sin conocimientos sabe, en una pantalla, cuánto apartar para
impuestos y qué fecha fiscal es la próxima; el aviso del 347 salta con datos de prueba.
