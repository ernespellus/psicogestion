/**
 * Casilla de verificación con estado indeterminado incluido.
 */
import { useRef, useEffect, type InputHTMLAttributes } from 'react';

interface CasillaProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Label visible */
  label: string;
  /** Estado indeterminado */
  indeterminate?: boolean;
  /** Texto de ayuda */
  ayuda?: string;
}

/**
 * Casilla de verificación WCAG 2.2 AA.
 *
 * Estados: unchecked (false), checked (true), indeterminate (null).
 * El estado indeterminate se marca con ref.current.indeterminate = true.
 */
export function Casilla({ label, indeterminate = false, ayuda, className = '', id, ...rest }: CasillaProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Actualizar indeterminate en el DOM real
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.indeterminate = indeterminate;
  }, [indeterminate]);

  const inputId = id ?? `casilla-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className={`group flex items-start gap-3 ${className}`}>
      {/* Input oculto real */}
      <input
        ref={inputRef}
        type="checkbox"
        id={inputId}
        aria-describedby={ayuda ? `${inputId}-ayuda` : undefined}
        className="sr-only peer"
        {...rest}
      />

      {/* Checkbox visual */}
      <div className="relative mt-0.5 flex h-5 w-5 shrink-0">
        {/* Fondo */}
        <div
          className={`
            peer-checked:bg-primary-500 peer-indeterminate:bg-primary-500
            peer-disabled:cursor-not-allowed peer-disabled:opacity-50
            peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2
            h-5 w-5 rounded border-2 border-slate-300 bg-white transition-colors
            peer-checked:border-primary-500 peer-indeterminate:border-primary-500
            peer-hover:border-slate-400
            group-focus-within:border-primary-400
          `}
          aria-hidden="true"
        />

        {/* Marca de verificación (check) */}
        <svg
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 transition-opacity peer-checked:opacity-100"
          width="12" height="12" viewBox="0 0 12 12" fill="none"
        >
          <path d="M2 6l2.5 2.5L10 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>

        {/* Guion (indeterminado) */}
        <svg
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 h-0.5 w-2.5 -translate-x-1/2 -translate-y-1/2 text-white opacity-0 transition-opacity peer-indeterminate:opacity-100"
          width="10" height="2" viewBox="0 0 10 2" fill="none"
        >
          <rect width="10" height="2" rx="1" fill="currentColor"/>
        </svg>

        {/* Foco visible */}
        <div className="absolute -inset-1 rounded peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-1" />
      </div>

      {/* Label */}
      <div className="flex flex-col">
        <label
          htmlFor={inputId}
          className="cursor-pointer text-sm text-slate-700 select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
        >
          {label}
        </label>
        {ayuda && (
          <p id={`${inputId}-ayuda`} className="mt-0.5 text-xs text-slate-500">
            {ayuda}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Grupo de casillas con estado "todos/ninguno".
 */
export function GrupoCasillas({
  label,
  opciones,
  value,
  onChange,
  ayuda,
}: {
  label: string;
  opciones: { value: string; label: string }[];
  value: string[];
  onChange?: (value: string[]) => void;
  ayuda?: string;
}) {
  const allChecked = opciones.every(o => value.includes(o.value));
  const someChecked = opciones.some(o => value.includes(o.value)) && !allChecked;

  const toggleAll = () => {
    if (allChecked) onChange?.([]);
    else onChange?.(opciones.map(o => o.value));
  };

  const toggle = (v: string) => {
    if (value.includes(v)) onChange?.(value.filter(x => x !== v));
    else onChange?.([...value, v]);
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{label}</legend>

      {/* Casilla "todos" */}
      <Casilla
        label={label}
        checked={allChecked}
        indeterminate={someChecked}
        onChange={toggleAll}
        ayuda={ayuda}
      />

      {/* Opciones */}
      <div className="ml-7 flex flex-col gap-1.5">
        {opciones.map(opcion => (
          <label key={opcion.value} className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={value.includes(opcion.value)}
              onChange={() => toggle(opcion.value)}
              className="h-4 w-4 rounded border-slate-300 text-primary-500 focus:ring-primary-500"
            />
            {opcion.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
