# Registro de decisiones de arquitectura (ADR) — PsicoGestión

> **El alma del proyecto.** Aquí vive el *porqué* de cada decisión importante, con sus
> alternativas descartadas. Antes de "mejorar" algo que parece raro, busca aquí: casi
> siempre hay una razón (normalmente RGPD u offline-first). Si tomas una decisión nueva
> que condicione el futuro, añade una entrada — 10 líneas bastan.

Formato: **Contexto → Decisión → Alternativas descartadas → Consecuencias.**

---

## ADR-1 · Offline-first con caché local + sync propio (2026-06)

- **Contexto:** consulta individual; la app debe funcionar en sesión aunque no haya
  internet o Supabase esté caído. Los datos son sensibles y el profesional no puede
  quedarse sin acceso a su agenda/notas.
- **Decisión:** la UI opera solo contra `localDB` (localStorage); un motor propio
  (`sync.ts`, outbox + pull-merge last-write-wins) replica a Supabase.
- **Descartado:** (a) app 100% online contra Supabase — inaceptable sin conexión;
  (b) librerías de sync (RxDB, WatermelonDB, PowerSync) — dependencia pesada para un
  solo usuario sin conflictos reales entre dispositivos concurrentes.
- **Consecuencias:** IDs generados en cliente (PK `text`); conflictos resueltos por
  `updated_at` (aceptable: un solo usuario); el motor de sync es código propio a mantener.

## ADR-2 · Un solo proceso Express que sirve API + frontend (2026-06)

- **Contexto:** despliegue lo más simple posible para un usuario no-DevOps.
- **Decisión:** `server.ts` único: proxy IA, notificaciones, retención, scheduler de
  recordatorios y servir Vite (dev) o `dist/` (prod). `npm run dev` levanta todo.
- **Descartado:** frontend estático + serverless functions — más piezas que operar.
- **Consecuencias:** el server debe seguir siendo *stateless* (si se reinicia no se
  pierde nada); cualquier trabajo programado debe ser idempotente (p. ej. `reminder_sent`).

## ADR-3 · Cifrado en reposo de Supabase + RLS, NO end-to-end (2026-06)

- **Contexto:** RGPD Art. 9 (datos de salud). Se valoró E2E completo.
- **Decisión:** confiar en cifrado en reposo de Supabase + RLS por `owner_id`, firmando
  DPA. Además, las notas se cifran con AES-GCM **en la caché local del navegador**
  (clave maestra del usuario) y viajan con `iv`/`encrypted`.
- **Descartado:** E2E puro — impediría funcionalidades de servidor (retención, informes
  IA) y una clave perdida = historia clínica perdida, riesgo legal peor que el mitigado.
- **Consecuencias:** el servidor puede leer datos (necesario para IA con consentimiento);
  el punto crítico es que las notas NUNCA aparezcan en logs.

## ADR-4 · IDs de texto generados en el cliente (2026-06)

- **Contexto:** crear pacientes/citas/notas sin conexión exige IDs sin ida a la BD.
- **Decisión:** PKs `text` generadas en cliente; la BD nunca autogenera IDs de negocio.
- **Consecuencias:** upserts idempotentes triviales; nunca introducir `serial`/`uuid
  default` en tablas sincronizadas.

## ADR-5 · Sin borrado físico: baja lógica + anonimización (2026-06)

- **Contexto:** Ley 41/2002 obliga a conservar historia clínica ≥5 años (hasta 25 según
  CCAA); el "derecho al olvido" RGPD cede ante esa obligación legal.
- **Decisión:** `status='inactive'` reversible, anonimización (borra PII, conserva
  historial clínico) y `find_expired_records()` que solo AVISA.
- **Descartado:** botón de borrado definitivo — riesgo legal y de pérdida accidental.
- **Consecuencias:** el volumen de datos solo crece (ver umbral IndexedDB en
  ARQUITECTURA.md §7); la anonimización es irreversible y debe pedir doble confirmación.

## ADR-6 · Consentimientos separados por finalidad (2026-06)

- **Contexto:** RGPD exige consentimiento por finalidad; la asistencia sanitaria en sí
  NO requiere consentimiento (base legal Art. 9.2.h).
- **Decisión:** `notificationConsent` (recordatorios email/WhatsApp) y
  `aiProcessingConsent` (envío a Gemini) independientes; ninguno bloquea la atención
  clínica (notas, citas, facturas funcionan sin ellos).
- **Consecuencias:** cada canal nuevo (SMS, portal del paciente…) necesita SU campo de
  consentimiento con fecha; jamás un checkbox "acepto todo".

## ADR-7 · Contraseña de exportaciones = 3 últimos dígitos DNI + iniciales (2026-06)

- **Contexto:** entregar ficha/informe al paciente (derecho de acceso) sin canal seguro
  garantizado; hace falta protección simple que el paciente pueda recordar.
- **Decisión:** todo PDF/Excel con datos de paciente se cifra con contraseña derivable
  por el propio paciente (ej. `019SMR`), centralizado en `protectedExport.ts`.
- **Descartado:** contraseñas aleatorias — habría que transmitirlas por otro canal.
- **Consecuencias:** protección contra apertura casual, no contra ataque dirigido; si un
  paciente no tiene DNI registrado, la export debe pedirlo antes de generar.

## ADR-8 · Lógica de negocio en módulos puros de `utils/` con tests (2026-06)

- **Contexto:** los componentes React crecían >2000 líneas y la lógica era intesteable.
- **Decisión:** toda regla de negocio (solapamientos, facturación, retención de notas,
  DNI, evaluaciones) vive en funciones puras en `src/utils/` con test Vitest al lado;
  los componentes solo orquestan.
- **Consecuencias:** es el criterio de revisión nº 1: si un PR mete lógica con `if`s de
  negocio dentro de un `.tsx` grande, se extrae antes de mergear.

## ADR-9 · Gemini solo vía backend, nunca desde el navegador (2026-06)

- **Contexto:** la API key de Gemini no puede exponerse; además hay que auditar y
  validar consentimiento antes de enviar datos de salud a un tercero.
- **Decisión:** el frontend llama a `/api/gemini/*` (JWT `requireAuth`); el server valida
  `aiConsent` y llama a Gemini con `GEMINI_API_KEY`.
- **Consecuencias:** cualquier proveedor de IA futuro sigue el mismo patrón (proxy +
  consentimiento + auditoría). Nunca `VITE_` para claves de IA.

## ADR-10 · El sistema sugiere, el clínico decide (2026-07)

- **Contexto:** el bloque de apoyo a la decisión clínica (PSI-21→23, 46, 47) introduce
  recomendaciones — deterministas e IA — sobre datos de salud. Riesgo: que el software
  parezca prescribir o que la IA invente fuentes.
- **Decisión:** toda recomendación se presenta como apoyo, con su fuente citada y
  presente literalmente en `knowledge/`; se audita qué se sugirió y qué se
  aceptó/descartó. Las reglas de seguridad (banderas rojas: PHQ-9 ítem 9, EAT-26/SCOFF,
  CTS-2) son **deterministas y locales** (PSI-21); la IA solo puede *añadir* avisos,
  nunca es la única vía de detección de riesgo.
- **Descartado:** recomendaciones sin fuente o generadas libremente por el modelo —
  regla anti-alucinación: fuera de `knowledge/`, la respuesta es "excede mi base
  documentada".
- **Consecuencias:** las banderas rojas funcionan sin consentimiento IA y sin conexión;
  cada sugerencia registra la versión de `knowledge/` con la que se generó (PSI-46).

## ADR-11 · El recorrido de un flujo de decisión se guarda como `PastEvaluation` (2026-07)

- **Contexto:** PSI-21 dejaba abierto si el resumen del recorrido (pasos, respuestas,
  recomendación + fuente) se guarda como evaluación o como nota de sesión.
- **Decisión:** se guarda como `PastEvaluation` "pasada" con un campo opcional
  `flowRun` (id y versión del flujo, pasos+respuestas, recomendación y fuente); si el
  recorrido usó instrumentos, sus puntuaciones van además en `results` (PSI-17).
- **Descartado:** nota de sesión — las notas van cifradas en la caché local y el
  recorrido quedaría fuera de `{{evaluaciones}}` (PSI-20) y de la validación de
  diagnósticos.
- **Consecuencias:** disponible para informes y gráficas sin plumbing extra;
  `past_evaluations` es jsonb → sin migración SQL.

## ADR-12 · Facturas rectificativas por sustitución; la original queda inmutable (2026-07)

- **Contexto:** PSI-40 exige corregir facturas emitidas sin editarlas. El RD 1619/2012
  admite rectificar "por sustitución" o "por diferencias" (importes en negativo).
- **Decisión:** **por sustitución** — la rectificativa (serie `R-`) contiene los datos
  e importes correctos completos, referencia a la original (`rectifies`) y motivo
  obligatorio; la original se marca `rectifiedBy`, sigue siendo inmutable y **se
  excluye de los totales**.
- **Descartado:** por diferencias — importes en negativo confunden a un usuario
  no-contable y complican todas las agregaciones (PSI-42/44).
- **Consecuencias:** los agregados financieros deben excluir originales rectificadas;
  una factura solo puede tener una rectificativa vigente (rectificar una rectificativa
  encadena, no bifurca).

## ADR-13 · Compartición con terceros: consentimiento por tercero + extender `LinkedContact` (2026-07)

- **Contexto:** PSI-28 dejaba abiertas dos decisiones: entidad nueva vs. extender la
  existente, y granularidad del consentimiento de compartición.
- **Decisión:** (a) se **extiende `LinkedContact`** con `role`/`email`/`phone` en vez
  de crear una entidad paralela; (b) el consentimiento de compartición es **por tercero
  concreto** (campo con fecha ligado a ese contacto), no genérico por finalidad.
- **Descartado:** consentimiento único "compartir con profesionales" — demasiado amplio
  para datos Art. 9; entidad `LinkedProfessional` paralela — duplicaría modelo y sync.
- **Consecuencias:** cada derivación valida el consentimiento del destinatario concreto;
  revocar afecta solo a ese tercero. Coherente con ADR-6 (consentimiento por finalidad).

## ADR-14 · Paquete de gestoría protegido con contraseña del profesional (2026-07)

- **Contexto:** PSI-44 excluye ADR-7 (el destinatario es el gestor, no el paciente),
  pero el paquete trimestral lleva datos fiscales.
- **Decisión:** contraseña propia del profesional definida en ajustes, aplicada al
  **Excel del libro** (`xlsx-populate` ya lo soporta); el ZIP en sí no se cifra — los
  PDF de factura no llevan datos clínicos.
- **Descartado:** ZIP cifrado — `fflate` no cifra y añadir una librería de ZIP con AES
  no compensa para este contenido.
- **Consecuencias:** la protección principal sigue siendo la **minimización** del
  contenido (solo nombre/NIF de facturación, nada clínico) — test/inspección obligada.

## ADR-15 · Panel de hipótesis: porcentaje determinista; la IA nunca genera el número (2026-07)

- **Contexto:** el usuario quiere un panel de "Hipótesis activas" en tiempo real con
  porcentaje por hipótesis (p. ej. "Depresión Mayor 60%"), estilo sistema híbrido
  determinismo + ML. Un LLM no da probabilidades calibradas: mostrar un % generado por
  el modelo transmite un rigor que no existe (pseudo-precisión sobre datos de salud).
- **Decisión:** el porcentaje lo calcula el **motor determinista de PSI-21** con una
  función pura de fórmula fija — `hypothesisScore(criteriosCumplidos,
  severidadPsicométrica) → %` — reproducible, auditada y con tests. La IA (PSI-22) solo
  añade etiquetas cualitativas ("apoyada / a explorar / falta evaluar") y puede proponer
  hipótesis o anomalías, nunca números. El mismo dato produce siempre el mismo %.
- **Descartado:** (a) porcentajes generados por el LLM — no calibrados, no
  reproducibles; (b) clasificador propio (Random Forest o similar) entrenado con
  evaluaciones previas — app de usuario único sin volumen para entrenar, y usar datos
  de pacientes como training set es inviable con RGPD Art. 9; el "conocimiento de miles
  de casos" ya está en las guías que alimentan `knowledge/`, y el aprendizaje del
  sistema es el bucle de curación (PSI-46), no reentrenamiento; (c) definiciones de
  flujos en JSONB de Supabase — rompe offline-first y el versionado con review; los
  flujos viven en `knowledge/` compilado (ver nota del bloque en `TICKETS.md`) y
  Supabase solo guarda recorridos ejecutados (ADR-11).
- **Consecuencias:** la fórmula del score es un contrato: cambiarla exige test de
  regresión y anotación de versión (los `flowRun` guardados registran con qué versión
  se calculó). El % funciona sin IA, sin conexión y sin consentimiento.

## ADR-16 · Triaje de motivo de consulta: híbrido local + IA sobre campo dedicado, nunca las notas (2026-07)

- **Contexto:** PSI-48 necesita mapear texto libre ("le cuesta levantarse y llora por
  las noches") a síntomas estructurados para precargar flujos de PSI-21, pero PSI-22
  prohíbe enviar texto de notas clínicas a la IA.
- **Decisión:** híbrido — (a) **base local siempre**: diccionario síntoma→sinónimos en
  `knowledge/` con matching determinista, sin IA ni conexión; (b) **mejora opcional con
  IA**: solo con `aiProcessingConsent`, y solo sobre el campo dedicado "motivo de
  consulta" (que el profesional escribe sabiendo su destino), nunca sobre las notas.
  La salida IA se mapea al mismo diccionario (anti-alucinación); el clínico confirma
  los síntomas detectados antes de que precarguen nada.
- **Descartado:** solo-IA (no funciona offline ni sin consentimiento, contra el patrón
  de toda la app); NLP sobre las notas de sesión (regla dura de PSI-22, categoría
  especial Art. 9).
- **Consecuencias:** el diccionario local marca el techo de vocabulario del triaje —
  crece vía `knowledge/` y el bucle PSI-46; la extracción IA nunca introduce síntomas
  fuera del diccionario (test).

## ADR-17 · Numeración de facturas con prefijo de serie `F-`/`R-` (2026-07)

- **Contexto:** PSI-40 exige numeración correlativa de facturas sin huecos por serie y
  año. El formato existente es `F-<año>-<secuencial>` (p. ej. `F-2026-001`); se
  consideró simplificar a `<año>-<secuencial>` a secas.
- **Decisión:** **conservar el prefijo de serie** — `F-` para facturas estándar, `R-`
  para rectificativas. La razón: preservar la correlatividad con facturas ya emitidas
  sin romper la trampa del ticket ("NO renumerar facturas existentes"). El código ya
  usa `F-2026-001`, y migrando a `2026-001` se perdería la continuidad.
- **Descartado:** formato numérico puro (`2026-001`) — complica la retrocompatibilidad
  con facturas preexistentes y viola el principio de no-renumeración.
- **Consecuencias:** todas las facturas nuevas continúan con serie `F-` (visible en
  agregados, no es confuso); rectificativas siempre en serie `R-`, claramente
  diferenciadas. La correlatividad local (sin huecos) es garantizada por
  `nextInvoiceNumber(invoices, series, year)` con tests.

---

## ADR-18 · Score de hipótesis v2 (severidad por instrumento declarado) y `cie11Code` como datos (2026-07)

- **Contexto:** el subapartado "Evaluación" de la ficha exige diagnóstico diferencial
  real: los flujos pasan de 1 a varias hipótesis y ganan cribado cruzado (GAD-7 dentro
  del flujo de depresión y viceversa). El score v1 tomaba la severidad del **primer**
  instrumento respondido del recorrido — con dos instrumentos, la hipótesis ansiosa
  puntuaría con severidad del PHQ-9. Además, cerrar la evaluación debía poder proponer
  un diagnóstico CIE-11 sin que el código saliera "de la nada".
- **Decisión:** (1) `HYPOTHESIS_SCORE_VERSION = "v2"`: la **fórmula es idéntica a v1**
  (`round(100·(0.6·fracCrit + 0.4·severityNorm))`); cambia solo la selección del
  `severityNorm` — cada hipótesis con `instrument` declarado en su yaml usa la
  severidad de SU instrumento; sin declarar, comportamiento v1 (primer instrumento).
  Los `FlowRun` guardados conservan su `scoreVersion` y **nunca se recalculan**.
  (2) Las hipótesis pueden declarar `cie11Code` en `knowledge/flows/*.flow.md`,
  **validado en compilación** contra el catálogo `src/utils/cie11.ts` (ADR-10: el
  build falla si el código no existe). El clínico siempre confirma o cambia el código
  propuesto — el registro nunca es automático.
- **Descartado:** recalcular scores antiguos al agregar hipótesis por paciente (rompe
  la reproducibilidad ADR-15); mapear hipótesis→CIE-11 en código TS (violaría la regla
  de que el contenido clínico vive en `knowledge/` con fuente); dejar v1 y promediar
  severidades (mezcla constructos de instrumentos distintos).
- **Consecuencias:** test de regresión v1→v2 en `decisionFlows.test.ts` (recorridos
  mono-instrumento → mismo score). El panel agregado del paciente muestra la
  `scoreVersion` de cada recorrido. Añadido 6B43 (trastorno de adaptación) al catálogo
  CIE-11 curado para soportar el diferencial.

---

## Decisiones PENDIENTES del usuario (no implementar el ticket sin resolverlas)

- **PSI-41 · Modalidad Verifactu:** (a) sistema que cumple requisitos sin envío a AEAT,
  (b) modalidad VERI*FACTU con remisión, o (c) delegar la emisión en un servicio
  certificado de terceros. Depende de coste y de la interpretación del gestor;
  **confirmar calendario vigente en la web de AEAT antes de decidir**. Recomendación
  técnica provisional: (a) como punto de partida, reevaluando (c) si la carga de
  certificación crece.
- **PSI-22 · Fase C (supervisión de sesión con relato libre):** (a) campo "relato para
  supervisión" escrito ya anonimizado por el profesional, con aviso + validación
  heurística de PII antes de enviar, o (b) ese flujo queda fuera de la app (skill
  `psico-supervisor` en Claude Code). Recomendación: **(b)** mientras no haya demanda
  real dentro de la app — cero riesgo RGPD añadido. Las fases A y B no dependen de esto.

---

### Plantilla para nuevas entradas

```markdown
## ADR-N · Título corto (AAAA-MM)
- **Contexto:** qué problema había y qué restricciones (RGPD, offline, un solo usuario…).
- **Decisión:** qué se eligió, en una o dos frases.
- **Descartado:** alternativas consideradas y por qué no.
- **Consecuencias:** qué queda condicionado a futuro (bueno y malo).
```
