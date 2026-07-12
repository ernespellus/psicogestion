# Backend Supabase — Guía de aprovisionamiento

Pasos para conectar la app a tu proyecto Supabase (tú aprovisionas, el código ya está listo).

## 1. Crear el proyecto
1. Entra en https://supabase.com y crea un proyecto nuevo (región UE recomendada por RGPD, p. ej. `eu-west`).
2. En **Project Settings → API** copia:
   - `Project URL` → `VITE_SUPABASE_URL` y `SUPABASE_URL`
   - `anon public` → `VITE_SUPABASE_ANON_KEY`
   - `service_role` (secreta) → `SUPABASE_SERVICE_KEY`
3. Pega esos valores en `.env.local` (usa `.env.example` como plantilla).

## 2. Crear el esquema
En el **SQL Editor** de Supabase, pega y ejecuta el contenido de [`schema.sql`](./schema.sql).
Esto crea las tablas, los enums, las políticas RLS y la función de retención.

## 3. Auth (usuario único)
1. **Authentication → Providers → Email**: deja habilitado Email/Password.
2. **Authentication → Users → Add user**: crea tu usuario (el del psicólogo).
3. (Opcional) Desactiva "Allow new users to sign up" para que sea cuenta única.

## 4. Retención de datos (5–25 años) — no destructiva
- El periodo vive en la tabla `app_settings.retention_years` (por defecto **5**, configurable hasta **25**; p. ej. Región de Murcia).
- **La app no borra datos de forma definitiva.** La función `find_expired_records()` solo
  **identifica** pacientes dados de baja cuya antigüedad supere el periodo, para que los
  revises y, si procede, los **anonimices manualmente** desde su ficha.
- Endpoint de revisión: `GET /api/retention/review`.

## 5. Cifrado y RGPD
- Cifrado en reposo: activado por defecto en Supabase.
- Aislamiento por usuario: RLS (`owner_id = auth.uid()`) en todas las tablas.
- Las notas clínicas, evaluaciones, informes y genogramas (categoría especial, Art. 9) sólo son accesibles por su dueño autenticado.
- Firma el **DPA** de Supabase (Acuerdo de Encargado de Tratamiento) desde el dashboard de tu organización.

## 6. Probar
Con `.env.local` relleno: `npm run dev`. La app sincroniza la caché local con Supabase
en cuanto hay sesión y conexión (modo offline-first).
