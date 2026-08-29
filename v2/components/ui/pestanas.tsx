'use client';

import {
  useState,
  useCallback,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/utils';

type Pestana = {
  id: string;
  etiqueta: string;
  contenido: ReactNode;
  disabled?: boolean;
};

type Props = {
  pestanas: Pestana[];
  className?: string;
};

/**
 * Pestañas accesibles.
 *
 * Cumple: navegación con flechas (izq/der/Home/End) — el handler está en cada botón
 * de pestaña, que es donde manda ARIA para el rol tab,
 * aria-selected, role="tab", role="tabpanel", aria-controls,
 * 44 px de objetivo táctil. 360 px responsivo.
 */
export function Pestanas({ pestanas, className }: Props) {
  const [activa, setActiva] = useState(() =>
    pestanas.findIndex((p) => !p.disabled)
  );

  const seleccionar = useCallback(
    (index: number) => {
      const realIndex = pestanas.findIndex((p, i) => i === index && !p.disabled);
      if (realIndex !== -1) setActiva(realIndex);
    },
    [pestanas]
  );

  const habilitadas = pestanas
    .map((p, i) => (!p.disabled ? i : -1))
    .filter((i) => i !== -1);

  const activaData = pestanas[activa];

  // Navegación de teclado sobre cada tab.
  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const idxActual = habilitadas.indexOf(i);
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      // Sin wrap: si estamos en la última tab, permanecer.
      const sig = idxActual + 1;
      if (sig < habilitadas.length) seleccionar(habilitadas[sig]);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      // Con wrap: la primera flecha izq va a la última.
      const anterior = idxActual - 1 >= 0 ? idxActual - 1 : habilitadas.length - 1;
      seleccionar(habilitadas[anterior]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      seleccionar(habilitadas[0]);
    } else if (e.key === 'End') {
      e.preventDefault();
      seleccionar(habilitadas[habilitadas.length - 1]);
    }
  };

  return (
    <div className={cn('flex flex-col', className)}>
      {/* Tab list */}
      <div role="tablist" aria-label="Pestañas de navegación" className="relative flex border-b border-border">
        {pestanas.map((pestana, i) => {
          const isActive = i === activa;
          return (
            <button
              key={pestana.id}
              id={`tab-${pestana.id}`}
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${pestana.id}`}
              tabIndex={isActive ? 0 : -1}
              aria-disabled={pestana.disabled}
              onClick={() => seleccionar(i)}
              onKeyDown={(e) => handleTabKeyDown(e, i)}
              disabled={pestana.disabled}
              className={cn(
                'relative flex items-center gap-2 px-4 py-3 text-sm font-medium transition-colors',
                'min-h-[44px] min-w-[44px]', // 44px táctil.
                'focus-visible:outline-none focus-visible:z-10 focus-visible:rounded-t-lg focus-visible:ring-2 focus-visible:ring-ring',
                isActive
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground',
                pestana.disabled && 'cursor-not-allowed opacity-40'
              )}
            >
              {pestana.etiqueta}
              {/* Subrayado activo */}
              {isActive && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab panel */}
      <div
        id={`panel-${activaData?.id}`}
        role="tabpanel"
        aria-labelledby={`tab-${activaData?.id}`}
        tabIndex={0}
        className="mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {activaData?.contenido}
      </div>
    </div>
  );
}
