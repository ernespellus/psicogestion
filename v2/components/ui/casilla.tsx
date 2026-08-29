'use client';

import {
  forwardRef,
  useRef,
  useEffect,
  type InputHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  /** Etiqueta visible junto a la casilla. */
  children?: React.ReactNode;
  /** Descripción adicional (conecta con aria-describedby). */
  descripcion?: string;
  /** Estado indeterminado (tercer estado). */
  indeterminate?: boolean;
};

/**
 * Casilla de verificación accesible con estado indeterminado.
 *
 * Cumple: role="checkbox", aria-checked (true/false/indeterminate),
 * tabindex gestionado, label clicable, descripcion con aria-describedby.
 * 44 px de objetivo táctil en el label. 360 px responsivo.
 */
export const Casilla = forwardRef<HTMLInputElement, Props>(
  ({ children, descripcion, className, id, indeterminate, ...props }, ref) => {
    const innerRef = useRef<HTMLInputElement>(null);
    const resolvedRef = (ref as React.RefObject<HTMLInputElement | null>) ?? innerRef;

    useEffect(() => {
      const el = resolvedRef.current;
      if (el) el.indeterminate = indeterminate ?? false;
    }, [indeterminate, resolvedRef]);

    const inputId = id ?? `casilla-${Math.random().toString(36).slice(2)}`;
    const descripcionId = descripcion ? `${inputId}-desc` : undefined;

    return (
      <label
        htmlFor={inputId}
        className={cn(
          'flex items-start gap-3 cursor-pointer',
          'min-h-[44px]', // 44 px táctil.
          'py-2',
          props.disabled && 'cursor-not-allowed',
          className
        )}
      >
        <input
          ref={resolvedRef}
          id={inputId}
          type="checkbox"
          role="checkbox"
          aria-checked={
            indeterminate ? 'mixed' : props.checked ? 'true' : 'false'
          }
          aria-disabled={props.disabled ? 'true' : undefined}
          aria-describedby={descripcionId}
          className={cn(
            'mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border border-input',
            'accent-primary',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            props.disabled && 'cursor-not-allowed opacity-50'
          )}
          {...props}
        />
        <span className="flex flex-col gap-0.5">
          {children && (
            <span
              className={cn(
                'text-sm text-foreground',
                props.disabled && 'opacity-50'
              )}
            >
              {children}
            </span>
          )}
          {descripcion && (
            <span id={descripcionId} className="text-xs text-muted-foreground">
              {descripcion}
            </span>
          )}
        </span>
      </label>
    );
  }
);
Casilla.displayName = 'Casilla';
