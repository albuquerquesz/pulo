import { act, fireEvent, render, screen } from '@testing-library/react';

import { ehUmEmoji } from '@pulo/core/domain/emoji';

import { Modal } from './Modal';
import { GRUPOS_DE_ICONES, SeletorDeIcone } from './SeletorDeIcone';

describe('SeletorDeIcone', () => {
  test('todo emoji da grade passa na regra de um emoji só', () => {
    const todos = GRUPOS_DE_ICONES.flatMap((g) => [...g.emojis]);
    expect(todos.filter((e) => !ehUmEmoji(e))).toEqual([]);
    expect(new Set(todos).size).toBe(todos.length);
  });

  test('abre a grade, escolhe um emoji e fecha; Esc fecha só a grade', () => {
    const onEscolher = vi.fn();
    const fora = vi.fn();
    render(
      <div onKeyDown={fora}>
        <SeletorDeIcone icone="🌱" onEscolher={onEscolher} />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Trocar o ícone/ }));
    expect(screen.getByRole('button', { name: '🌱' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '📚' }));
    expect(onEscolher).toHaveBeenCalledWith('📚');
    expect(screen.queryByRole('button', { name: '📚' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Trocar o ícone/ }));
    fireEvent.keyDown(screen.getByRole('button', { name: '💧' }), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: '💧' })).toBeNull();
    expect(fora).not.toHaveBeenCalled();
  });

  test('num Modal, Esc com a grade aberta não fecha o diálogo, mesmo com o foco nele', () => {
    const onFechar = vi.fn();
    render(
      <Modal aberto onFechar={onFechar} rotulo="Editar">
        <SeletorDeIcone icone="🌱" onEscolher={vi.fn()} />
      </Modal>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Trocar o ícone/ }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Editar' }), { key: 'Escape' });
    expect(screen.queryByRole('button', { name: '💧' })).toBeNull();
    expect(onFechar).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Editar' }), { key: 'Escape' });
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  test('a grade é uma parada só do Tab, e as setas, Home e End andam nela', () => {
    render(<SeletorDeIcone icone="🌱" onEscolher={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Trocar o ícone/ }));
    const botao = (emoji: string) => screen.getByRole('button', { name: emoji });
    const noTab = () => GRUPOS_DE_ICONES.flatMap((g) => [...g.emojis]).filter((e) => botao(e).tabIndex === 0);
    expect(noTab()).toEqual(['🌱']);
    act(() => botao('🌱').focus());
    const apertar = (key: string) => fireEvent.keyDown(document.activeElement ?? document.body, { key });
    apertar('ArrowRight');
    expect(document.activeElement).toBe(botao('🐶'));
    expect(noTab()).toEqual(['🐶']);
    apertar('ArrowLeft');
    expect(document.activeElement).toBe(botao('🌱'));
    apertar('Home');
    expect(document.activeElement).toBe(botao('💧'));
    // No jsdom cada grupo é uma linha só.
    apertar('ArrowDown');
    expect(document.activeElement).toBe(botao('📚'));
    apertar('ArrowUp');
    expect(document.activeElement).toBe(botao('💧'));
    apertar('End');
    expect(document.activeElement).toBe(botao('⭐'));
  });
});
