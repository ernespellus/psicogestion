import type { ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

type Props = ComponentProps<'div'> & {
  /** Etiqueta descriptiva sobre la métrica. */
  etiqueta: string;
  /** Icono que representa la métrica (ej. Users, TrendingUp). */
  icono: LucideIcon;
  /** Color del cuadrado que rodea al icono. */
  color?: 'primary' | 'secondary' | 'accent' | 'muted';
  /** Valor numérico grande — se muestra en serif. */
  cifra: string | number;
  /** Texto de apoyo bajo la cifra. */
  matiz?: string;
};

const CUADRO_COLORES = {
  primary: 'bg-primary text-primary-foreground',
  secondary: 'bg-secondary text-secondary-foreground',
  accent: 'bg-accent text-accent-foreground',
  muted: 'bg-muted text-muted-foreground',
} as const;

/**
 * Tarjeta de métrica: label, icono en cuadrado de color, cifra grande en serif,
 * matiz debajo. Sin estado ni datos —纯粹的 pintura.
 */
export function Metrica({
  etiqueta,
  icono: Icono,
  color = 'primary',
  cifra,
  matiz,
  className,
  ...props
}: Props) {
  return (
    <div className={cn('flex flex-col gap-2', className)} {...props}>
      <span className="text-muted-foreground text-xs font-semibold tracking-[0.14em] uppercase">
        {etiqueta}
      </span>
      <div className="flex items-center gap-3">
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', CUADRO_COLORES[color])}>
          <Icono className="size-4" />
        </span>
        <span className="font-serif text-3xl font-semibold tracking-tight">{cifra}</span>
      </div>
      {matiz && (
        <span className="text-muted-foreground text-sm">{matiz}</span>
      )}
    </div>
  );
}
