'use client';

import { useActionState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ESTADO_INICIAL, type EstadoFormulario } from '@/lib/formularios';

import { esquemaInicioSesion, type DatosInicioSesion } from './esquemas';
import { iniciarSesion } from './acciones';

function accionConHookForm(
  estadoPrevio: EstadoFormulario,
  data: DatosInicioSesion,
): Promise<EstadoFormulario> {
  const formData = new FormData();
  formData.set('correo', data.correo);
  formData.set('contrasena', data.contrasena);
  // Reutiliza la Server Action existente, que valida con el mismo esquema en servidor.
  return iniciarSesion(estadoPrevio, formData);
}

export function FormularioLogin() {
  const [estado, accion, enviando] = useActionState(accionConHookForm, ESTADO_INICIAL);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DatosInicioSesion>({
    resolver: zodResolver(esquemaInicioSesion),
  });

  return (
    <form
      onSubmit={handleSubmit((data) => accion(data))}
      className="flex flex-col gap-4"
      noValidate
    >
      <Field
        id="correo"
        type="email"
        required
        autoComplete="email"
        etiqueta="Correo"
        {...register('correo')}
        errores={errors.correo?.message ? [errors.correo.message] : undefined}
      />

      <Field
        id="contrasena"
        type="password"
        required
        autoComplete="current-password"
        etiqueta="Contraseña"
        {...register('contrasena')}
        errores={errors.contrasena?.message ? [errors.contrasena.message] : undefined}
      />

      <p aria-live="polite" className="text-destructive text-sm empty:hidden">
        {estado.mensaje}
      </p>

      <Button type="submit" disabled={isSubmitting || enviando} className="w-full">
        {isSubmitting || enviando ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  );
}
