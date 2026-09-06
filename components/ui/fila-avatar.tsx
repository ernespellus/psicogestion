import type { ComponentProps } from 'react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Fila con avatar de iniciales, nombre y subtítulo truncados, y una acción o píldora
 * a la derecha. Solo pintura — ningún estado.
 */
export function FilaAvatar({
  textoAvatar,
  nombre,
  subtitulo,
  accion,
  className,
  ...props
}: {
  /** Texto que se muestra dentro del círculo del avatar (ej. «AS»). */
  textoAvatar: string;
  nombre: string;
  subtitulo?: string;
  accion?: ReactNode;
} & ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center gap-3', className)}
      {...props}
    >
      {/* Avatar con iniciales en serif */}
      <span className="bg-secondary text-secondary-foreground flex size-9 shrink-0 items-center justify-center rounded-full font-serif text-xs font-semibold">
        {textoAvatar}
      </span>

      {/* Nombre y subtítulo truncados */}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{nombre}</span>
        {subtitulo && (
          <span className="text-muted-foreground mt-0.5 block truncate text-xs">
            {subtitulo}
          </span>
        )}
      </span>

      {/* Píldora o acción a la derecha */}
      {accion && <span className="shrink-0">{accion}</span>}
    </div>
  );
}
