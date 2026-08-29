# T-009 · CI, accesibilidad e i18n

**Rama**: `T-009a-i18n-y-contraste` y `T-009b-ci`

## Resumen

Dos entregas: andamiaje de i18n con catálogo en castellano y validador de contraste WCAG;
flujo de CI con verificador de accesibilidad automatizado en cada build.

## Contexto

Gestión clínica y facturación para consultas de psicología en España. Hay tres roles y
datos de salud. El verificador de accesibilidad (ADR-041) demuestra WCAG 2.2 AA en cada
build, no solo lo declara.

## Stack

Next.js 16 · React 19 · TypeScript estricto · Tailwind 4 · GitHub Actions

## Reglas de interfaz aplicables

- **ADR-040** · Sin librería de componentes.
- **ADR-041** · WCAG 2.2 AA, demostrado en cada build.
- **ADR-042** · Tema claro. Tokens en `app/globals.css`.
- **ADR-044** · Todo funciona desde 360 px.

## Entregas

### Entrega A · Andamiaje de i18n y validador de contraste

**Rama**: `T-009a-i18n-y-contraste` · **Alcance**: `lib/i18n/**`, `lib/contraste/**`,
`app/**`, `components/**`

**Tareas**:
- Catálogo `es` en `lib/i18n/` con acceso tipado (clave inexistente = error de
 compilación, no cadena vacía)
- Las cadenas de `/login`, `/pacientes` y el armazón se mueven al catálogo
- Sin selector de idioma (decisión 17: solo castellano en v1)
- Validador de contraste reutilizable en `lib/contraste/`: dado un par de colores, dice si
 cumple WCAG 2.2 AA y propone el tono más cercano que sí cumple

**Pruebas del validador**: pares que cumplen justo encima del umbral, que fallan justo
debajo, blanco sobre blanco, un par real de `app/globals.css`.

**Criterios de aceptación**:
- `npm test`, `npm run lint`, `npm run build` en verde
- Pedir clave inexistente del catálogo no compila (romper, error, revertir)
- Validador devuelve tono más cercano que sí cumple
- `grep` de texto visible fuera del catálogo en `app/` y `components/` = 0
- Manual: la aplicación se ve y usa exactamente igual que antes

---

### Entrega B · Flujo de CI y verificador de accesibilidad

**Rama**: `T-009b-ci` · **Alcance**: `.github/**`, `lib/contraste/**`,
`package.json`, `package-lock.json`

> **Bloqueada**: espera a T-003 (flujo ejecuta `npm run test:rls`).

**Tareas**:
- Flujo GitHub Actions que en cada push y PR: levanta Supabase, aplica migraciones,
 genera tipos, ejecuta `lint`, `build`, `test`, `test:rls`, comprobador de cobertura
 (T-004), verificador de huellas (T-005)
- Migraciones hacia delante: `db reset` desde cero y aplicación incremental
- Deriva de tipos: si `npm run tipos` produce cambios, el flujo falla
- Verificador de accesibilidad: contraste sobre cada superficie, foco visible, teclado
 completo, etiquetas de formulario asociadas, `prefers-reduced-motion`
- Elegir herramienta y justificarla en el informe. Anclarla de versión.

**Dependencias declaradas**: `@axe-core/cli`, `@axe-core/playwright`, `axe-core`,
`playwright`, `@playwright/test`, `pa11y`, `pa11y-ci`

**Criterios de aceptación**:
- Flujo pasa en verde sobre `main`, registra cada comprobación
- PR con RLS rota falla en `test:rls`
- PR con tabla sin 3 capas falla en comprobador de cobertura
- PR que edita `lib/supabase/tipos-bd.ts` a mano falla por deriva de tipos
- Bajar contraste de token por debajo de AA hace fallar el flujo (romper, rojo, revertir)

---

## Dependencias entre entregas

```
A → (independiente, se puede hacer ahora)
B → (bloqueada por T-003)
```

## Fuera de límites

- `supabase/` · Migraciones (otro carril)
- `lib/supabase/tipos-bd.ts` · Se genera, no se edita a mano
- `app/prototipo/` · Maqueta congelada
- `docs/` · Memoria del proyecto (se lee, no se escribe)
