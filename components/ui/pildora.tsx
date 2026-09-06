import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/** Solo estas tres variantes existen — el tipo las impide a todas las demás. */
type VariantePildora = 'success' | 'info' | 'warning';

const ESTILOS: Record<VariantePildora, string> = {
  success: 'bg-muted text-muted-foreground',
  info: 'bg-info/15 text-info',
  warning: 'bg-accent/20 text-accent-foreground',
} as const;

/**
 * Píldora de estado. Tres variantes estrictas; ninguna más.
 *
 * - **success** — apagado / gris: estado inactivo, ok confirmado.
 * - **info** — verde suave: información positiva.
 * - **warning** — ámbar: reclama atención sin ser error.
 *
 * El tipo `VariantePildora` impide añadir más variantes como string libre.
 */
export function Pildora({
  variante = 'info',
  children,
  className,
  ...props
}: {
  variante?: VariantePildora;
  children: React.ReactNode;
} & ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        ESTILOS[variante],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
