'use client';

import { useActionState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { ESTADO_INICIAL, type EstadoFormulario } from '@/lib/formularios';

import { esquemaNuevoPaciente, type DatosNuevoPaciente } from './esquemas';
import { crearPaciente } from './acciones';

function accionConHookForm(
  estadoPrevio: EstadoFormulario,
  data: DatosNuevoPaciente,
): Promise<EstadoFormulario> {
  const formData = new FormData();
  formData.set('nombre', data.nombre);
  formData.set('apellidos', data.apellidos);
  return crearPaciente(estadoPrevio, formData);
}

export function FormularioNuevoPaciente() {
  const [estado, accion, enviando] = useActionState(accionConHookForm, ESTADO_INICIAL);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DatosNuevoPaciente>({
    resolver: zodResolver(esquemaNuevoPaciente),
  });

  return (
    <form
      onSubmit={handleSubmit((data) => accion(data))}
      className="border-border bg-card rounded-xl border p-5 shadow-sm"
      noValidate
    >
      <p className="text-muted-foreground mb-4 text-xs font-semibold tracking-[0.16em] uppercase">
        Nuevo paciente
      </p>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex-1">
          <Field
            id="nombre"
            type="text"
            required
            etiqueta="Nombre"
            className="w-full"
            {...register('nombre')}
            errores={errors.nombre?.message ? [errors.nombre.message] : undefined}
          />
        </div>

        <div className="flex-1">
          <Field
            id="apellidos"
            type="text"
            required
            etiqueta="Apellidos"
            className="w-full"
            {...register('apellidos')}
            errores={errors.apellidos?.message ? [errors.apellidos.message] : undefined}
          />
        </div>

        <Button type="submit" disabled={isSubmitting || enviando} className="sm:mt-7">
          <Plus />
          {isSubmitting || enviando ? 'Creando…' : 'Crear paciente'}
        </Button>
      </div>

      <p aria-live="polite" className="text-destructive mt-3 text-sm empty:mt-0">
        {estado.mensaje}
      </p>
    </form>
  );
}
