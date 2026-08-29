# T-013 · Ficha del paciente, pestañas y pantalla de bloqueo

**Rama**: `T-013-ficha-paciente`

## Resumen

Pantalla de detalle del paciente con pestañas de navegación y pantalla de bloqueo por
inactividad. Usa las primitivas de T-007·A (`components/ui/pestanas.tsx`) y el andamiaje
i18n de T-009·A.

## Contexto

Gestión clínica y facturación para consultas de psicología en España. Hay tres roles
(administrador, profesional sanitario, técnico administrativo) y la pantalla de ficha del
paciente muestra datos de salud. La pantalla de bloqueo protege el acceso mientras el
profesional no está delante.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript estricto · Tailwind 4 · Supabase

## Reglas de interfaz aplicables

- **ADR-040** · Sin librería de componentes. Usar `components/ui/pestanas.tsx` de T-007·A.
- **ADR-041** · WCAG 2.2 AA.
- **ADR-042** · Tema claro. Tokens en `app/globals.css`.
- **ADR-044** · Todo funciona desde 360 px. 44 px de objetivo táctil.
- **ADR-047** · Nada parpadea.

## Dependencias de otros tickets

- **T-007·A** · Primitivas (pestañas, diálogo, etc.)
- **T-007·D** · Armazón con datos reales (selector de centro, rol)
- **T-009·A** · Andamiaje i18n (catálogo de cadenas)

> **Bloqueado**: espera a T-007·D y T-006.

## Pantallas

### Ficha del paciente

- Datos identificativos del paciente (nombre, apellidos, teléfono, email, fecha de nac.,
 CIP)
- Historial de sesiones
- Notas clínicas
- Documentación adjunta
- Facturación asociada

### Pestañas

Usar `components/ui/pestanas.tsx` de T-007·A. Cada pestaña carga sus datos de forma
independiente.

### Pantalla de bloqueo

Se activa tras X minutos de inactividad (configurable en Ajustes). Muestra un diálogo
modal con opción de desbloqueo mediante contraseña o生物识别. El contenido de la
pantalla anterior queda oscurecido y no accesible.

## Tareas

- [ ] Ficha del paciente con datos identificativos
- [ ] Sistema de pestañas con `components/ui/pestanas.tsx`
- [ ] Contenido de cada pestaña cargado independientemente
- [ ] Pantalla de bloqueo con diálogo modal
- [ ] Oscurecimiento del contenido mientras está bloqueado
- [ ] Desbloqueo con contraseña
- [ ] Tiempo de inactividad configurable

## Criterios de aceptación

- [ ] **Automático** — `npm test`, `npm run lint`, `npm run build` en verde
- [ ] **Automático** — todas las pestañas accesibles por teclado
- [ ] **Manual** — a 360 px, la ficha y las pestañas funcionan enteras
- [ ] **Manual** — la pantalla de bloqueo oscurece y protege el contenido
- [ ] **Manual** — el desbloqueo con contraseña funciona

## Fuera de límites

- `supabase/` · Migraciones y tipos generados (otro carril)
- `app/prototipo/` · Maqueta congelada
- `docs/` · Memoria del proyecto (se lee, no se escribe)
