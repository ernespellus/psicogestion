/**
 * Prueba de teclado para Desplegable.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Desplegable } from './desplegable';

describe('Desplegable · teclado', () => {
  afterEach(cleanup);

  const opciones = [
    { value: 'a', label: 'Opción A' },
    { value: 'b', label: 'Opción B' },
    { value: 'c', label: 'Opción C' },
  ];

  it('se abre con click y muestra la lista', () => {
    render(
      <Desplegable opciones={opciones} label="Seleccionar" />
    );

    fireEvent.click(screen.getByRole('combobox'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('cierra con Escape', () => {
    render(
      <Desplegable opciones={opciones} label="Seleccionar" />
    );

    fireEvent.click(screen.getByRole('combobox'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('el valor seleccionado se muestra en el trigger', () => {
    render(
      <Desplegable opciones={opciones} value="b" label="Seleccionar" />
    );

    expect(screen.getByText('Opción B')).toBeInTheDocument();
  });

  it('muestra todas las opciones en la lista', () => {
    render(
      <Desplegable opciones={opciones} label="Seleccionar" />
    );

    fireEvent.click(screen.getByRole('combobox'));
    const items = screen.getAllByRole('option');
    expect(items).toHaveLength(3);
  });
});
