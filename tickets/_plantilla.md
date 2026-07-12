---
id: PSI-XX
titulo: ...
modelo: sonnet | opus   # opus = requiere etapa de DISEÑO (agente arquitecto)
fase: N                 # ver PLAN.md
prioridad: alta | media | baja
depende_de: []          # ids de tickets que deben estar en estado: hecho
estado: pendiente       # pendiente | en_curso | hecho
---

# Contexto

(Por qué existe este ticket. Enlazar la entrada correspondiente de `TICKETS.md`
y, si existe, su plan ejecutable en `docs/PLAYBOOK-TICKETS.md` — el playbook
dice el CÓMO: archivos en orden, código gemelo `archivo:línea`, trampas.)

## Tareas

- [ ] ...

## Criterios de aceptación (verificables)

- [ ] (Cada criterio debe poder comprobarse con un comando, un test o una
      interacción concreta con la app — sin APIs de pago.)
- [ ] `npm run lint` y `npm test` en verde.

## Notas para el agente

- Leer `docs/state.md` y la Constitución de `CLAUDE.md` antes de empezar.
- (Restricciones, trampas conocidas, archivos que NO tocar…)
