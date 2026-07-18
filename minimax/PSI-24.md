# PSI-24 — Sistema de diseño y mejoras de UI

> **Prompt autocontenido para un agente de codificación (MiniMax).**
> Trabajas sobre el repositorio PsicoGestión. Antes de escribir una sola línea:
> 1. Lee `minimax/00-contexto-proyecto.md` (reglas duras del dominio, RGPD, offline-first).
> 2. Lee `docs/state.md` (estado vivo) y verifica en el código real todo lo que la
>    especificación afirme (`src/types.ts`, `supabase/schema.sql`, ficheros citados).
>
> El ticket es el contrato: implementa SOLO lo especificado abajo. Nada está hecho sin
> `npm run lint`, `npm test` y `npm run build` en verde y los criterios de aceptación
> cumplidos con evidencia. Al terminar, añade una entrada fechada en `docs/state.md`
> y commitea como `PSI-24: <resumen>`.

## Especificación (extraída de TICKETS.md, fuente de verdad)

- **Tokens de diseño**: unificar colores/espaciados/tipografía en variables Tailwind 4
  (`@theme`) — hoy hay estilos ad-hoc repetidos entre vistas.
- **Modo oscuro** completo (la app se usa en consulta con poca luz).
- **Paleta de comandos** (Ctrl+K): saltar a paciente, crear cita/nota/factura desde
  cualquier vista — la mejora de eficiencia percibida más barata.
- **Accesibilidad**: foco visible, navegación por teclado en tablas y agenda, contraste
  AA, `aria-*` en modales (hay muchos).
- **Densidad**: modo compacto para agenda y tablas (más filas visibles en consulta).
- Leer skill `frontend-design` antes de tocar la dirección visual.

**Aceptación:** dark mode sin zonas rotas; Ctrl+K abre y navega; auditoría de contraste
AA en las 6 vistas principales.

---

# Bloque: Portal del paciente (PSI-25 → PSI-26)
