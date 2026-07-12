# Estado vivo del proyecto — PsicoGestión

> **Bus de memoria entre agentes.** Leer SIEMPRE antes de tocar código; el
> `documentalista` lo actualiza al cerrar cada ticket. Backlog completo en
> `TICKETS.md`; plan ejecutable por ticket en `docs/PLAYBOOK-TICKETS.md`.

## Ticket en curso

- Ninguno. Fábrica multiagente recién montada (2026-07-12).

## Últimos cambios

- 2026-07-12 — `git init` + commit inicial; montado el sistema de fábrica
  (tickets/, docs/state.md, PLAN.md, constitución en CLAUDE.md).
- 2026-07-11 — PSI-18 (gráfica psicométrica + alerta deterioro) y PSI-19
  (evaluaciones vencidas/re-test) HECHOS.
- 2026-07-02 — PSI-16 y PSI-17 (módulo de evaluaciones + catálogo de
  instrumentos) HECHOS.

## Bloqueos / pendientes de acción externa

- PSI-2: prueba E2E de recordatorios con cuentas reales Resend/Twilio (requiere
  credenciales del usuario).
- Supabase: backups automáticos + DPA firmado (checklist RGPD de CLAUDE.md).

## Siguiente paso sugerido

- PSI-20 (`{{evaluaciones}}` en informes) — cierra el bloque de Evaluaciones,
  esfuerzo S. Después, elegir bloque según prioridad 🔴: PSI-21 (flujos de
  decisión clínica), PSI-40/41 (facturación legal + Verifactu), PSI-25 (portal
  paciente) o PSI-29 (briefing pre-sesión).
