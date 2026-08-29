import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Casilla } from './casilla';

describe('Casilla — primitiva accesible', () => {
  it('renderiza y responde a clicks', async () => {
    render(<Casilla>Acepto los términos</Casilla>);
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).not.toBeChecked();

    await userEvent.click(checkbox);
    expect(checkbox).toBeChecked();
  });

  it('comunica estado indeterminado con aria-checked="mixed"', () => {
    const { rerender } = render(<Casilla indeterminate>Acción parcial</Casilla>);
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toHaveAttribute('aria-checked', 'mixed');
    expect(checkbox).toHaveProperty('indeterminate', true);

    rerender(<Casilla checked>Acción completa</Casilla>);
    expect(screen.getByRole('checkbox')).toHaveAttribute('aria-checked', 'true');
  });

  it('tiene label clicable y conecta con aria-describedby', async () => {
    render(
      <Casilla descripcion="Te informamos de que tus datos se usarán para X">
        Acepto el tratamiento de datos
      </Casilla>
    );
    const checkbox = screen.getByRole('checkbox');
    const label = screen.getByText('Acepto el tratamiento de datos');

    expect(checkbox).toHaveAttribute(
      'aria-describedby',
      expect.stringContaining('desc')
    );
    await userEvent.click(label);
    expect(checkbox).toBeChecked();
  });

  it('deshabilitada no responde a clicks y tiene aria-disabled', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Casilla disabled onChange={onChange}>Acción deshabilitada</Casilla>);
    const checkbox = screen.getByRole('checkbox');

    expect(checkbox).toBeDisabled();
    expect(checkbox).toHaveAttribute('aria-disabled', 'true');

    await user.click(checkbox);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('es navegable con teclado (Tab + Space)', async () => {
    const user = userEvent.setup();
    render(<Casilla>Casilla navegable</Casilla>);
    const checkbox = screen.getByRole('checkbox');

    await user.tab();
    expect(checkbox).toHaveFocus();

    await user.keyboard(' '); // Space activa la casilla.
    expect(checkbox).toBeChecked();

    await user.keyboard(' ');
    expect(checkbox).not.toBeChecked();
  });
});
