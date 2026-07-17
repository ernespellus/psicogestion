# Arquitectura — PsicoGestión

> **El cerebro del proyecto.** Este documento describe cómo está construida la aplicación
> y las reglas que NO se pueden romper al extenderla. Si solo puedes leer un documento
> antes de tocar código, que sea este.
>
> Documentos hermanos: [`DECISIONES.md`](./DECISIONES.md) (el porqué de cada elección)
> y [`MANUAL-EXTENSION.md`](./MANUAL-EXTENSION.md) (recetas paso a paso para añadir cosas).

---

## 1. Visión en una frase

Aplicación **offline-first** de gestión de clínica psicológica para un único profesional:
la UI lee y escribe SIEMPRE contra una caché local cifrada (`localDB`), y un motor de
sincronización propio replica los cambios a Supabase (PostgreSQL + RLS) cuando hay
sesión y conexión.

## 2. Diagrama de capas

```
┌─────────────────────────────────────────────────────────────┐
│  UI — React 19 (src/components/)                            │
│  Vistas: Dashboard, Pacientes, Agenda, Facturas, Informes,  │
│  Genograma, Evaluaciones. Solo presentación + orquestación. │
└──────────────┬──────────────────────────────┬───────────────┘
               │ lee/escribe (síncrono)       │ IA / notificaciones
               ▼                              ▼
┌──────────────────────────────┐  ┌──────────────────────────┐
│  localDB (src/utils/localDB) │  │  api.ts (fetch + JWT)    │
│  localStorage + outbox       │  │  → Express (server.ts)   │
│  Notas cifradas AES-GCM      │  │    /api/gemini/*         │
│  (src/utils/crypto.ts)       │  │    /api/notify/*         │
└──────────────┬───────────────┘  │    /api/retention/review │
               │ outbox / pull    └────────────┬─────────────┘
               ▼                               │ service key
┌──────────────────────────────┐               ▼
│  sync.ts (motor offline-1st) │  ┌──────────────────────────┐
│  flushOutbox() + pullAll()   │─▶│  Supabase (PostgreSQL)   │
│  mappers.ts camel↔snake      │  │  RLS por owner_id        │
└──────────────────────────────┘  │  Auth email/password     │
                                  └──────────────────────────┘
```

**Regla de oro del flujo de datos:** ningún componente de UI habla con Supabase
directamente para datos de negocio. Siempre `UI → localDB → outbox → sync → Supabase`.
Las únicas llamadas de red desde la UI son los endpoints `/api/*` del propio Express
(IA, notificaciones, retención), vía `src/lib/api.ts` que adjunta el JWT de Supabase.

## 3. Mapa de módulos (quién hace qué)

| Módulo | Responsabilidad | No debe hacer |
|---|---|---|
| `src/types.ts` | **Fuente de verdad** del modelo de datos (camelCase) | Lógica |
| `src/utils/localDB.ts` | Caché localStorage, CRUD por entidad, outbox, settings, auditoría | Red |
| `src/utils/crypto.ts` | AES-GCM (Web Crypto) para notas en caché local | Persistencia |
| `src/lib/sync.ts` | `flushOutbox()` (push) + `pullAll()` (merge last-write-wins), reintentos | Lógica de negocio |
| `src/lib/mappers.ts` | Conversión camelCase (app) ↔ snake_case (BD), centralizada | Otra cosa |
| `src/lib/api.ts` | fetch autenticado a `/api/*` | Llamar a Supabase datos |
| `src/lib/supabaseClient.ts` | Cliente Supabase del frontend (anon key) | Usar service key |
| `src/utils/*.ts` (billing, scheduling, clinicalNotes, evaluations, triage, dni, ics, protectedExport…) | **Lógica de negocio pura**, testeada con Vitest | Tocar DOM/UI |
| `src/components/` | Vistas React; los grandes se parten en subcarpetas (`patient-details/`, `report-generator/`) | Lógica de negocio compleja (extraer a `utils/`) |
| `server.ts` | Proxy IA (Gemini), notificaciones (Resend/Twilio), retención, scheduler de recordatorios, sirve Vite/dist | Guardar estado |
| `supabase/schema.sql` | Esquema, enums, RLS, `find_expired_records()` — migraciones idempotentes | — |

## 4. El motor de sincronización (la pieza más delicada)

- Cada mutación en `localDB` llama a `enqueue(table, "upsert"|"delete", id)` → outbox.
- `syncNow()` = `flushOutbox()` (empuja pendientes) + `pullAll()` (descarga y mezcla).
- `startSync()` arranca en `App.tsx` tras desbloquear la clave maestra: cada 30 s,
  al evento `online` y al recuperar foco. **No-op** sin credenciales/sesión.
- Conflictos: **last-write-wins** por `updated_at`. El pull **respeta ops pendientes
  del outbox** (no pisa cambios locales no subidos). Ops con >10 fallos se descartan.
- Los **IDs se generan en el cliente** (PKs `text`) — imprescindible para crear
  entidades sin conexión. Nunca cambiar a IDs autogenerados por la BD.
- Notas clínicas: viajan con columnas `iv`/`encrypted`; el servidor nunca las ve en claro
  en logs (sí en BD, cifradas en reposo por Supabase — ver DECISIONES.md #3).

## 5. Modelo de seguridad (capas)

1. **Gate 1 — sesión de nube**: `LoginView` (Supabase Auth). Sin Supabase configurado, se omite.
2. **Gate 2 — clave maestra**: `EncryptedDataGate` deriva clave AES-GCM que cifra las
   notas en la caché local. Rotación en `MasterKeyRotationModal`.
3. **RLS**: toda tabla tiene `owner_id = auth.uid()`; el anon key solo ve lo propio.
4. **Backend**: endpoints `/api/*` con `requireAuth` (verifica JWT de Supabase).
   `SUPABASE_SERVICE_KEY` y `GEMINI_API_KEY` viven SOLO en el servidor (sin prefijo `VITE_`).
5. **Exportaciones**: PDF/Excel siempre con contraseña `3 últimos dígitos DNI + iniciales`
   (`src/utils/protectedExport.ts`).

## 6. Invariantes de negocio (romper cualquiera = bug grave)

1. **Nunca se borra un paciente ni una nota**: baja lógica (`status='inactive'`) o
   anonimización. Retención mínima 5 años (Ley 41/2002), configurable hasta 25.
   `find_expired_records()` solo avisa, jamás borra.
2. **Notas clínicas = RGPD Art. 9**: nunca en logs, nunca en claro fuera de la sesión
   desbloqueada, cifradas en caché local.
3. **`notificationConsent` solo regula recordatorios** email/WhatsApp (sin él →
   `blocked_no_consent`). NO condiciona notas ni citas. `aiProcessingConsent` regula
   el envío a Gemini (sin él → `403 NO_AI_CONSENT`, se ofrece plantilla local).
4. **Agenda sin solapamientos** (`src/utils/scheduling.ts`).
5. **Facturación idempotente** por `appointmentId` (`src/utils/billing.ts`).
6. **La app funciona al 100% sin Supabase y sin conexión.** Toda feature nueva debe
   pasar la prueba: "¿funciona en modo avión con localStorage limpio de outbox?".

## 7. Plan de escalado (hacia dónde crecer)

El código actual es una arquitectura por capas técnica (`components/`, `lib/`, `utils/`).
Funciona bien hasta ~20-25 componentes. Cuando una vista + su lógica + sus tests superen
ese umbral, migrar **gradualmente** a módulos por dominio, sin big-bang:

```
src/
├── features/                  # ← destino gradual
│   ├── pacientes/             #    componente(s) + hooks + lógica del dominio
│   ├── agenda/
│   ├── facturacion/
│   ├── informes/
│   ├── evaluaciones/          #    (PSI-16…20 es buen candidato para estrenarlo)
│   └── genograma/
├── core/                      # ← lo transversal, estable
│   ├── db/       (localDB, crypto)
│   ├── sync/     (sync, mappers, supabaseClient)
│   └── api/      (api.ts)
├── components/                # solo UI compartida (modales, badges, calendario…)
└── types.ts                   # sigue siendo la fuente de verdad
```

Reglas de la migración: (a) una feature nueva nace ya en `features/`; (b) una feature
vieja se mueve solo cuando se toque a fondo; (c) `features/*` puede importar de `core/`
y `types.ts`, nunca de otra feature (si dos features comparten algo, sube a `core/` o `utils/`).

Otros umbrales de escalado:
- **localStorage → IndexedDB**: si la caché supera ~3-4 MB (muchos adjuntos/informes),
  migrar `localDB` a IndexedDB (p. ej. `idb`). La interfaz pública de `localDB` se
  mantiene; solo cambia el almacenamiento interno. Diseñado para eso: todo pasa por la clase.
- **Multi-profesional**: el modelo ya soporta N usuarios aislados por RLS; lo que falta
  sería UI de roles y compartición explícita — decisión de producto, no de arquitectura.
- **Server con estado** (colas, webhooks de Twilio/Resend): añadir tabla de jobs en
  Supabase antes que memoria del proceso — el server debe poder reiniciarse sin perder nada.

## 8. Calidad y verificación

- `npm run lint` = `tsc --noEmit` (typecheck estricto, cero errores siempre).
- Tests Vitest en `src/utils/*.test.ts` y `src/lib/mappers.test.ts` — la lógica de
  negocio pura SIEMPRE con test; la UI se verifica manualmente.
- Antes de dar por cerrado un ticket: typecheck + tests + prueba manual del flujo
  completo en modo local Y con sync activo.

---
*Actualizado: 2026-07-06. Si cambias la arquitectura, actualiza este documento y
registra el porqué en `DECISIONES.md` — el documento desactualizado es peor que ninguno.*
