import type { ComponentProps } from 'react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

type PosicionPico = 'top' | 'bottom' | 'left' | 'right';

/**
 * Panel lateral contextual: resumen sobre bg-secondary con un pico (flecha) que
 * apunta al elemento relacionado. Solo pintura — sin estado.
 */
export function PanelLateral({
  children,
  posicion = 'right',
  className,
  ...props
}: {
  children: ReactNode;
  /** Lado donde apunta el pico. */
  posicion?: PosicionPico;
} & ComponentProps<'div'>) {
  const picoClase = {
    top: '-top-2 left-4 border-l-transparent border-r-transparent border-t-transparent border-b-secondary',
    bottom: '-bottom-2 left-4 border-l-transparent border-r-transparent border-b-transparent border-t-secondary',
    left: '-left-2 top-4 border-l-transparent border-t-transparent border-b-transparent border-r-secondary',
    right: '-right-2 top-4 border-r-transparent border-t-transparent border-b-transparent border-l-secondary',
  }[posicion];

  return (
    <div className={cn('relative', className)} {...props}>
      <div className="bg-secondary text-secondary-foreground rounded-xl border border-border p-4">
        {children}
      </div>
      {/* Pico */}
      <span
        className={cn(
          'absolute size-3 rotate-45 border bg-secondary',
          picoClase,
        )}
      />
    </div>
  );
}
