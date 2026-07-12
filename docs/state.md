# Estado vivo del proyecto — PsicoGestión

> **Bus de memoria entre agentes.** Leer SIEMPRE antes de tocar código; el
> `documentalista` lo actualiza al cerrar cada ticket. Backlog completo en
> `TICKETS.md`; plan ejecutable por ticket en `docs/PLAYBOOK-TICKETS.md`.

## Ticket en curso

- Ninguno. Bloque Evaluaciones (PSI-16→20) CERRADO.

## Últimos cambios

- 2026-07-12 — PSI-20 (`{{evaluaciones}}` en informes) HECHO. Cierra el bloque
  Evaluaciones.
- 2026-07-11 — PSI-18 (gráfica psicométrica + alerta deterioro) y PSI-19
  (evaluaciones vencidas/re-test) HECHOS.
- 2026-07-02 — PSI-16 y PSI-17 (módulo de evaluaciones + catálogo de
  instrumentos) HECHOS.

## Pendientes de verificación manual

- PSI-20: recorrido visual en navegador (generación de tabla en informe con datos
  reales de paciente). 2 MEDIA y 2 BAJA notas anotadas: fechas ISO sin formatear
  a es-ES en tabla; dos evaluaciones misma fecha ocultan delta; HTML sin escape
  en celdas; delta sin dirección clínica.

## Bloqueos / pendientes de acción externa

- PSI-2: prueba E2E de recordatorios con cuentas reales Resend/Twilio (requiere
  credenciales del usuario).
- Supabase: backups automáticos + DPA firmado (checklist RGPD de CLAUDE.md).

## Siguiente paso sugerido

Bloque Evaluaciones cerrado. Candidatos por prioridad 🔴 según PLAN.md fase 2+:
- **PSI-21** (flujos de decisión clínica + banderas rojas + tracker criterios —
  esfuerzo L, bloquea varias siguientes);
- **PSI-40/41** (facturación legal española + Verifactu — cumplimiento legal);
- **PSI-25** (portal del paciente — base para PSI-26/27);
- **PSI-29** (briefing pre-sesión — eficiencia inmediata, esfuerzo S-M).
