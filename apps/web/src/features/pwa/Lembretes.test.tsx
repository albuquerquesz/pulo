import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { DEFAULT_PUSH_PREFERENCES } from '@pulo/core/api/push';

import { esperarSemViolacoesDeAcessibilidade } from '../../testing/axe';
import type { Avisos } from './avisos';
import { LembretesDaTela, nomeDoAparelho } from './Lembretes';

function avisos(extra: Partial<Avisos> = {}): Avisos {
  return {
    estado: 'ativo',
    preferencias: DEFAULT_PUSH_PREFERENCES,
    aparelhos: [],
    erro: null,
    ocupado: false,
    ligar: vi.fn(),
    desligar: vi.fn(async () => undefined),
    mudar: vi.fn(async () => undefined),
    testar: vi.fn(async () => 'enviado' as const),
    removerAparelho: vi.fn(async () => undefined),
    ...extra,
  };
}

describe('nomeDoAparelho', () => {
  test('resume o user agent em "navegador no sistema"', () => {
    expect(nomeDoAparelho('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')).toBe('Chrome no Android');
    expect(nomeDoAparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1')).toBe('Safari no iPhone');
    expect(nomeDoAparelho('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36 Edg/120.0')).toBe('Edge no Windows');
    expect(nomeDoAparelho('Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0')).toBe('Firefox no Linux');
    expect(nomeDoAparelho(null)).toBe('Aparelho sem nome');
  });
});

describe('Lembretes', () => {
  test.each(['carregando', 'indisponivel'] as const)('estado %s não desenha nada', (estado) => {
    const { container } = render(<LembretesDaTela avisos={avisos({ estado })} />);
    expect(container.innerHTML).toBe('');
  });

  test('iPhone fora da Tela de Início: explica o que fazer, sem botão de ligar, e passa no axe', async () => {
    const { container } = render(<LembretesDaTela avisos={avisos({ estado: 'ios_instalar' })} />);
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ligar/ })).toBeNull();
    await esperarSemViolacoesDeAcessibilidade(container);
  });

  test('pode pedir: o botão Ligar chama ligar() no toque, e passa no axe', async () => {
    const dados = avisos({ estado: 'pode_pedir' });
    const { container } = render(<LembretesDaTela avisos={dados} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Lembretes' })).toBeTruthy();
    await esperarSemViolacoesDeAcessibilidade(container);
    fireEvent.click(screen.getByRole('button', { name: 'Ligar os avisos neste aparelho' }));
    expect(dados.ligar).toHaveBeenCalledTimes(1);
  });

  test('ocupado desativa o botão Ligar (sem toque duplo)', () => {
    render(<LembretesDaTela avisos={avisos({ estado: 'pode_pedir', ocupado: true })} />);
    expect((screen.getByRole('button', { name: 'Ligar os avisos neste aparelho' }) as HTMLButtonElement).disabled).toBe(true);
  });

  test('negado: explica como liberar, sem insistir, e passa no axe', async () => {
    const { container } = render(<LembretesDaTela avisos={avisos({ estado: 'negado' })} />);
    expect(screen.getByText(/libere as notificações do Pulo/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    await esperarSemViolacoesDeAcessibilidade(container);
  });

  test('ativo: um interruptor por tipo, todos desligados no começo, e passa no axe', async () => {
    const { container } = render(<LembretesDaTela avisos={avisos()} />);
    for (const nome of ['Lembretes dos hábitos', 'Lembrete da noite por aviso', 'Proposta da semana por aviso', 'Horário de silêncio']) {
      expect(screen.getByRole('switch', { name: nome }).getAttribute('aria-checked')).toBe('false');
    }
    await esperarSemViolacoesDeAcessibilidade(container);
  });

  test('cada interruptor grava só o seu tipo', () => {
    const dados = avisos();
    render(<LembretesDaTela avisos={dados} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Lembrete da noite por aviso' }));
    expect(dados.mudar).toHaveBeenLastCalledWith({ noite: true });
    fireEvent.click(screen.getByRole('switch', { name: 'Lembretes dos hábitos' }));
    expect(dados.mudar).toHaveBeenLastCalledWith({ habitos: true });
    fireEvent.click(screen.getByRole('switch', { name: 'Proposta da semana por aviso' }));
    expect(dados.mudar).toHaveBeenLastCalledWith({ proposta: true });
  });

  test('o silêncio liga com um padrão de 22h às 7h, e desliga limpando', () => {
    const dados = avisos();
    const { rerender } = render(<LembretesDaTela avisos={dados} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Horário de silêncio' }));
    expect(dados.mudar).toHaveBeenLastCalledWith({ silencio: { inicio: 1320, fim: 420 } });
    const ligado = avisos({ preferencias: { ...DEFAULT_PUSH_PREFERENCES, silencio: { inicio: 1320, fim: 420 } } });
    rerender(<LembretesDaTela avisos={ligado} />);
    expect(screen.getByRole('group', { name: /Silêncio começa: 22h/ })).toBeTruthy();
    expect(screen.getByRole('group', { name: /Silêncio termina: 7h/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Horário de silêncio' }));
    expect(ligado.mudar).toHaveBeenLastCalledWith({ silencio: null });
  });

  test('o silêncio muda de hora em hora e nunca começa e termina na mesma hora; passa no axe', async () => {
    const dados = avisos({ preferencias: { ...DEFAULT_PUSH_PREFERENCES, silencio: { inicio: 1320, fim: 1380 } } });
    const { container } = render(<LembretesDaTela avisos={dados} />);
    fireEvent.click(screen.getByRole('button', { name: /Uma hora antes, Silêncio começa/ }));
    expect(dados.mudar).toHaveBeenLastCalledWith({ silencio: { inicio: 1260, fim: 1380 } });
    // 22h → 23h faria o silêncio começar quando termina (23h): ignorado.
    vi.mocked(dados.mudar).mockClear();
    fireEvent.click(screen.getByRole('button', { name: /Uma hora depois, Silêncio começa/ }));
    expect(dados.mudar).not.toHaveBeenCalled();
    await esperarSemViolacoesDeAcessibilidade(container);
  });

  test('Testar mostra a resposta; Desligar e Remover chamam as ações; erro aparece na região de status', async () => {
    const dados = avisos({
      aparelhos: [{ id: 'a1', userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36', createdAt: 1, lastSeenAt: 2 }],
      testar: vi.fn(async () => 'muitos' as const),
    });
    const { container } = render(<LembretesDaTela avisos={dados} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Enviar um aviso de teste' })));
    expect(screen.getByRole('status').textContent).toContain('Espere um pouquinho');
    fireEvent.click(screen.getByRole('button', { name: 'Remover Chrome no Android' }));
    expect(dados.removerAparelho).toHaveBeenCalledWith('a1');
    fireEvent.click(screen.getByRole('button', { name: 'Desligar os avisos neste aparelho' }));
    expect(dados.desligar).toHaveBeenCalledTimes(1);
    await esperarSemViolacoesDeAcessibilidade(container);
  });

  test('mostra o erro do servidor no lugar da resposta do teste', () => {
    render(<LembretesDaTela avisos={avisos({ erro: 'Aparelhos demais.' })} />);
    expect(screen.getByRole('status').textContent).toBe('Aparelhos demais.');
  });
});
