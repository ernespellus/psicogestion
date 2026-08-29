/**
 * Prueba de teclado para Casilla.
 *
 * Lo que jsdom puede verificar:
 * - Renderiza con role=checkbox
 * - Label clickeable marca el checkbox
 * - onChange se llama al cambiar
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Casilla, GrupoCasillas } from './casilla';

describe('Casilla · accesible', () => {
  afterEach(cleanup);

  it('renderiza con role=checkbox', () => {
    render(<Casilla label="Aceptar términos" />);
    expect(screen.getByRole('checkbox')).toBeInTheDocument();
  });

  it('el label es clickeable y marca el checkbox', () => {
    render(<Casilla label="Aceptar" />);

    fireEvent.click(screen.getByText('Aceptar'));
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('onChange se llama al cambiar', () => {
    const onChange = vi.fn();
    render(<Casilla label="Aceptar" onChange={onChange} />);

    fireEvent.click(screen.getByText('Aceptar'));
    expect(onChange).toHaveBeenCalled();
  });

  it('GrupoCasillas: marca/desmarca todos con el checkbox padre', () => {
    const onChange = vi.fn();
    render(
      <GrupoCasillas
        label="Seleccionar todo"
        opciones={[
          { value: 'a', label: 'Opción A' },
          { value: 'b', label: 'Opción B' },
        ]}
        value={[]}
        onChange={onChange}
      />
    );

    // El primer checkbox (padre) tiene label "Seleccionar todo"
    const padre = screen.getAllByRole('checkbox')[0];
    fireEvent.click(padre);

    expect(onChange).toHaveBeenCalledWith(['a', 'b']);
  });
});
