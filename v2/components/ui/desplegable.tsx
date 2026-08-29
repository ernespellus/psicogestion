'use client';

import {
  useState,
  useRef,
  useEffect,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

type Opcion = {
  valor: string;
  etiqueta: string;
  disabled?: boolean;
};

type Props = {
  id: string;
  opciones: Opcion[];
  valor?: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
};

/**
 * Desplegable de selección accesible.
 *
 * Cumple: aria-expanded, aria-haspopup="listbox", aria-controls, aria-activedescendant,
 * role="combobox", role="listbox", role="option", cierre con Escape, click fuera cierra,
 * navegación con flechas, Enter selecciona, 44 px de objetivo táctil. 360 px responsivo.
 */
export function Desplegable({
  id,
  opciones,
  valor,
  onChange,
  placeholder = 'Seleccionar…',
  label,
  className,
}: Props) {
  const [abierto, setAbierto] = useState(false);
  // Indice -1 significa "recién abierto, no navegado todavía".
  const [indiceActivo, setIndiceActivo] = useState(-1);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  const valorSeleccionado = opciones.find((o) => o.valor === valor);

  const abrir = () => {
    setAbierto(true);
    // Marcar como recién abierto: la primera navegación NO avanza.
    setIndiceActivo(-1);
  };

  const cerrar = () => {
    setAbierto(false);
    setIndiceActivo(-1);
  };

  // Click fuera cierra.
  useEffect(() => {
    if (!abierto) return;
    const handle = (e: MouseEvent) => {
      if (!contenedorRef.current?.contains(e.target as Node)) {
        cerrar();
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [abierto]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cerrar();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!abierto) {
        abrir();
        return;
      }
      setIndiceActivo((prev) => {
        // Primera navegación tras abrir: posicionar en la selección actual sin avanzar.
        if (prev === -1) {
          // Navegar a la posición de selección actual o primera opción.
          const sel = valor !== undefined
            ? opciones.findIndex((o) => o.valor === valor)
            : opciones.findIndex((o) => !o.disabled);
          return sel === -1 ? 0 : sel;
        }
        // Navegación normal: avanzar.
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        let sig = prev + dir;
        // Saltar deshabilitados.
        while (sig >= 0 && sig < opciones.length && opciones[sig].disabled) {
          sig += dir;
        }
        // Límites con wrap.
        if (sig < 0) sig = opciones.filter((o) => !o.disabled).length - 1;
        if (sig >= opciones.length) sig = 0;
        const habilitadas = opciones.filter((o) => !o.disabled);
        const idxHabilitadas = habilitadas.findIndex((o) => opciones.indexOf(o) === sig);
        return idxHabilitadas === -1 ? prev : opciones.indexOf(habilitadas[idxHabilitadas]);
      });
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!abierto) {
        abrir();
        return;
      }
      // Si aún no se ha navegado (prev === -1), seleccionar la posición actual.
      const idx = indiceActivo === -1
        ? (valor !== undefined
            ? opciones.findIndex((o) => o.valor === valor)
            : opciones.findIndex((o) => !o.disabled))
        : indiceActivo;
      if (idx >= 0 && !opciones[idx].disabled) {
        onChange(opciones[idx].valor);
        cerrar();
      }
    }
  };

  const opcionesList = (
    <ul
      ref={listaRef}
      id={`${id}-list`}
      role="listbox"
      aria-label={label ?? placeholder}
      aria-activedescendant={
        indiceActivo >= 0 ? `${id}-option-${opciones[indiceActivo].valor}` : undefined
      }
      tabIndex={-1}
      className={cn(
        'absolute z-50 mt-1 min-w-full rounded-xl border border-border bg-card shadow-xl',
        'py-1 focus:outline-none',
        'max-h-60 overflow-y-auto',
        className
      )}
    >
      {opciones.map((opcion, i) => {
        const isSelected = opcion.valor === valor;
        const isActive = i === indiceActivo;
        return (
          <li
            key={opcion.valor}
            id={`${id}-option-${opcion.valor}`}
            role="option"
            aria-selected={isSelected}
            aria-disabled={opcion.disabled}
            onClick={() => {
              if (!opcion.disabled) {
                onChange(opcion.valor);
                cerrar();
              }
            }}
            onMouseEnter={() => setIndiceActivo(i)}
            className={cn(
              'relative flex cursor-pointer items-center gap-2 px-4 py-3 text-sm',
              'min-h-[44px]', // 44px táctil.
              'focus-visible:outline-none focus-visible:bg-muted',
              opcion.disabled && 'cursor-not-allowed opacity-40',
              isSelected && 'bg-secondary text-secondary-foreground font-medium',
              isActive && !isSelected && 'bg-muted'
            )}
          >
            {isSelected && (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
            {opcion.etiqueta}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div ref={contenedorRef} className="relative">
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-foreground">
          {label}
        </label>
      )}

      <button
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? `${id}-list` : undefined}
        onClick={() => (abierto ? cerrar() : abrir())}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-4 py-3',
          'text-sm text-foreground',
          'hover:border-ring/50',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          'min-h-[44px]' // 44px táctil.
        )}
      >
        <span className={valorSeleccionado ? 'text-foreground' : 'text-muted-foreground'}>
          {valorSeleccionado?.etiqueta ?? placeholder}
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn('shrink-0 text-muted-foreground transition-transform', abierto && 'rotate-180')}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {abierto &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div className="fixed inset-0 z-40" onClick={cerrar} aria-hidden="true" />
            <div className="relative z-50">{opcionesList}</div>
          </>,
          document.body
        )}
    </div>
  );
}
