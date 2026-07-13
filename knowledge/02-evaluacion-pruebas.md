# Flujo 2 — Selección e interpretación de pruebas

Regla: los instrumentos apoyan la formulación, no la sustituyen. Batería mínima suficiente (2-4 instrumentos), no barrido indiscriminado. Solo recomendar instrumentos de esta lista; si el área no está cubierta: "instrumento no disponible en mi base — verificar en el catálogo del COP/TEA".

## Cribado general (adultos)

| Instrumento | Mide | Ítems | Corte orientativo | Acceso | Adaptación española |
|---|---|---|---|---|---|
| PHQ-9 | Depresión | 9 | ≥10 moderada; ítem 9 >0 → evaluar riesgo | Libre | Diez-Quevedo et al. (2001) |
| GAD-7 | Ansiedad generalizada | 7 | ≥10 moderada | Libre | García-Campayo et al. (2010) |
| BDI-II | Depresión (gravedad) | 21 | 14-19 leve; 20-28 moderada; ≥29 grave | Pearson (comercial) | Sanz et al. (2003) |
| BAI | Ansiedad (gravedad) | 21 | 8-15 leve; 16-25 moderada; ≥26 grave | Pearson | Sanz & Navarro (2003) |
| STAI | Ansiedad estado/rasgo | 40 | Interpretar por percentiles del baremo | TEA | Spielberger et al., adapt. TEA (2011) |
| DASS-21 | Depresión/ansiedad/estrés | 21 | Subescalas ×2, cortes por manual | Libre | Bados et al. (2005) |
| WHODAS 2.0 / WSAS | Discapacidad funcional | 12/5 | Cambio funcional pre-post | Libre | OMS; WSAS: Mundt et al. (2002) |
| C-SSRS | Riesgo suicida | Entrevista | Cualquier ideación con plan/intención → acción inmediata | Libre (con registro) | Al-Halabí et al. (2016) |

## Específicos por problema (adultos)

| Área | Instrumento | Corte/uso | Acceso | Adaptación |
|---|---|---|---|---|
| Pánico | PDSS | ≥8 sugiere TP clínico; sensible al cambio | Libre | — (verificar baremo español) |
| Agorafobia/evitación | Inventario de Agorafobia (IA) | Perfil de evitación | Publicado | Echeburúa et al. (1992) |
| Ansiedad social | LSAS | ≥30 probable TAS; ≥60 generalizada | Libre | Bobes et al. (1999) |
| Preocupación (TAG) | PSWQ | ≥60 patológica | Libre | Sandín et al. (2009) |
| Obsesiones | Y-BOCS | 8-15 leve; 16-23 moderado; ≥24 grave | Libre (entrevista) | Vega-Dienstmaier et al. / verificar versión |
| Obsesiones (autoinforme) | OCI-R | ≥21 sugiere TOC | Libre | Fullana et al. (2005) |
| Trauma | PCL-5 | ≥33 probable TEPT | Libre | — (uso extendido; verificar baremo) |
| Insomnio | ISI | 8-14 subclínico; 15-21 moderado; ≥22 grave | Libre | Fernandez-Mendoza et al. (2012) |
| Salud/hipocondría | SHAI | Mayor puntuación = mayor ansiedad por salud | Libre | Arnáez et al. (2019) |
| Alcohol | AUDIT | ≥8 consumo de riesgo | Libre | Rubio et al. (1998) |
| TCA cribado | EAT-26 / SCOFF | EAT-26 ≥20; SCOFF ≥2 → evaluación completa + médica | Libre | Gandarillas et al. / García-Campayo (2005) |
| Personalidad (si cronicidad/patrón) | MCMI-IV o entrevista SCID-5-PD | Solo con hipótesis previa, no rutinario | Pearson | Manual español |
| Duelo complicado | PG-13 / ICG | ICG ≥25 duelo complicado | Libre | García-García et al. (2005, ICG) |

## Infanto-juvenil

| Instrumento | Mide | Informante | Acceso | Adaptación |
|---|---|---|---|---|
| SDQ | Cribado amplio 4-16 | Padres/profesor/autoinforme 11+ | Libre (sdqinfo.org) | Baremos españoles disponibles |
| SENA | Amplio 3-18, multiinformante | P/E/A | TEA | Fernández-Pinto et al. (2015) |
| CDI-2 | Depresión 7-17 | Autoinforme | Pearson | Manual español |
| SCARED / SCAS | Ansiedad | Niño + padres | Libre | SCAS: adapt. española disponible |
| CBCL/YSR (ASEBA) | Amplio | Padres/joven | Comercial | Unitat d'Epidemiologia UAB |
| ADHD-RS / Conners | TDAH | Padres/profesor | Comercial | Verificar versión |
| Entrevista MINI-KID | Diagnóstica estructurada | Clínico | Con licencia | Versión española disponible |

Regla infanto-juvenil: mínimo dos informantes (menor + padres; añadir escuela si el problema es escolar). Discrepancias entre informantes son dato, no error.

## Pareja

| Instrumento | Mide | Acceso | Adaptación |
|---|---|---|---|
| DAS (Escala de Ajuste Diádico) | Ajuste/satisfacción; <100 sugiere malestar clínico | Publicado | Cáceres (1996) |
| CSI-16 | Satisfacción; <51.5 malestar clínico | Libre | — (verificar baremo) |
| Áreas de Cambio (ACQ) | Qué pide cada miembro que cambie el otro | Publicado | — |
| CTS-2 | Tácticas de conflicto/violencia — cribar SIEMPRE violencia antes de indicar terapia de pareja | Publicado | Loinaz et al. |

**Regla dura**: violencia activa en la pareja (no situacional leve bidireccional) → contraindicada terapia de pareja conjunta; abordaje individual + recursos especializados.

## Árbol de decisión de batería

```mermaid
flowchart TD
  Q[Queja principal] --> S[Cribado: PHQ-9 + GAD-7\n+ cribado riesgo + WSAS]
  S --> D{Perfil}
  D -- Afectivo --> B1[BDI-II + específicos\nsegún hipótesis: ISI, ICG...]
  D -- Ansioso --> B2[Específico del cuadro:\nPDSS / LSAS / PSWQ / OCI-R / PCL-5]
  D -- Mixto/difuso --> B3[DASS-21 + entrevista\ndiagnóstica estructurada MINI]
  D -- Menor --> B4[SDQ multiinformante\n→ específicos según perfil]
  D -- Pareja --> B5[CTS-2 primero → DAS/CSI + ACQ]
  B1 & B2 & B3 & B4 & B5 --> R[Repetir medida principal\ncada 2-4 sesiones\npara monitorizar]
```

## Interpretación de resultados (cuando el terapeuta trae puntuaciones)

1. Verificar que la puntuación es aritméticamente posible para ese instrumento; si no, señalarlo.
2. Situar contra el corte de la tabla → gravedad orientativa. Recordar SIEMPRE: un autoinforme no diagnostica; converge con entrevista y observación.
3. Cruzar con la hipótesis funcional: ¿la puntuación apoya, contradice o matiza la formulación? Decirlo explícitamente.
4. Ítems críticos: PHQ-9 ítem 9, BDI-II ítem 9 (suicidio) → activar regla de banderas rojas aunque el total sea bajo.
5. Perfiles discrepantes (p. ej., BAI alto + PHQ-9 alto) → considerar comorbilidad/transdiagnóstico → afecta a la selección de protocolo (Flujo 3).

## Entregable fijo del flujo

```
## Evaluación — [pseudónimo]
1. Batería propuesta (tabla: instrumento, qué aporta, acceso) — o —
   Interpretación (tabla: instrumento, puntuación, corte, lectura clínica)
2. Convergencia con la hipótesis funcional (apoya/contradice/matiza)
3. Ítems críticos revisados: sí/no y resultado
4. Decisión: hipótesis confirmada → Flujo 3 | necesita más datos → qué dato
5. Próximo paso sugerido
```
