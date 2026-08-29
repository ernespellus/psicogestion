import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Dialogo, DialogoEncabezado, DialogoCuerpo, DialogoPie } from './dialogo';

function DialogoMinimo() {
  const [abierto, setAbierto] = useState(false);
  return (
    <div>
      <button onClick={() => setAbierto(true)} data-testid="abrir-btn">
        Abrir
      </button>
      <Dialogo abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Diálogo de prueba">
        <DialogoEncabezado titulo="Diálogo de prueba" onCerrar={() => setAbierto(false)} />
        <DialogoCuerpo><p>Contenido</p></DialogoCuerpo>
        <DialogoPie>
          <button onClick={() => setAbierto(false)}>Cancelar</button>
          <button>Aceptar</button>
        </DialogoPie>
      </Dialogo>
    </div>
  );
}

describe('Dialogo — primitiva accesible', () => {
  it('abre con click y cierra con Escape', async () => {
    const user = userEvent.setup();
    render(<DialogoMinimo />);

    // Tab al disparador.
    await user.tab();
    expect(screen.getByTestId('abrir-btn')).toHaveFocus();

    // Click abre.
    await user.click(screen.getByTestId('abrir-btn'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Escape cierra el diálogo (funciona desde cualquier foco dentro del diálogo).
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cierra con clic en el overlay', async () => {
    const user = userEvent.setup();
    render(<DialogoMinimo />);

    await user.click(screen.getByTestId('abrir-btn'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    const overlay = document.body.querySelector('[aria-hidden="true"]') as HTMLElement;
    await user.click(overlay);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('el foco queda atrapado dentro mientras está abierto', async () => {
    const user = userEvent.setup();
    render(<DialogoMinimo />);

    await user.click(screen.getByTestId('abrir-btn'));

    for (let i = 0; i < 5; i++) {
      await user.tab();
    }

    expect(screen.getByRole('button', { name: 'Aceptar' })).toHaveFocus();
  });
});
