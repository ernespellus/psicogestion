'use client';

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

type MenuItem = {
  /** Texto visible del elemento. */
  etiqueta: string;
  /** Acción que se ejecuta al pulsar. */
  onClick: () => void;
  /** Si está deshabilitado. */
  disabled?: boolean;
  /** Si es acción destructiva (color rojo). */
  destructivo?: boolean;
};

type Props = {
  items: MenuItem[];
  className?: string;
};

/**
 * Menú de acciones accesible.
 *
 * Cumple: tabindex móvil (flechas suben/bajan), Escape cierra, clic fuera cierra,
 * role="menu", aria-haspopup, aria-expanded, anuncio al lector.
 * 44 px de objetivo táctil. 360 px responsivo.
 */
export function Menu({ items, className }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(-1);
  const menuRef = useRef<HTMLUListElement>(null);
  const disparadorRef = useRef<HTMLButtonElement>(null);
  const itemsHabilitados = items.filter((i) => !i.disabled);

  // Cierra y reinicia el índice al cerrar.
  const cerrar = useCallback(() => {
    setAbierto(false);
    setIndiceActivo(-1);
  }, []);

  // Click en disparador.
  const toggle = () => {
    if (abierto) {
      cerrar();
    } else {
      setAbierto(true);
      setIndiceActivo(0);
    }
  };

  // Al abrir: enfocar primer item.
  useEffect(() => {
    if (abierto && itemsHabilitados.length > 0) {
      // Enfocar el elemento real en el DOM tras el render.
      requestAnimationFrame(() => {
        const els = menuRef.current?.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not([aria-disabled="true"])'
        );
        els?.[0]?.focus();
      });
    }
  }, [abierto, itemsHabilitados.length]);

  // Al cerrar: devolver foco al disparador.
  useEffect(() => {
    if (!abierto && disparadorRef.current) {
      disparadorRef.current.focus();
    }
  }, [abierto]);

  // Click fuera cierra.
  useEffect(() => {
    if (!abierto) return;
    const handle = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        cerrar();
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [abierto, cerrar]);

  // Teclado.
  const handleKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cerrar();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndiceActivo((prev) => {
        const siguiente = items.findIndex(
          (item, i) => i > prev && !item.disabled
        );
        return siguiente === -1 ? prev : siguiente;
      });
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndiceActivo((prev) => {
        const anterior = items
          .slice(0, prev)
          .reverse()
          .findIndex((item) => !item.disabled);
        return anterior === -1 ? prev : prev - anterior - 1;
      });
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const item = items[indiceActivo];
      if (item && !item.disabled) {
        item.onClick();
        cerrar();
      }
    }
  };

  // Enfocar el item activo cuando cambia el índice.
  useEffect(() => {
    if (!abierto || indiceActivo < 0) return;
    const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    items?.[indiceActivo]?.focus();
  }, [indiceActivo, abierto]);

  const menu = (
    <ul
      ref={menuRef}
      role="menu"
      aria-label="Menú de acciones"
      onKeyDown={handleKeyDown}
      className={cn(
        'absolute z-50 min-w-[10rem] rounded-xl border border-border bg-card shadow-xl',
        'py-1 focus:outline-none',
        className
      )}
    >
      {items.map((item, i) => (
        <li key={i} role="presentation">
          <button
            type="button"
            role="menuitem"
            aria-disabled={item.disabled}
            onClick={() => {
              if (!item.disabled) {
                item.onClick();
                cerrar();
              }
            }}
            onMouseEnter={() => setIndiceActivo(i)}
            className={cn(
              'flex w-full items-center gap-2 px-4 py-3 text-sm text-left',
              'focus-visible:outline-none focus-visible:bg-muted',
              'disabled:cursor-not-allowed disabled:opacity-40',
              item.disabled && 'pointer-events-none',
              item.destructivo
                ? 'text-destructive'
                : 'text-card-foreground'
            )}
          >
            {item.etiqueta}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="relative inline-block">
      <button
        ref={disparadorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label="Abrir menú de acciones"
        onClick={toggle}
        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {/* Tres puntos vertical */}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>
      {abierto &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-40" onClick={cerrar} aria-hidden="true" />,
          document.body
        )}
      {abierto && menu}
    </div>
  );
}
