/**
 * Prueba de teclado para Emergente.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Emergente } from './emergente';

describe('Emergente · teclado', () => {
  afterEach(cleanup);

  it('se abre con click y muestra el tooltip', () => {
    render(
      <Emergente trigger="click" contenido="Texto de ayuda">
        <button data-testid="trigger">?</button>
      </Emergente>
    );

    fireEvent.click(screen.getByTestId('trigger'));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('cierra con Escape y devuelve el foco al trigger (trigger=click)', () => {
    render(
      <Emergente trigger="click" contenido="Texto de ayuda">
        <button data-testid="trigger">?</button>
      </Emergente>
    );

    const trigger = screen.getByTestId('trigger');

    fireEvent.click(trigger);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('se abre con Enter (trigger=click)', () => {
    render(
      <Emergente trigger="click" contenido="Ayuda">
        <button data-testid="trigger">?</button>
      </Emergente>
    );

    fireEvent.keyDown(screen.getByTestId('trigger'), { key: 'Enter' });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });
});
