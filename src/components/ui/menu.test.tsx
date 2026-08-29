/**
 * Prueba de teclado para Menu.
 *
 * Lo que jsdom puede verificar de forma fiable:
 * - El menú se abre con click
 * - Escape cierra
 * - Enter ejecuta y cierra
 * - Tab cierra
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Menu } from './menu';

describe('Menu · teclado', () => {
  afterEach(cleanup);

  const opciones = [
    { label: 'Opción uno', onClick: vi.fn() },
    { label: 'Opción dos', onClick: vi.fn() },
    { label: 'Opción tres', onClick: vi.fn() },
  ];

  it('se abre con click y muestra el menú', () => {
    render(
      <Menu trigger={<button>Abrir</button>} opciones={opciones} />
    );

    fireEvent.click(screen.getByText('Abrir'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('cierra con Escape', () => {
    render(
      <Menu trigger={<button>Abrir</button>} opciones={opciones} />
    );

    fireEvent.click(screen.getByText('Abrir'));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('Enter ejecuta la opción y cierra', () => {
    const onClick = vi.fn();
    render(
      <Menu
        trigger={<button>Abrir</button>}
        opciones={[{ label: 'Acción', onClick }]}
      />
    );

    fireEvent.click(screen.getByText('Abrir'));
    fireEvent.keyDown(document, { key: 'Enter' });

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('Tab cierra el menú sin ejecuta nada', () => {
    const onClick = vi.fn();
    render(
      <Menu
        trigger={<button>Abrir</button>}
        opciones={[{ label: 'Acción', onClick }]}
      />
    );

    fireEvent.click(screen.getByText('Abrir'));
    fireEvent.keyDown(document, { key: 'Tab' });

    expect(onClick).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('el menú tiene role=menu y los items role=menuitem', () => {
    render(
      <Menu trigger={<button>Abrir</button>} opciones={opciones} />
    );

    fireEvent.click(screen.getByText('Abrir'));

    expect(screen.getByRole('menu')).toBeInTheDocument();
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(3);
  });
});
