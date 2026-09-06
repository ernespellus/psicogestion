import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Franja vertical de color que identifica al profesional en la agenda.
 * Proporción 1×10 (ancho × alto). Sin estado ni comportamiento.
 */
export function FranjaColor({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('h-10 w-1 shrink-0 rounded-full', className)}
      {...props}
    />
  );
}
