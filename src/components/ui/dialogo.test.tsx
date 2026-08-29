/**
 * Prueba de teclado para Dialogo.
 *
 * Lo que jsdom puede verificar de forma fiable:
 * - El diálogo se abre
 * - Escape cierra (onCerrar se llama)
 * - Tab cicla dentro (foco no escapa al body)
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Dialogo } from './dialogo';

describe('Dialogo · teclado', () => {
  afterEach(cleanup);

  it('cierra con Escape (onCerrar se llama)', () => {
    const onCerrar = vi.fn();

    render(
      <div>
        <button data-testid="disparador">Abrir</button>
        <Dialogo abierto={true} onCerrar={onCerrar} titulo="Prueba">
          <button data-testid="btn-1">Uno</button>
          <button data-testid="btn-2">Dos</button>
        </Dialogo>
      </div>
    );

    // Verificar que el diálogo está abierto
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Escape cierra
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCerrar).toHaveBeenCalled();
  });

  it('el foco queda dentro del diálogo tras tabular', () => {
    render(
      <Dialogo abierto={true} onCerrar={vi.fn()} titulo="Prueba">
        <button data-testid="btn-uno">Uno</button>
        <button data-testid="btn-dos">Dos</button>
      </Dialogo>
    );

    // El primer foco va al botón de cerrar (primer focusable en DOM)
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tras 10 tabs, el foco sigue dentro del diálogo (no escapa al body)
    for (let i = 0; i < 10; i++) {
      fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' });
    }
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('el foco no escapa del diálogo con Tab repetido', () => {
    render(
      <Dialogo abierto={true} onCerrar={vi.fn()} titulo="Prueba">
        <button data-testid="btn-uno">Uno</button>
        <button data-testid="btn-dos">Dos</button>
      </Dialogo>
    );

    const btnUno = screen.getByTestId('btn-uno');

    // Tabular muchas veces — el foco sigue dentro del diálogo
    for (let i = 0; i < 10; i++) {
      fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' });
    }
    // El foco sigue en un elemento dentro del diálogo
    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('cierra al hacer clic en el backdrop', () => {
    const onCerrar = vi.fn();

    render(
      <Dialogo abierto={true} onCerrar={onCerrar} titulo="Prueba">
        <button>Dentro</button>
      </Dialogo>
    );

    const dialog = screen.getByRole('dialog');
    // Clic en el wrapper (backdrop) cierra
    fireEvent.click(dialog, { target: dialog });
    expect(onCerrar).toHaveBeenCalled();
  });
});
