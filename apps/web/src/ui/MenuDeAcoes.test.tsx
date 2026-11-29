import { act, fireEvent, render, screen } from '@testing-library/react';

import { MenuDeAcoes } from './MenuDeAcoes';

describe('MenuDeAcoes', () => {
  test('abre com as ações, escolhe uma e fecha; Esc fecha sem vazar', () => {
    const editar = vi.fn();
    const fora = vi.fn();
    render(
      <div onKeyDown={fora}>
        <MenuDeAcoes rotulo="Ações" acoes={[{ rotulo: 'Editar', icone: '✏️', onEscolher: editar }, { rotulo: 'Arquivar', icone: '📦', onEscolher: vi.fn() }]} />
      </div>,
    );
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ações' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar' }));
    expect(editar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ações' }));
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Editar' }), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(fora).not.toHaveBeenCalled();
  });

  test('fecha quando o foco sai com o Tab; Esc no botão de abrir também fecha', () => {
    render(
      <>
        <MenuDeAcoes rotulo="Ações" acoes={[{ rotulo: 'Editar', icone: '✏️', onEscolher: vi.fn() }]} />
        <button type="button">Depois</button>
      </>,
    );
    const botao = screen.getByRole('button', { name: 'Ações' });
    fireEvent.click(botao);
    act(() => botao.focus());
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(botao, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(botao);
    act(() => screen.getByRole('button', { name: 'Depois' }).focus());
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
