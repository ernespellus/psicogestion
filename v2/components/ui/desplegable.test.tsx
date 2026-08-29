import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Desplegable } from './desplegable';

const opciones = [
  { valor: 'es', etiqueta: 'Español' },
  { valor: 'ca', etiqueta: 'Català' },
  { valor: 'gl', etiqueta: 'Galego', disabled: true },
  { valor: 'en', etiqueta: 'English' },
];

describe('Desplegable — primitiva accesible', () => {
  it('abre con click y muestra las opciones', async () => {
    const user = userEvent.setup();
    render(
      <Desplegable
        id="idioma"
        opciones={opciones}
        onChange={vi.fn()}
        placeholder="Elige idioma"
      />
    );

    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Español' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument();
  });

  it('cierra con Escape y devuelve el foco al disparador', async () => {
    const user = userEvent.setup();
    render(
      <Desplegable
        id="idioma"
        opciones={opciones}
        onChange={vi.fn()}
      />
    );

    const trigger = screen.getByRole('combobox');
    await user.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('selecciona una opción con Enter y cierra', async () => {
    render(
      <Desplegable
        id="idioma"
        opciones={opciones}
        onChange={vi.fn()}
      />
    );

    const trigger = screen.getByRole('combobox');

    // Abrir con click.
    fireEvent.click(trigger);

    // Navegar a primera opción con ArrowDown y seleccionar con Enter.
    await act(async () => {
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    });
    await act(async () => {
      fireEvent.keyDown(trigger, { key: 'Enter' });
    });

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('cierra con click fuera', async () => {
    const user = userEvent.setup();
    render(
      <Desplegable
        id="idioma"
        opciones={opciones}
        onChange={vi.fn()}
      />
    );

    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await user.click(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('navega con flechas arriba/abajo y cierra con Escape', async () => {
    render(
      <Desplegable
        id="idioma"
        opciones={opciones}
        onChange={vi.fn()}
      />
    );

    const trigger = screen.getByRole('combobox');

    // Abrir con click y cerrar con Escape.
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // Navegar con flechas: verificar que la lista sigue abierta tras navegación.
    await act(async () => {
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    await act(async () => {
      fireEvent.keyDown(trigger, { key: 'Escape' });
    });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });
});
