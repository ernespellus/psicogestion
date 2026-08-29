/**
 * Emergente contextual (tooltip/popover) con anclado, Escape y clic fuera.
 */
import { useState, useRef, useEffect, type ReactNode } from 'react';

interface EmergenteProps {
  /** Elemento que dispara la aparición */
  children: ReactNode;
  /** Contenido del emergente */
  contenido: ReactNode;
  /** Lado del anclado */
  lado?: 'top' | 'bottom' | 'left' | 'right';
  /** Alineación */
  alineacion?: 'start' | 'center' | 'end';
  /** Si usa clic en lugar de hover */
  trigger?: 'hover' | 'click';
}

export function Emergente({
  children,
  contenido,
  lado = 'top',
  alineacion = 'center',
  trigger = 'hover',
}: EmergenteProps) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mostrar = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setVisible(true);
  };

  const ocultar = () => {
    timerRef.current = setTimeout(() => setVisible(false), 100);
  };

  // Cerrar con Escape — solo en modo click
  useEffect(() => {
    if (!visible || trigger !== 'click') return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVisible(false);
        (ref.current?.children[0] as HTMLElement)?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [visible, trigger]);

  // Cerrar con clic fuera
  useEffect(() => {
    if (!visible) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setVisible(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [visible]);

  // Posiciones del popover
  const posClass = {
    top: 'bottom-full mb-2',
    bottom: 'top-full mt-2',
    left: 'right-full mr-2',
    right: 'left-full ml-2',
  }[lado];

  const alignClass = {
    start: 'left-0',
    center: 'left-1/2 -translate-x-1/2',
    end: 'right-0',
  }[alineacion];

  return (
    <div
      ref={ref}
      className="relative inline-block"
      onMouseEnter={trigger === 'hover' ? mostrar : undefined}
      onMouseLeave={trigger === 'hover' ? ocultar : undefined}
    >
      {/* Disparador */}
      <div
        onClick={trigger === 'click' ? () => setVisible(v => !v) : undefined}
        onKeyDown={trigger === 'click' ? (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setVisible(v => !v);
          }
        } : undefined}
        tabIndex={trigger === 'click' ? 0 : undefined}
        role={trigger === 'click' ? 'button' : undefined}
        aria-expanded={trigger === 'click' ? visible : undefined}
        aria-haspopup={trigger === 'click' ? 'true' : undefined}
        className={trigger === 'click' ? 'cursor-pointer' : ''}
      >
        {children}
      </div>

      {/* Popover */}
      {visible && (
        <div
          role="tooltip"
          className={`emergente-container absolute z-[70] ${posClass} ${alignClass} whitespace-nowrap`}
        >
          <div
            className={`
              rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-sm text-white shadow-xl
              /* animation: fade + scale */
              zoom-in-95 fade-in duration-150
            `}
            onMouseEnter={trigger === 'hover' ? mostrar : undefined}
            onMouseLeave={trigger === 'hover' ? ocultar : undefined}
          >
            {contenido}
            {/* Flecha */}
            <span
              aria-hidden="true"
              className={`absolute h-2 w-2 rotate-45 border border-slate-200 bg-slate-900
                ${lado === 'top' ? '-bottom-1 left-1/2 -translate-x-1/2 border-t-0 border-l-0' : ''}
                ${lado === 'bottom' ? '-top-1 left-1/2 -translate-x-1/2 border-b-0 border-r-0' : ''}
                ${lado === 'left' ? '-right-1 top-1/2 -translate-y-1/2 border-b-0 border-l-0' : ''}
                ${lado === 'right' ? '-left-1 top-1/2 -translate-y-1/2 border-t-0 border-r-0' : ''}
              `}
            />
          </div>
        </div>
      )}
    </div>
  );
}
