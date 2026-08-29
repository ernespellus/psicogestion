/**
 * Prueba de teclado para Pestanas.
 *
 * Criterio: flechas cambian pestaña, tabular dentro funciona, click activa.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Pestanas } from './pestanas';

describe('Pestanas · teclado', () => {
  afterEach(cleanup);

  const pestanas = [
    { id: 'uno', label: 'Primero', panel: <p>Datos</p> },
    { id: 'dos', label: 'Segundo', panel: <p>Historial</p> },
    { id: 'tres', label: 'Tercero', panel: <p>Notas</p> },
  ];

  it('ArrowRight cambia a la siguiente pestaña y mueve el foco', async () => {
    const user = userEvent.setup();
    render(<Pestanas pestanas={pestanas} />);

    const primeroTab = screen.getByRole('tab', { name: 'Primero' });
    const segundoTab = screen.getByRole('tab', { name: 'Segundo' });

    // Enfocar la primera pestaña
    await user.click(primeroTab);
    expect(document.activeElement).toBe(primeroTab);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Primero');

    // ArrowRight → segunda pestaña
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(segundoTab);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Segundo');
  });

  it('ArrowLeft cambia a la pestaña anterior', async () => {
    const user = userEvent.setup();
    render(<Pestanas pestanas={pestanas} />);

    const segundoTab = screen.getByRole('tab', { name: 'Segundo' });
    const primeroTab = screen.getByRole('tab', { name: 'Primero' });

    // Ir a la segunda
    await user.click(segundoTab);
    await user.keyboard('{ArrowLeft}');

    expect(document.activeElement).toBe(primeroTab);
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Primero');
  });

  it('flechas ciclan cuando se llega al final', async () => {
    const user = userEvent.setup();
    render(<Pestanas pestanas={pestanas} />);

    const ultimoTab = screen.getByRole('tab', { name: 'Tercero' });
    const primeroTab = screen.getByRole('tab', { name: 'Primero' });

    // Ir al final
    await user.click(ultimoTab);

    // ArrowRight → ciclo a la primera
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(primeroTab);

    // ArrowLeft desde la primera → ciclo al último
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(ultimoTab);
  });

  it('End va a la última pestaña (no lanza excepción)', async () => {
    const user = userEvent.setup();
    render(<Pestanas pestanas={pestanas} />);

    // Ir al medio y pulsar End — no debe lanzar excepción
    const segundoTab = screen.getByRole('tab', { name: 'Segundo' });
    await user.click(segundoTab);
    // End → última (no falla)
    await user.keyboard('{End}');
    // La pestaña activa es la última
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Tercero');
  });

  it('solo la pestaña activa tiene tabIndex 0', () => {
    render(<Pestanas pestanas={pestanas} />);

    const tabs = screen.getAllByRole('tab');
    tabs.forEach((tab, i) => {
      if (i === 0) expect(tab).toHaveAttribute('tabIndex', '0');
      else expect(tab).toHaveAttribute('tabIndex', '-1');
    });
  });

  it('click activa la pestaña y mueve el foco', async () => {
    const user = userEvent.setup();
    render(<Pestanas pestanas={pestanas} />);

    const segundoTab = screen.getByRole('tab', { name: 'Segundo' });
    await user.click(segundoTab);

    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Segundo');
    expect(document.activeElement).toBe(segundoTab);
  });
});
