# T-007 · Armazón, tokens y primitivas

**Rama**: múltiples (T-007a-primitivas, T-007b-piezas, T-007c-cache-y-formularios, T-007d-armazon-datos)

## Resumen

Escritura del armazón de navegación, los tokens de diseño y las seis primitivas accesibles
de `components/ui/`. Es la factura del ADR-040 y el fundamento sobre el que se construyen
después T-012, T-013 y T-014.

## Contexto

Gestión clínica y facturación para consultas de psicología en España. Hay tres roles
(administrador, profesional sanitario, técnico administrativo) y no ven lo mismo. El
prototipo visual está dibujado sin roles y enseña de más en trece sitios concretos.

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript estricto · Tailwind 4 ·
Supabase (Postgres 17) · Zod 4 · react-hook-form · Vitest 4 + jsdom + Testing Library.

## Reglas de interfaz aplicables

- **ADR-040** · Sin librería de componentes. Las primitivas se escriben una sola vez en
 `components/ui/` y nunca dentro de la pantalla que las necesitó.
- **ADR-041** · WCAG 2.2 AA, demostrado, no declarado.
- **ADR-042** · Tema claro. Ningún componente escribe un color literal.
- **ADR-044** · Todo funciona desde 360 px. 44 px de objetivo táctil.
- **ADR-047** · Nada parpadea. Si algo reclama atención, late (ciclo ~2 s).
- **ADR-050** · Los módulos de navegación se reducen de siete a cuatro: Agenda,
 Pacientes, Facturación, Ajustes.

## Entregas

### Entrega A · Seis primitivas accesibles

**Rama**: `T-007a-primitivas` · **Alcance**: `components/ui/**`, `app/globals.css`

Escribir seis piezas con comportamiento, a mano, en `components/ui/`:

| Fichero | Qué es | Patrón |
|---|---|---|
| `dialogo.tsx` | Diálogo modal | trampa de foco, Escape, clic fuera |
| `menu.tsx` | Menú de acciones | `tabindex` móvil, flechas, Escape |
| `pestanas.tsx` | Pestañas | `tabindex` móvil, flechas, `aria-controls` |
| `desplegable.tsx` | Desplegable de selección | `aria-expanded`, teclado completo |
| `emergente.tsx` | Emergente contextual | anclado, Escape, clic fuera |
| `casilla.tsx` | Casilla de verificación | estado indeterminado incluido |

**Comprobación por primitiva** (toda debe cumplir):
- Trampa de foco mientras está abierta + devolución al disparador
- `tabindex` móvil donde el patrón lo pida
- `role`, `aria-expanded` y `aria-controls` correctos
- Cierre con Escape y con clic fuera
- Anuncio al lector de pantalla
- Objetivo táctil 44 px y funcionamiento a 360 px
- Nada parpadea (ADR-047)

**Criterios de aceptación**:
- `npm test`, `npm run lint`, `npm run build` en verde
- 6 pruebas de teclado (abrir → tabular → cerrar con Escape → foco vuelve)
- Quitar la devolución del foco hace fallar la prueba (romper, rojo, revertir)
- `grep` de colores literales en `components/` = 0
- Manual: 360 px + prefers-reduced-motion

---

### Entrega B · Piezas de pintura y estados

**Rama**: `T-007b-piezas` · **Alcance**: `components/ui/**`, `app/globals.css`

Piezas del vocabulario sin comportamiento: `div` con texto.

**Piezas requeridas**: tarjeta, métrica, píldora de estado (3 variantes: success/info/warning),
fila con avatar, barra de progreso, franja de color, encabezado de módulo, panel lateral,
estado vacío.

**Estados**: carga, vacío, error — el prototipo solo dibuja el caso feliz.

**Criterios de aceptación**:
- `npm test`, `npm run lint`, `npm run build` en verde
- `grep` de colores literales en `components/` = 0
- La píldora no admite más de 3 variantes (el tipo lo impide)
- Manual: 360 px y对照 `/prototipo`

> **Bloqueada**: necesita A (reutiliza sus tokens).

---

### Entrega C · `cacheComponents`, formularios y los cuatro módulos

**Rama**: `T-007c-cache-y-formularios` · **Alcance**: `next.config.ts`, `app/**`,
`components/armazon/**`, `components/ui/**`, `lib/formularios.ts`

**Tareas**:
- `cacheComponents: true` en raíz de `next.config.ts` (no bajo `experimental`)
- `<Suspense>` por bloque de datos, no por página; error boundary por bloque
- Ningún dato de paciente/usuario/rol dentro de `use cache`
- `react-hook-form` integrado con esquemas Zod compartidos (`/login`, `/pacientes`)
- `modulos.ts` pasa de 7 a 4 módulos (ADR-050): Agenda, Pacientes, Facturación, Ajustes
- `app/page.tsx` redirige a `/agenda`
- Sin búsqueda global, campana, «más opciones» ni banda de aviso (sin dato detrás)

**Criterios de aceptación**:
- `npm test`, `npm run lint`, `npm run build` en verde, sin avisos `blocking-prerender-*`
- No existe `use cache` con datos de paciente/usuario/rol ni `use cache: private`
- Ninguna página envuelve todo en un solo `<Suspense>`
- `modulos.ts` tiene 4 entradas, sin `Inicio`/`Clinica`/`Usuarios`
- `app/page.tsx` redirige a `/agenda`
- Manual: 360 px y formularios funcionan igual que antes

> **Puede empezar en paralelo con B**.

---

### Entrega D · Armazón con datos reales

**Rama**: `T-007d-armazon-datos` · **Alcance**: `components/armazon/**`,
`components/ui/**`, `app/(app)/**`

**Tareas**:
- Selector de centro en la barra lateral (centros reales, no organización)
- Si un solo centro → no se pinta el selector
- Rótulo de rol desde `perfiles.rol`, no desde literal

**Criterios de aceptación**:
- `npm test`, `npm run lint`, `npm run build` en verde
- Manual: 3 roles enseñan exactamente lo que la matriz concede
- Manual: selector no aparece con 1 centro, aparece y funciona con 2+
- Manual: 360 px

> **Bloqueada**: espera a T-002 (pertenencia multi-centro, ADR-051).

---

## Dependencias externas

Ninguna. Los tipos de Supabase se generan, no se escriben.

## Fuera de límites

- `supabase/`, `lib/supabase/` · Migraciones y tipos generados (otro carril)
- `lib/identidad/`, `lib/fechas/`, `lib/agenda/` · Funciones puras (otro carril)
- `app/prototipo/` · Maqueta congelada (referencia, no se toca)
- `docs/` · Memoria del proyecto (se lee, no se escribe)

## Orden de entrega

```
A → B, C (en paralelo)
A+B+C+D completan el ticket
```

T-007·A va primero y no se discute. Si A sale mal, sale mal siete veces.
