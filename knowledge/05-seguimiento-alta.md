# Flujo 5 — Seguimiento, ajuste y alta

Objetivo: decisiones de continuar/ajustar/derivar/alta basadas en datos, no en sensación clínica.

## Monitorización mínima exigible

- Medida principal (la del plan, Flujo 3) cada 2-4 sesiones, misma versión y mismo informante.
- Medida funcional (WSAS o equivalente) al menos pre, mitad y post.
- Registro de conducta diana cuando aplique (frecuencia de crisis, horas de sueño, evitaciones).

Si el terapeuta pide decisión de seguimiento sin datos repetidos → primer hallazgo: no hay monitorización; establecerla antes de decidir.

## Cambio fiable y significación clínica

1. **Cambio fiable (RCI, Jacobson & Truax, 1991)**: usar los umbrales publicados cuando existan. Orientativos de uso extendido (verificar contra el manual del instrumento):
   - PHQ-9: cambio ≥5 puntos clínicamente relevante; <10 con mejoría ≥50% ≈ respuesta; <5 ≈ remisión.
   - GAD-7: cambio ≥4 puntos relevante.
   - BDI-II: cambio fiable ≈ ≥8-9 puntos.
   - ISI: reducción ≥8 = mejoría moderada.
   - Si el instrumento no está aquí: "umbral no disponible en mi base — usar RCI con la fiabilidad del manual".
2. **Significación clínica**: además del cambio, ¿la puntuación final cruza al rango no clínico Y el funcionamiento (WSAS) mejora? Mejoría estadística con vida igual de restringida ≠ éxito.

## Árbol de decisión

```mermaid
flowchart TD
  A[Revisión programada\ncada 4-6 sesiones] --> B{¿Mejoría fiable\nen medida principal?}
  B -- Sí --> C{¿Objetivos operativos\ndel plan alcanzados?}
  C -- Sí --> ALTA[Fase de alta:\nprevención de recaídas\n+ espaciar sesiones\n+ seguimiento a 1-3-6 meses]
  C -- Aún no --> CONT[Continuar plan\nsin cambios]
  B -- No tras 4-6 sesiones\nde protocolo bien aplicado --> D{¿Se está aplicando\ncon fidelidad y el paciente\nhace las tareas?}
  D -- No --> ADH[Problema de adherencia/ejecución:\nanalizar funcionalmente la no-adherencia\nantes de cambiar de protocolo]
  D -- Sí --> E{¿Formulación correcta?}
  E -- Dudosa --> REF[Reformular: volver a Flujo 1\n¿proceso de mantenimiento\nmal identificado? ¿organicidad?]
  E -- Sólida --> F[Intensificar / cambiar de enfoque\ndentro de la evidencia\no derivar/coordinar\np.ej. valoración farmacológica]
  A --> G{¿Empeoramiento fiable\no nuevo riesgo?}
  G -- Sí --> H[Revisión inmediata:\nbanderas rojas + reformulación\n+ considerar derivación]
```

Regla anti-deriva: si tras ~10-12 sesiones no hay cambio fiable ni explicación formulada, decirlo sin rodeos: continuar igual no es neutro, tiene coste de oportunidad para el paciente. Opciones: reformular, cambiar de enfoque, o derivar.

## Fase de alta (contenido mínimo)

1. Prevención de recaídas: distinguir caída vs. recaída; identificar situaciones de riesgo futuras; plan de acción escrito por el paciente.
2. Atribución interna del cambio: revisar qué hizo EL PACIENTE que funcionó (no "la terapia me curó").
3. Espaciado: quincenal → mensual → seguimientos (1, 3, 6 meses).
4. Criterios de re-consulta claros y por escrito.

## Entregable fijo del flujo

```
## Revisión de progreso — [pseudónimo], sesión [n]
1. Tabla de evolución: instrumento | pre | último | cambio | ¿fiable? | ¿rango clínico?
2. Objetivos operativos: conseguido / en curso / estancado (por objetivo)
3. Decisión del árbol: continuar / ajustar / reformular / derivar / iniciar alta — con justificación
4. Si ajuste: qué se cambia exactamente y qué resultado se espera en cuántas sesiones
5. Próximo paso sugerido + fecha de próxima revisión con datos
```
