# Estado vivo del proyecto — PsicoGestión

> **Bus de memoria entre agentes.** Leer SIEMPRE antes de tocar código; el
> `documentalista` lo actualiza al cerrar cada ticket. Backlog completo en
> `TICKETS.md`; plan ejecutable por ticket en `docs/PLAYBOOK-TICKETS.md`.

## Ticket en curso

- PSI-21 y PSI-40 implementándose en worktree. PSI-21: flujos de decisión clínica
  + banderas rojas + tracker de criterios + score determinista + gate de cierre
  (sub-entregas 21a + 21b para esta semana); PSI-40: facturación legal española
  (40a + 40b completadas, pendiente verificación).

## Últimos cambios

- 2026-07-13 — PSI-29 (briefing pre-sesión automático) HECHO. Bloque eficiencia
  en consulta iniciado.
- 2026-07-12 — PSI-20 (`{{evaluaciones}}` en informes) HECHO. Cierra el bloque
  Evaluaciones.
- 2026-07-11 — PSI-18 (gráfica psicométrica + alerta deterioro) y PSI-19
  (evaluaciones vencidas/re-test) HECHOS.

## Pendientes de verificación manual

- PSI-29: recorrido visual en navegador (clic en "Preparar sesión" desde cita de
  hoy, comprobar que aparece en <1 s y 5 secciones se cargan con datos reales);
  hallazgo MEDIA anotado (deterioro del briefing diverge de `localDB.checkClinicalDecline`
  cuando penúltima nota sin `evolutionScore > 0`).
- PSI-20: recorrido visual en navegador (generación de tabla en informe con datos
  reales de paciente). 2 MEDIA y 2 BAJA notas anotadas: fechas ISO sin formatear
  a es-ES en tabla; dos evaluaciones misma fecha ocultan delta; HTML sin escape
  en celdas; delta sin dirección clínica.

## Bloqueos / pendientes de acción externa

- PSI-2: prueba E2E de recordatorios con cuentas reales Resend/Twilio (requiere
  credenciales del usuario).
- Supabase: backups automáticos + DPA firmado (checklist RGPD de CLAUDE.md).

## Siguiente paso sugerido

Pipeline en curso: **PSI-21** (21a + 21b en curso) → PSI-21c/21d; **PSI-40**
(40a + 40b en verificación) → PSI-40c/40d. Tras cierre: **PSI-48** (triaje
híbrido, depende PSI-21 local) → **PSI-22** (agente IA, depende PSI-21) →
**PSI-23** (catálogo intervenciones) → **PSI-46** (bucle aprendizaje).
