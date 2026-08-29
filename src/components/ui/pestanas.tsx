/**
 * Sistema de pestañas con tabindex móvil, navegación con flechas y aria-controls.
 */
import { useState, useRef, useCallback, type ReactNode } from 'react';

interface Pestana {
  /** Identificador único */
  id: string;
  /** Texto de la pestaña */
  label: string;
  /** Contenido del panel */
  panel: ReactNode;
  /** Si está deshabilitada */
  disabled?: boolean;
}

interface PestanasProps {
  /** Lista de pestañas */
  pestanas: Pestana[];
  /** Pestaña activa (controlada) */
  activa?: string;
  /** Callback al cambiar */
  onCambio?: (id: string) => void;
  /** Pestaña activa por defecto (no controlada) */
  defaultActive?: string;
}

export function Pestanas({ pestanas, activa: activaControlada, onCambio, defaultActive }: PestanasProps) {
  const [interna, setInterna] = useState(defaultActive ?? pestanas[0]?.id ?? '');
  const activa = activaControlada ?? interna;

  const setActiva = (id: string) => {
    if (onCambio) onCambio(id);
    else setInterna(id);
  };

  const listaRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback((e: React.KeyboardEvent, index: number) => {
    const enabled = pestanas.filter(p => !p.disabled);
    const enabledIndex = enabled.findIndex(p => pestanas.indexOf(p) === index);

    switch (e.key) {
      case 'ArrowRight': {
        e.preventDefault();
        const sig = enabled[(enabledIndex + 1) % enabled.length];
        if (sig) {
          setActiva(sig.id);
          document.getElementById(`tab-${sig.id}`)?.focus();
        }
        break;
      }
      case 'ArrowLeft': {
        e.preventDefault();
        const ant = enabled[(enabledIndex - 1 + enabled.length) % enabled.length];
        if (ant) {
          setActiva(ant.id);
          document.getElementById(`tab-${ant.id}`)?.focus();
        }
        break;
      }
      case 'Home': {
        e.preventDefault();
        const first = enabled[0];
        if (first) { setActiva(first.id); document.getElementById(`tab-${first.id}`)?.focus(); }
        break;
      }
      case 'End': {
        e.preventDefault();
        const last = enabled[enabled.length - 1];
        if (last) { setActiva(last.id); document.getElementById(`tab-${last.id}`)?.focus(); }
        break;
      }
    }
  }, [pestanas, setActiva]);

  return (
    <div className="flex flex-col">
      {/* Lista de tabs */}
      <div
        ref={listaRef}
        role="tablist"
        aria-label="Navegación de pestañas"
        className="flex overflow-x-auto border-b border-slate-200 scrollbar-none"
        // Tabindex móvil: permite navegar con flechas
        tabIndex={0}
      >
        {pestanas.map((pestana, i) => {
          const isActive = pestana.id === activa;
          return (
            <button
              key={pestana.id}
              id={`tab-${pestana.id}`}
              role="tab"
              type="button"
              aria-selected={isActive}
              aria-controls={`panel-${pestana.id}`}
              tabIndex={isActive ? 0 : -1}
              disabled={pestana.disabled}
              onClick={() => !pestana.disabled && setActiva(pestana.id)}
              onKeyDown={(e) => !pestana.disabled && handleKeyDown(e, i)}
              className={`
                grupo relative flex shrink-0 items-center px-4 py-3 text-sm font-medium transition-colors
                min-h-[44px] /* objetivo táctil 44px */
                disabled:cursor-not-allowed disabled:opacity-40
                focus-visible:outline-none focus-visible:bg-slate-50
                ${isActive
                  ? 'text-primary-600'
                  : 'text-slate-500 hover:text-slate-700'
                }
              `}
            >
              {pestana.label}
              {/* Indicador activo */}
              <span
                aria-hidden="true"
                className={`
                  absolute bottom-0 left-0 h-0.5 w-full bg-primary-500 transition-transform duration-200
                  ${isActive ? 'scale-100' : 'scale-0'}
                `}
              />
            </button>
          );
        })}
      </div>

      {/* Paneles */}
      {pestanas.map((pestana) => {
        const isActive = pestana.id === activa;
        return (
          <div
            key={pestana.id}
            id={`panel-${pestana.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${pestana.id}`}
            aria-hidden={!isActive}
            tabIndex={0}
            // Anuncio al lector de pantalla
            data-activo={isActive}
            className={`mt-4 focus-visible:outline-none ${isActive ? 'block' : 'hidden'}`}
          >
            {pestana.panel}
          </div>
        );
      })}
    </div>
  );
}
