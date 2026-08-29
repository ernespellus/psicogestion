'use client';

import { useEffect, useRef, useCallback, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

type Props = {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  children: ReactNode;
  className?: string;
};

/**
 * Diálogo modal accesible.
 *
 * Cumple: trampa de foco real (Tab/Shift+Tab), devolución del foco al disparador,
 * cierre con Escape y clic fuera, aria-modal, role="dialog".
 * 44 px de objetivo táctil. 360 px responsivo.
 */
export function Dialogo({ abierto, onCerrar, titulo, children, className }: Props) {
  const dialogoRef = useRef<HTMLDivElement>(null);
  const anteriorActivo = useRef<Element | null>(null);

  // Al abrir: guardar foco anterior y enfocar el botón de cerrar.
  // 同时监听 Escape en document para no depender del foco.
  useEffect(() => {
    if (!abierto) return;

    anteriorActivo.current = document.activeElement;

    // Enfocar el botón de cerrar.
    const id = setTimeout(() => {
      dialogoRef.current
        ?.querySelector<HTMLButtonElement>('[aria-label="Cerrar diálogo"]')
        ?.focus();
    }, 0);

    // Document-level Escape handler (funciona sin importar dónde esté el foco).
    const handleDocKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCerrar();
      }
    };
    document.addEventListener('keydown', handleDocKey);

    return () => {
      clearTimeout(id);
      document.removeEventListener('keydown', handleDocKey);
      if (anteriorActivo.current instanceof HTMLElement) {
        anteriorActivo.current.focus();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  // Trampa de foco: Tab/Shift+Tab se redirigen al primer/último tabbable.
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'Tab') return;

      const tabbables = dialogoRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'
      );
      if (!tabbables || tabbables.length === 0) {
        e.preventDefault();
        dialogoRef.current?.focus();
        return;
      }

      const first = tabbables[0];
      const last = tabbables[tabbables.length - 1];

      if (e.shiftKey) {
        // Shift+Tab: si estamos al principio, volver al final.
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        // Tab: si estamos al final, volver al principio.
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    []
  );

  if (!abierto) return null;

  const contenido = (
    <>
      {/* Overlay: clic aquí cierra */}
      <div
        className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-sm"
        onClick={onCerrar}
        aria-hidden="true"
      />
      {/* Diálogo */}
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={cn(
          'relative z-50 w-full max-w-lg rounded-xl border border-border bg-card shadow-xl',
          'focus:outline-none',
          'max-h-[90dvh] overflow-y-auto',
          className
        )}
      >
        {children}
      </div>
    </>
  );

  if (typeof document !== 'undefined') {
    return createPortal(contenido, document.body);
  }
  return null;
}

export function DialogoEncabezado({
  titulo,
  onCerrar,
}: {
  titulo: string;
  onCerrar: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
      <h2 className="font-serif text-lg font-medium text-card-foreground">{titulo}</h2>
      <button
        type="button"
        onClick={onCerrar}
        aria-label="Cerrar diálogo"
        autoFocus
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

export function DialogoCuerpo({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('px-6 py-4', className)}>{children}</div>;
}

export function DialogoPie({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-end gap-3 border-t border-border px-6 py-4', className)}>
      {children}
    </div>
  );
}
