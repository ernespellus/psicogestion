import type { ComponentProps } from 'react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Encabezado de módulo: versalitas + título serif + subtítulo + acción primaria a la derecha.
 * Sin estado ni comportamiento — solo pintura.
 */
export function EncabezadoModulo({
  etiqueta,
  titulo,
  subtitulo,
  accion,
  className,
  ...props
}: {
  /** Texto en versalitas sobre el título. */
  etiqueta: string;
  /** Título principal en serif. */
  titulo: string;
  /** Subtítulo explicativo. */
  subtitulo?: string;
  /** Botón o acción primaria alineada a la derecha. */
  accion?: ReactNode;
} & ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col justify-between gap-2 md:flex-row md:items-end', className)}
      {...props}
    >
      <div>
        <p className="text-primary mb-1.5 text-xs font-semibold tracking-[0.18em] uppercase">
          {etiqueta}
        </p>
        <h2 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl">
          {titulo}
        </h2>
        {subtitulo && (
          <p className="text-muted-foreground mt-1.5 text-sm">{subtitulo}</p>
        )}
      </div>
      {accion && <div className="shrink-0">{accion}</div>}
    </div>
  );
}
