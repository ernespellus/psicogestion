import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Menu } from './menu';

function MenuEjemplo() {
  return (
    <Menu
      items={[
        { etiqueta: 'Acción uno', onClick: vi.fn() },
        { etiqueta: 'Acción dos', onClick: vi.fn() },
        { etiqueta: 'Deshabilitada', onClick: vi.fn(), disabled: true },
        { etiqueta: 'Eliminar', onClick: vi.fn(), destructivo: true },
      ]}
    />
  );
}

describe('Menu — primitiva accesible', () => {
  it('abre con click en el disparador y muestra los items', async () => {
    const user = userEvent.setup();
    render(<MenuEjemplo />);

    const disparador = screen.getByRole('button', { name: 'Abrir menú de acciones' });
    await user.click(disparador);

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Acción uno' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Acción dos' })).toBeInTheDocument();
  });

  it('navega con flechas y cierra con Escape, devolviendo foco al disparador', async () => {
    const user = userEvent.setup();
    render(<MenuEjemplo />);

    const disparador = screen.getByRole('button', { name: 'Abrir menú de acciones' });
    await user.click(disparador);

    // Flecha abajo: segundo item.
    await user.keyboard('{ArrowDown}');
    // Flecha arriba: vuelve al primero.
    await user.keyboard('{ArrowUp}');
    // Escape cierra.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(disparador).toHaveFocus();
  });

  it('ejecuta la acción y cierra al pulsar Enter sobre un item', async () => {
    const user = userEvent.setup();
    const onClick1 = vi.fn();
    render(
      <Menu
        items={[{ etiqueta: 'Acción', onClick: onClick1 }]}
      />
    );

    const disparador = screen.getByRole('button', { name: 'Abrir menú de acciones' });
    await user.click(disparador);
    await user.keyboard('{ArrowDown}'); // Ir al item.
    await user.keyboard('{Enter}');

    expect(onClick1).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('cierra con clic fuera', async () => {
    const user = userEvent.setup();
    render(<MenuEjemplo />);

    const disparador = screen.getByRole('button', { name: 'Abrir menú de acciones' });
    await user.click(disparador);
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
