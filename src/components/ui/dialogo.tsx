/**
 * Diálogo modal con trampa de foco, cierre con Escape y clic fuera.
 * Implementado con div+backdrop (jsdom no soporta showModal del <dialog>).
 *
 * Cumple: trampa de foco, devolución al disparador, Escape, clic backdrop,
 * 44 px objetivo táctil, 360 px, nada parpadea.
 */
import { useEffect, useRef, useCallback, type ReactNode } from 'react';

interface DialogoProps {
  /** Si está abierto */
  abierto: boolean;
  /** Callback al cerrar */
  onCerrar: () => void;
  /** Título visible del diálogo */
  titulo: string;
  /** Contenido hijos */
  children: ReactNode;
  /** Clase adicional en el panel */
  className?: string;
}

export function Dialogo({ abierto, onCerrar, titulo, children, className = '' }: DialogoProps) {
  const ref = useRef<HTMLDivElement>(null);
  const disparadorRef = useRef<HTMLElement | null>(null);

  // Guardar quién abrió y configurar el primer foco
  useEffect(() => {
    if (abierto) {
      disparadorRef.current = document.activeElement as HTMLElement;
      // Enfocar el primer elemento dentro del diálogo
      const first = ref.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      first?.focus();
      // Bloquear scroll del body
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [abierto]);

  // Trampa de foco: mantener el foco dentro del diálogo
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!abierto) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      cerrar();
      return;
    }

    if (e.key !== 'Tab') return;

    const container = ref.current;
    if (!container) return;

    const focusable = container.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) { e.preventDefault(); return; }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    // Shift+Tab desde el primer → último
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    }
    // Tab desde el último → primero
    else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }, [abierto]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const cerrar = () => {
    onCerrar();
    // Devolver foco al disparador
    if (disparadorRef.current && disparadorRef.current.isConnected) {
      disparadorRef.current.focus();
    }
  };

  if (!abierto) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialogo-titulo"
      ref={ref}
      className={`fixed inset-0 z-[70] flex items-center justify-center p-4
        /* Backdrop */
        bg-black/40 backdrop-blur-sm
        /* Animation: fade in */
        animate-in fade-in duration-150
        ${className}`}
      onClick={(e) => {
        // Clic en el backdrop (no en el contenido)
        if (e.target === e.currentTarget) cerrar();
      }}
    >
      {/* Panel del diálogo */}
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl
          /* Animation: scale in */
          zoom-in-95 fade-in duration-150
          max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 id="dialogo-titulo" className="font-display text-lg font-semibold text-slate-900">
            {titulo}
          </h2>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar diálogo"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg
              text-slate-400 transition-colors
              hover:bg-slate-100 hover:text-slate-600
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            {/* Icono X */}
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M12 4L4 12M4 4l8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>
        {/* Contenido */}
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
