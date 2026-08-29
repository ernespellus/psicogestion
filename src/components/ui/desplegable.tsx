/**
 * Desplegable de selección con aria-expanded y teclado completo.
 */
import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';

interface Opcion {
  value: string;
  label: string;
  disabled?: boolean;
}

interface DesplegableProps {
  opciones: Opcion[];
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  label: string;
  disabled?: boolean;
  className?: string;
}

export function Desplegable({
  opciones,
  value,
  onChange,
  placeholder = 'Seleccionar…',
  label,
  disabled = false,
  className = '',
}: DesplegableProps) {
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(-1);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const seleccionada = opciones.find(o => o.value === value);

  // Índices de opciones habilitadas
  const indicesHabilitados = opciones
    .map((o, i) => (o.disabled ? -1 : i))
    .filter(i => i !== -1);

  const seleccionar = (val: string) => {
    onChange?.(val);
    setAbierto(false);
    triggerRef.current?.focus();
  };

  const navegar = useCallback((direccion: 1 | -1) => {
    if (indicesHabilitados.length === 0) return;
    const idxActual = indicesHabilitados.indexOf(indiceActivo);
    const sigIdx = (idxActual + direccion + indicesHabilitados.length) % indicesHabilitados.length;
    const nuevoIdx = indicesHabilitados[sigIdx];
    setIndiceActivo(nuevoIdx);
    const items = listaRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    items?.[sigIdx]?.focus();
  }, [indiceActivo, indicesHabilitados]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!abierto) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        navegar(1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        navegar(-1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (indiceActivo >= 0 && opciones[indiceActivo]) {
          seleccionar(opciones[indiceActivo].value);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setAbierto(false);
        triggerRef.current?.focus();
        break;
      case 'Tab':
        setAbierto(false);
        break;
      case 'Home':
        e.preventDefault();
        if (indicesHabilitados.length > 0) {
          setIndiceActivo(indicesHabilitados[0]);
          listaRef.current?.querySelector<HTMLElement>('[role="option"]')?.focus();
        }
        break;
      case 'End':
        e.preventDefault();
        if (indicesHabilitados.length > 0) {
          const last = indicesHabilitados[indicesHabilitados.length - 1];
          setIndiceActivo(last);
          const items = listaRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
          items?.[items.length - 1]?.focus();
        }
        break;
    }
  }, [abierto, indiceActivo, opciones, navegar, indicesHabilitados]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  useEffect(() => {
    if (!abierto) return;
    const handler = (e: MouseEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [abierto]);

  useEffect(() => {
    if (abierto && indicesHabilitados.length > 0) {
      setIndiceActivo(indicesHabilitados[0]);
    }
  }, [abierto, indicesHabilitados]);

  return (
    <div ref={contenedorRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-labelledby="desplegable-label"
        aria-controls="desplegable-lista"
        disabled={disabled}
        onClick={() => !disabled && setAbierto(v => !v)}
        className={`
          flex h-11 w-full min-w-[200px] items-center justify-between gap-2 rounded-lg
          border border-slate-300 bg-white px-4 py-2.5 text-left text-sm
          transition-colors
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2
          disabled:cursor-not-allowed disabled:opacity-50
          ${abierto ? 'border-primary-400 ring-1 ring-primary-400' : 'hover:border-slate-400'}
        `}
      >
        <span id="desplegable-label" className="sr-only">{label}</span>
        <span className={seleccionada ? 'text-slate-900' : 'text-slate-400'}>
          {seleccionada?.label ?? placeholder}
        </span>
        {/* Flecha */}
        <svg
          aria-hidden="true"
          width="16" height="16" viewBox="0 0 16 16" fill="none"
          className={`shrink-0 text-slate-400 transition-transform ${abierto ? 'rotate-180' : ''}`}
        >
          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {abierto && (
        <ul
          id="desplegable-lista"
          ref={listaRef}
          role="listbox"
          aria-label={label}
          tabIndex={0}
          className="absolute top-full z-[60] mt-1 min-w-full rounded-xl border border-slate-200 bg-white py-1 shadow-xl outline-none"
        >
          {opciones.map((opcion, i) => (
            <li
              key={opcion.value}
              role="option"
              aria-selected={opcion.value === value}
              aria-disabled={opcion.disabled}
              onClick={() => !opcion.disabled && seleccionar(opcion.value)}
              onMouseEnter={() => {
                setIndiceActivo(i);
                listaRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[
                  indicesHabilitados.indexOf(i)
                ]?.focus();
              }}
              className={`
                flex cursor-pointer items-center px-4 py-2.5 text-sm transition-colors
                disabled:cursor-not-allowed disabled:opacity-40
                ${indiceActivo === i ? 'bg-slate-50 text-slate-900' : 'text-slate-700'}
                ${opcion.value === value ? 'font-medium text-primary-600' : ''}
              `}
            >
              {opcion.label}
              {opcion.value === value && (
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" className="ml-auto">
                  <path d="M3 8l3.5 3.5L13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
