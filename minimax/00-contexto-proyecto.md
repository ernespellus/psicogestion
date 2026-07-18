# Contexto del proyecto — PsicoGestión (leer SIEMPRE antes de cualquier ticket)

> Este fichero es el contexto autocontenido para agentes externos (MiniMax u otros)
> que ejecuten tickets de la carpeta `minimax/`. No asumas nada que no esté aquí o
> en los ficheros del repo que se citan: **verifica leyendo el código real**.

## Qué es

Aplicación web de gestión de clínica para UN psicólogo general sanitario en práctica
individual (usuario único). Gestiona pacientes, agenda, notas clínicas, evaluaciones
psicométricas, genogramas, informes con IA y facturación. Son **datos de salud**:
cumplimiento RGPD obligatorio (las notas clínicas son categoría especial, Art. 9).

**Arquitectura offline-first**: la app funciona 100% en local (caché en localStorage,
notas cifradas con AES-GCM) y sincroniza con Supabase (PostgreSQL + RLS) cuando hay
sesión y conexión. Sin Supabase configurado, todo sigue funcionando solo en local.

## Stack

- **Frontend**: React 19 + Vite 6 + Tailwind CSS 4 + TypeScript.
- **Backend**: Node.js + Express 4 en `server.ts` (un único proceso: API + Vite/estáticos).
- **BD**: PostgreSQL (Supabase) con Row Level Security; esquema en `supabase/schema.sql`.
- **Sync**: motor propio en `src/lib/sync.ts` (outbox push + pull-merge, last-write-wins).
- **IA**: Google Gemini (`@google/genai`, `gemini-2.5-flash`) SOLO vía backend autenticado.
- **PDF/Excel**: jsPDF + html2canvas / xlsx-populate, siempre protegidos por contraseña.
- **Tests**: Vitest (`npm test`). Typecheck: `npm run lint` (tsc --noEmit).

## Mapa del repo

```
server.ts                  # Express: endpoints /api/* (IA, portal, retención) + scheduler recordatorios
src/types.ts               # FUENTE DE VERDAD de los tipos del dominio
src/components/            # Vistas (Dashboard, PatientDetailsPage, ProfessionalAgenda, …)
src/features/              # Módulos por dominio (evaluaciones/…)
src/lib/                   # supabaseClient, mappers (camelCase↔snake_case), sync, api
src/utils/                 # localDB (caché+outbox), crypto, scheduling, billing, logSafety, …
src/generated/             # Código compilado desde knowledge/ (NO editar a mano)
knowledge/                 # Contenido clínico fuente (se compila con scripts/compile-knowledge.ts)
supabase/schema.sql        # Tablas, enums, RLS, constraints (ejecutar en Supabase)
docs/ARQUITECTURA.md       # Capas, flujo de datos, invariantes
docs/DECISIONES.md         # ADRs: no contradecir ninguno sin nueva entrada
docs/state.md              # Estado vivo: leer antes de tocar código, actualizar al terminar
TICKETS.md                 # Backlog completo con especificaciones
```

## Reglas de negocio innegociables

1. **Nunca borrar datos de pacientes**: baja lógica (`status='inactive'`) o anonimización.
   La retención (5–25 años) solo AVISA, jamás borra.
2. **Notas clínicas = RGPD Art. 9**: jamás en logs, mensajes de error, commits ni salidas
   de agentes en claro. Existe un test-lint (`src/utils/logSafety.test.ts`) que escanea
   `server.ts` y `src/**` y FALLA si logueas cuerpos clínicos o errores desnudos.
3. **Cálculos deterministas** (correcciones psicométricas, facturación, fechas) SIEMPRE
   en código (`src/utils/`), nunca los hace un LLM.
4. **Toda exportación** con datos de paciente sale protegida con contraseña
   (3 últimos dígitos del DNI + iniciales en mayúsculas).
5. **IA externa** (Gemini) solo con `aiProcessingConsent` del paciente y vía backend
   autenticado (`requireAuth`). El consentimiento de notificaciones (`notificationConsent`)
   solo regula email/WhatsApp, no bloquea notas.
6. **Offline-first**: la UI lee/escribe SIEMPRE contra `localDB`; cada mutación se encola
   en el outbox y `sync.ts` la empuja a Supabase. No introduzcas escrituras directas a
   Supabase desde la UI ni endpoints que rompan el modo local.
7. Los IDs se generan en el cliente (PKs `text`), cada tabla tiene `owner_id` + RLS.

## Convenciones

- TypeScript estricto; componentes `PascalCase`, funciones `camelCase`, columnas BD `snake_case`
  (conversión centralizada en `src/lib/mappers.ts` — si añades columnas, actualiza mapper y test).
- Endpoints: `/api/...`; errores HTTP como `{ error: string, code: string }`.
- Fechas ISO 8601 en datos; formatear solo en frontend (`toLocaleDateString("es-ES")`).
- Errores en logs: usar `redactError` de `src/utils/logSafety.ts`, nunca el objeto entero.

## Flujo de trabajo exigido por ticket

1. Lee `docs/state.md` y la especificación completa del ticket (en el propio prompt).
2. Verifica leyendo el código real ANTES de afirmar nada (tipos en `src/types.ts`,
   esquema en `supabase/schema.sql`, patrones gemelos citados en el ticket).
3. El ticket es el contrato: nada fuera de su alcance; lo descubierto de más se anota
   en `docs/state.md`, no se implementa.
4. Nada está "hecho" sin evidencia: criterios de aceptación cumplidos +
   `npm run lint` + `npm test` + `npm run build` en verde.
5. Al terminar: actualiza `docs/state.md` (entrada fechada), marca el ticket y commitea
   con mensaje `PSI-NN: <resumen>`.
6. **Para y pregunta al usuario** si necesitas credenciales/servicios externos, si el
   ticket contradice `docs/DECISIONES.md`, o ante acciones destructivas o con coste.

## Comandos

```bash
npm install     # dependencias
npm run dev     # Express + Vite en http://localhost:3000
npm run lint    # typecheck (tsc --noEmit)
npm test        # Vitest (295+ tests, deben quedar en verde)
npm run build   # build de producción (vite + esbuild del server)
```
