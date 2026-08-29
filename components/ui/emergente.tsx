'use client';

import {
  useState,
  useRef,
  useEffect,
  type ReactNode,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

type Props = {
  /** Elemento que dispara la emergencia. */
  children: ReactNode;
  /** Contenido de la tarjeta emergente. */
  contenido: ReactNode;
  /** Lado de la flecha: arriba, abajo, izquierda, derecha. */
  lado?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
};

/**
 * Emergente contextual accesible.
 *
 * Cumple: anclado al disparador, cierre con Escape, clic fuera cierra,
 * aria-expanded, aria-haspopup, focus gestionado.
 * 44 px de objetivo táctil. 360 px responsivo.
 */
export function Emergente({
  children,
  contenido,
  lado = 'top',
  className,
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const contenidoRef = useRef<HTMLDivElement>(null);
  const disparadorRef = useRef<HTMLDivElement>(null);

  const abrir = () => setAbierto(true);
  const cerrar = () => setAbierto(false);
  const toggle = () => (abierto ? cerrar() : abrir());

  // Cierre con Escape.
  useEffect(() => {
    if (!abierto) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar();
        disparadorRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, [abierto]);

  // Cierre con click fuera.
  useEffect(() => {
    if (!abierto) return;
    const handle = (e: Event) => {
      if (!contenedorRef.current?.contains(e.target as Node)) {
        cerrar();
      }
    };
    // mousedown para que se ejecute antes que el click del disparador.
    document.addEventListener('mousedown', handle as unknown as EventListener);
    return () =>
      document.removeEventListener('mousedown', handle as unknown as EventListener);
  }, [abierto]);

  const posCls = {
    top: 'bottom-full mb-2',
    bottom: 'top-full mt-2',
    left: 'right-full mr-2',
    right: 'left-full ml-2',
  }[lado];

  const flechaCls = {
    top: 'top-full left-1/2 -translate-x-1/2 border-t-foreground border-x-transparent border-b-transparent',
    bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-foreground border-x-transparent border-t-transparent',
    left: 'left-full top-1/2 -translate-y-1/2 border-l-foreground border-y-transparent border-r-transparent',
    right: 'right-full top-1/2 -translate-y-1/2 border-r-foreground border-y-transparent border-l-transparent',
  }[lado];

  const emergente = (
    <div
      ref={contenidoRef}
      role="tooltip"
      className={cn(
        'absolute z-50 rounded-xl border border-border bg-card shadow-xl',
        'px-4 py-3 text-sm text-card-foreground',
        'animate-in fade-in-0 zoom-in-95 duration-150',
        posCls,
        className
      )}
      style={{ minWidth: 'max-content', maxWidth: '280px' }}
    >
      {contenido}
      {/* Flecha */}
      <span
        className={cn('absolute block border-4', flechaCls)}
        aria-hidden="true"
      />
    </div>
  );

  return (
    <div ref={contenedorRef} className="relative inline-block">
      <div
        ref={disparadorRef}
        aria-haspopup="true"
        aria-expanded={abierto}
        onClick={toggle}
        className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
      </div>

      {abierto &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-40"
            onClick={cerrar}
            aria-hidden="true"
          />,
          document.body
        )}
      {abierto && (
        <div className="absolute z-50">
          {emergente}
        </div>
      )}
    </div>
  );
}
