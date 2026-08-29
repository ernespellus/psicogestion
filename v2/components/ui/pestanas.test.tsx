import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Pestanas } from './pestanas';

const pestanas = [
  { id: 'resumen', etiqueta: 'Resumen', contenido: <p>Contenido resumen</p> },
  {
    id: 'historial',
    etiqueta: 'Historial',
    contenido: <p>Contenido historial</p>,
  },
  {
    id: 'facturacion',
    etiqueta: 'Facturación',
    contenido: <p>Contenido facturación</p>,
    disabled: true,
  },
];

describe('Pestanas — primitiva accesible', () => {
  it('renderiza la pestaña activa y su panel', () => {
    render(<Pestanas pestanas={pestanas} />);
    const resumen = screen.getByRole('tab', { name: 'Resumen' });
    expect(resumen).toHaveAttribute('aria-selected', 'true');
    expect(resumen).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido resumen');
  });

  it('cambia de pestaña con click', async () => {
    const user = userEvent.setup();
    render(<Pestanas pestanas={pestanas} />);

    await user.click(screen.getByRole('tab', { name: 'Historial' }));
    expect(screen.getByRole('tab', { name: 'Historial' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido historial');
  });

  it('navega con flechas izq/der', async () => {
    render(<Pestanas pestanas={pestanas} />);

    const resumen = screen.getByRole('tab', { name: 'Resumen' });
    const historial = screen.getByRole('tab', { name: 'Historial' });

    // Enfocar manualmente la pestaña activa.
    resumen.focus();

    // Flecha derecha → Historial.
    fireEvent.keyDown(resumen, { key: 'ArrowRight' });
    expect(historial).toHaveAttribute('aria-selected', 'true');

    // Flecha izquierda → Resumen.
    fireEvent.keyDown(historial, { key: 'ArrowLeft' });
    expect(resumen).toHaveAttribute('aria-selected', 'true');
  });

  it('Home/End van a la primera/última pestaña', async () => {
    render(<Pestanas pestanas={pestanas} />);

    const resumen = screen.getByRole('tab', { name: 'Resumen' });
    const historial = screen.getByRole('tab', { name: 'Historial' });

    resumen.focus();

    // End → última no deshabilitada (Historial, índice 1).
    fireEvent.keyDown(resumen, { key: 'End' });
    expect(historial).toHaveAttribute('aria-selected', 'true');

    // Home → primera (Resumen).
    fireEvent.keyDown(historial, { key: 'Home' });
    expect(resumen).toHaveAttribute('aria-selected', 'true');
  });

  it('salta las pestañas deshabilitadas en navegación', async () => {
    render(<Pestanas pestanas={pestanas} />);

    const resumen = screen.getByRole('tab', { name: 'Resumen' });
    const historial = screen.getByRole('tab', { name: 'Historial' });

    resumen.focus();

    // Desde Resumen, flecha derecha → Historial (índice 1, salta disabled Facturación).
    fireEvent.keyDown(resumen, { key: 'ArrowRight' });
    expect(historial).toHaveAttribute('aria-selected', 'true');

    // Otra flecha derecha → sin wrap, permanece en Historial.
    fireEvent.keyDown(historial, { key: 'ArrowRight' });
    expect(historial).toHaveAttribute('aria-selected', 'true');
  });

  it('aria-controls conecta pestaña con panel', () => {
    render(<Pestanas pestanas={pestanas} />);
    const resumenTab = screen.getByRole('tab', { name: 'Resumen' });
    const panel = screen.getByRole('tabpanel');
    expect(resumenTab).toHaveAttribute('aria-controls', panel.id);
  });
});
