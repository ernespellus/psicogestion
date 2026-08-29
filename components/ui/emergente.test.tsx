import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Emergente } from './emergente';

describe('Emergente — primitiva accesible', () => {
  it('abre con click y muestra el contenido', async () => {
    const user = userEvent.setup();
    render(
      <Emergente contenido={<p>Texto de emergencia</p>}>
        <button aria-label="Mostrar ayuda">?</button>
      </Emergente>
    );

    await user.click(screen.getByRole('button', { name: 'Mostrar ayuda' }));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    expect(screen.getByText('Texto de emergencia')).toBeInTheDocument();
  });

  it('cierra con Escape y devuelve el foco', async () => {
    const user = userEvent.setup();
    render(
      <Emergente contenido={<p>Ayuda</p>}>
        <button aria-label="Mostrar ayuda">?</button>
      </Emergente>
    );

    const btn = screen.getByRole('button', { name: 'Mostrar ayuda' });
    await user.click(btn);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    expect(btn).toHaveFocus();
  });

  it('cierra con clic fuera', async () => {
    const user = userEvent.setup();
    render(
      <Emergente contenido={<p>Ayuda</p>}>
        <button aria-label="Mostrar ayuda">?</button>
      </Emergente>
    );

    await user.click(screen.getByRole('button', { name: 'Mostrar ayuda' }));
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    await user.click(document.body);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('toggle cierra si ya está abierto', async () => {
    const user = userEvent.setup();
    render(
      <Emergente contenido={<p>Ayuda</p>}>
        <button aria-label="Mostrar ayuda">?</button>
      </Emergente>
    );

    const btn = screen.getByRole('button', { name: 'Mostrar ayuda' });
    await user.click(btn);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
    await user.click(btn);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
