import type { ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * Estado vacío: icono en círculo, frase en serif, explicación corta.
 * Sin estado ni comportamiento — solo pintura.
 */
export function EstadoVacio({
  icono: Icono,
  frase,
  explicacion,
  className,
  ...props
}: {
  icono: LucideIcon;
  /** Título en serif que describe el vacío. */
  frase: string;
  /** Explicación corta debajo. */
  explicacion?: string;
} & ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col items-center gap-3 text-center', className)}
      {...props}
    >
      <span className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-full">
        <Icono className="size-5" />
      </span>
      <p className="font-serif text-lg font-semibold">{frase}</p>
      {explicacion && (
        <p className="text-muted-foreground max-w-sm text-sm">{explicacion}</p>
      )}
    </div>
  );
}
