---
id: PSI-56
titulo: Deudas del checklist - solapamientos en backend + logs sin PII
modelo: opus
fase: 5
prioridad: alta
depende_de: []
estado: pendiente
---

# Contexto

Bloque "Automatización operativa y resiliencia" (PSI-49→56). Dos casillas abiertas del
checklist de seguridad de `CLAUDE.md`. Sin funcionalidad nueva: endurecimiento.
Especificación completa: `TICKETS.md` §PSI-56.

## Tareas

- [ ] **Validación de solapamientos en servidor**: la validación actual es solo frontend
      (`src/utils/scheduling.ts`); añadir verificación al persistir citas en el flujo de
      sync/endpoints (reutilizando la misma función pura) para que un cliente defectuoso
      o una escritura concurrente no cuele dos citas activas en el mismo tramo.
      ⚠️ Verificar primero CÓMO se persisten las citas realmente (el sync va del cliente
      a Supabase directo vía anon key + RLS, no por Express) — el arquitecto debe decidir
      dónde vive la validación server-side (trigger/función SQL en Supabase vs endpoint)
      leyendo el código real, sin inventar.
- [ ] **Auditoría de logs sin datos clínicos**: revisar `server.ts` y todos los
      `console.*` del backend y frontend; garantizar que notas, motivos de consulta y PII
      no salen en claro en logs ni mensajes de error (invariante de la Constitución).
      Añadir helper de log que trunca/redacta y test-lint (grep en CI o test) que falle
      si un endpoint loguea cuerpos de request de rutas sensibles.

## Criterios de aceptación (verificables)

- [ ] Un intento de crear cita solapada vía API/persistencia es rechazado con
      `{ error, code }` (o el mecanismo equivalente que decida el diseño para el canal
      real de persistencia), con test.
- [ ] El test/grep de logs pasa y falla si se introduce un `console.log` de un cuerpo
      sensible (demostrar con un caso de prueba).
- [ ] Casillas correspondientes del checklist de `CLAUDE.md` marcadas.
- [ ] `npm run lint`, `npm test`, `npm run build` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- Reutilizar la función pura de solapamientos existente en `src/utils/scheduling.ts`
  (testeada en `scheduling.test.ts`), no reimplementarla.
- Invariante: notas clínicas y PII jamás en logs, mensajes de error, commits ni salidas.
- Nada fuera del alcance; lo descubierto de más se anota en `docs/state.md`.
