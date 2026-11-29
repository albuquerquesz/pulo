import { render, screen } from '@testing-library/react';

import { Gaveta } from './Gaveta';

describe('Gaveta', () => {
  test('o foco entra ao abrir e volta ao gatilho ao fechar', () => {
    const tela = (aberta: boolean) => (
      <>
        <button type="button">Abrir</button>
        <Gaveta aberta={aberta} onFechar={vi.fn()} rotulo="Editar perfil">
          corpo
        </Gaveta>
      </>
    );
    const { rerender } = render(tela(false));
    screen.getByRole('button', { name: 'Abrir' }).focus();
    rerender(tela(true));
    const gaveta = screen.getByRole('dialog', { name: 'Editar perfil' });
    expect(document.activeElement).toBe(gaveta);
    // Sem transição de visibilidade ao abrir: o navegador recusaria o foco num painel ainda invisível.
    expect(gaveta.className).not.toContain('transition-[translate,visibility]');
    rerender(tela(false));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Abrir' }));
  });
});
