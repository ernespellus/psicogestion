import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Barra de progreso horizontal: label, valor numérico a la derecha, barra fina debajo.
 * Solo pintura — sin estado ni datos.
 */
export function BarraProgreso({
  label,
  value,
  max = 100,
  className,
  ...props
}: {
  label: string;
  value: number;
  max?: number;
} & ComponentProps<'div'>) {
  const porcentaje = Math.min(Math.max((value / max) * 100, 0), 100);

  return (
    <div className={cn('flex flex-col gap-1.5', className)} {...props}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-muted-foreground text-xs font-mono">
          {value}/{max}
        </span>
      </div>
      {/* Barra fina: h-1.5 rounded-full overflow-hidden */}
      <div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
        <div
          className="bg-primary h-full rounded-full transition-all"
          style={{ width: `${porcentaje}%` }}
        />
      </div>
    </div>
  );
}
