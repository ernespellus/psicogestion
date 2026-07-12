Actúa como un Arquitecto de Software Senior y experto en Next.js (App Router), Tailwind CSS, shadcn/ui y Supabase. 

Tu objetivo es implementar el módulo "Advanced Notification Center". Debes seguir estrictamente esta arquitectura, que prioriza la UX enterprise, la seguridad de grado industrial (ej. CFR 21 Part 11) y la reactividad en tiempo real.

### 1. ARQUITECTURA VISUAL (UI/UX con shadcn/ui)
- **Disparador (Trigger):** Un icono de campana (Lucide) ubicado en el layout principal. Debe incluir un "badge" estilo WhatsApp (círculo rojo/verde) que muestre el recuento reactivo de notificaciones `is_read === false`.
- **Contenedor:** Al hacer clic, NO uses un Popover. Utiliza el componente `<Sheet>` alineado a la derecha (`side="right"`) con anchura de al menos `400px` para formato enterprise.
- **Estructura Interna:**
  - Cabecera con título y menú `DropdownMenu` para filtrar por categorías.
  - Componente `<Tabs>` para separar "Todas" y "No leídas".
  - Agrupación temporal (Timeline): Agrupa los ítems visualmente por "Hoy", "Ayer", "Más antiguas" usando divisores sutiles (`text-sm text-muted-foreground`).
- **Diseño del Ítem:** Fila Flexbox. Izquierda: icono con fondo tenue semántico (rojo para alertas, verde para éxito). Centro: Título en negrita, descripción y badge de urgencia. Derecha: Marca de tiempo relativa ("hace 2h"). Hover state evidente (`hover:bg-muted/50`).

### 2. INTERACTIVIDAD Y DEEP LINKING
- Cada notificación debe contener una URL de acción (`action_url`).
- Al hacer clic en un ítem para navegar:
  1. Cierra el `<Sheet>` explícitamente (`setIsOpen(false)`).
  2. Ejecuta el salto a la URL.
- La URL de destino debe soportar *Query Parameters* (ej. `?tab=muestreos&id=123`) para que la página de destino aplique "Deep Linking" (salte a una pestaña, haga auto-scroll o resalte un elemento específico al montar el componente).

### 3. ACCIONES INTEGRADAS Y SEGURIDAD (Inline Actions)
- Si una notificación requiere aprobación o mutación de datos desde el panel, renderiza botones integrados.
- **Regla de Intencionalidad (Obligatoria):** Las acciones destructivas o firmas (Aprobar/Rechazar) DEBEN estar envueltas en un componente `<AlertDialog>`.
- El diálogo debe mostrar un "Disclaimer" advirtiendo al usuario de las consecuencias operativas/legales (ej. firma electrónica o audit trail) antes de permitirle hacer clic en el botón de confirmación final.

### 4. REACTIVIDAD, ESTADO Y CACHÉ (Next.js + Supabase)
- **Tiempo Real:** Suscribe el componente a la tabla de notificaciones usando Supabase Realtime (`channel.on('postgres_changes')`) para incrementar el contador en vivo sin recargar la página.
- **Persistencia de Lectura (Fix de Caché):** En la función que marca una notificación como leída al hacer clic, respeta ESTRICTAMENTE este orden de ejecución para evitar "estados fantasma":
  1. Actualización optimista del estado local de la UI.
  2. `await` explícito a la mutación `UPDATE` de Supabase (`is_read: true`).
  3. Ejecutar `router.refresh()` (de `next/navigation`) para invalidar la caché del App Router.
  4. Ejecutar la navegación (`router.push()`) si corresponde.