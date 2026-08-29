/**
 * Menú de acciones con tabindex móvil, navegación con flechas y cierre con Escape.
 */
import { useEffect, useRef, useState, useCallback, type ReactNode } from 'react';

interface Opcion {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  separator?: boolean;
  danger?: boolean;
}

interface MenuProps {
  trigger: ReactNode;
  opciones: Opcion[];
  align?: 'left' | 'right';
}

export function Menu({ trigger, opciones, align = 'right' }: MenuProps) {
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(-1);
  const menuRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contenedorRef = useRef<HTMLDivElement>(null);

  // Índices de opciones activas (no deshabilitadas)
  const indicesHabilitados = opciones
    .map((o, i) => (o.disabled || o.separator ? -1 : i))
    .filter(i => i !== -1);

  const navegar = useCallback((direccion: 1 | -1) => {
    if (indicesHabilitados.length === 0) return;
    const idxActual = indicesHabilitados.indexOf(indiceActivo);
    const sigIdx = (idxActual + direccion + indicesHabilitados.length) % indicesHabilitados.length;
    const nuevoIdx = indicesHabilitados[sigIdx];
    setIndiceActivo(nuevoIdx);
    // Enfocar el elemento visualmente
    const item = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[sigIdx];
    item?.focus();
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
      case 'Home':
        e.preventDefault();
        if (indicesHabilitados.length > 0) {
          setIndiceActivo(indicesHabilitados[0]);
          menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
        }
        break;
      case 'End':
        e.preventDefault();
        if (indicesHabilitados.length > 0) {
          const last = indicesHabilitados[indicesHabilitados.length - 1];
          setIndiceActivo(last);
          const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
          items?.[items.length - 1]?.focus();
        }
        break;
      case 'Escape':
        e.preventDefault();
        cerrar();
        break;
      case 'Tab':
        cerrar();
        break;
      case 'Enter':
      case ' ':
        if (indiceActivo >= 0 && opciones[indiceActivo]) {
          e.preventDefault();
          opciones[indiceActivo].onClick();
          cerrar();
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

  const abrir = () => {
    setAbierto(true);
    triggerRef.current?.setAttribute('aria-expanded', 'true');
  };

  const cerrar = () => {
    setAbierto(false);
    setIndiceActivo(-1);
    triggerRef.current?.setAttribute('aria-expanded', 'false');
    triggerRef.current?.focus();
  };

  return (
    <div ref={contenedorRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={abierto}
        aria-controls="menu-lista"
        onClick={() => abierto ? cerrar() : abrir()}
        className="flex h-11 min-w-[44px] items-center justify-center rounded-lg px-3 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
      >
        {trigger}
      </button>

      {abierto && (
        <ul
          id="menu-lista"
          ref={menuRef}
          role="menu"
          aria-label="Acciones"
          tabIndex={0}
          className={`menu-dropdown absolute top-full z-[60] mt-1 min-w-[180px] rounded-xl border border-slate-200 bg-white py-1 shadow-xl outline-none
            ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {opciones.map((opcion, i) =>
            opcion.separator ? (
              <li key={`sep-${i}`} role="separator" className="my-1 border-t border-slate-100" />
            ) : (
              <li key={opcion.label} role="menuitem">
                <button
                  type="button"
                  disabled={opcion.disabled}
                  onClick={() => { opcion.onClick(); cerrar(); }}
                  onMouseEnter={() => {
                    setIndiceActivo(i);
                    (menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')[
                      indicesHabilitados.indexOf(i)
                    ])?.focus();
                  }}
                  aria-current={indiceActivo === i ? 'true' : undefined}
                  className={`
                    flex w-full items-center px-4 py-2.5 text-left text-sm transition-colors
                    disabled:cursor-not-allowed disabled:opacity-40
                    ${indiceActivo === i ? 'bg-slate-50 text-slate-900' : 'text-slate-700'}
                    ${opcion.danger ? (indiceActivo === i ? 'bg-red-50 text-red-700' : 'text-red-600') : ''}
                    focus-visible:outline-none focus-visible:bg-slate-50
                  `}
                >
                  {opcion.label}
                </button>
              </li>
            )
          )}
        </ul>
      )}
    </div>
  );
}
