import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';

import { esperarSemViolacoesDeAcessibilidade } from '../../testing/axe';
import { InstalarApp, InstalarAppDaTela } from './InstalarApp';
import { abertoComoApp, ehIos, estadoDeInstalacao, useInstalacao, type EventoDeInstalacao } from './instalar';

describe('estadoDeInstalacao', () => {
  const base = { instalado: false, temPrompt: false, ios: false, suporte: true };

  test('já instalado vence tudo', () => {
    expect(estadoDeInstalacao({ ...base, instalado: true, temPrompt: true, ios: true })).toBe('instalado');
  });
  test('com o prompt do navegador, instala com um toque', () => {
    expect(estadoDeInstalacao({ ...base, temPrompt: true })).toBe('pode_instalar');
  });
  test('iPhone sem prompt mostra o passo a passo, mas só com suporte a service worker', () => {
    expect(estadoDeInstalacao({ ...base, ios: true })).toBe('ios');
    expect(estadoDeInstalacao({ ...base, ios: true, suporte: false })).toBe('indisponivel');
  });
  test('sem prompt e sem iPhone não há o que oferecer', () => {
    expect(estadoDeInstalacao(base)).toBe('indisponivel');
  });
});

describe('ehIos e abertoComoApp', () => {
  test('reconhece iPhone, iPad e o iPad que se anuncia como Mac', () => {
    expect(ehIos('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'iPhone', 5)).toBe(true);
    expect(ehIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)).toBe(true);
    expect(ehIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0)).toBe(false);
    expect(ehIos('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5)).toBe(false);
  });
  test('detecta o app aberto da tela inicial (display-mode ou navigator.standalone do iOS)', () => {
    const janela = (matches: boolean) => ({ matchMedia: () => ({ matches }) }) as unknown as Window;
    expect(abertoComoApp(janela(true), {})).toBe(true);
    expect(abertoComoApp(janela(false), { standalone: true })).toBe(true);
    expect(abertoComoApp(janela(false), {})).toBe(false);
  });
});

function eventoDeInstalacao(resultado: 'accepted' | 'dismissed') {
  const evento = new Event('beforeinstallprompt', { cancelable: true }) as EventoDeInstalacao;
  evento.prompt = vi.fn(async () => undefined);
  evento.userChoice = Promise.resolve({ outcome: resultado });
  return evento;
}

describe('useInstalacao', () => {
  test('começa sem oferta; o prompt do navegador libera a instalação e o aceite fecha a oferta', async () => {
    const { result } = renderHook(() => useInstalacao());
    expect(result.current.estado).toBe('indisponivel');

    const evento = eventoDeInstalacao('accepted');
    act(() => void window.dispatchEvent(evento));
    // O mini aviso do Chrome é segurado: a oferta é da nossa tela.
    expect(evento.defaultPrevented).toBe(true);
    expect(result.current.estado).toBe('pode_instalar');

    let aceitou = false;
    await act(async () => void (aceitou = await result.current.instalar()));
    expect(evento.prompt).toHaveBeenCalledTimes(1);
    expect(aceitou).toBe(true);
    // O evento só vale uma vez.
    expect(result.current.estado).toBe('indisponivel');
  });

  test('recusar também gasta o evento e não marca como instalado', async () => {
    const { result } = renderHook(() => useInstalacao());
    act(() => void window.dispatchEvent(eventoDeInstalacao('dismissed')));
    let aceitou = true;
    await act(async () => void (aceitou = await result.current.instalar()));
    expect(aceitou).toBe(false);
    expect(result.current.estado).toBe('indisponivel');
  });

  test('"appinstalled" marca como instalado', () => {
    const { result } = renderHook(() => useInstalacao());
    act(() => void window.dispatchEvent(eventoDeInstalacao('accepted')));
    act(() => void window.dispatchEvent(new Event('appinstalled')));
    expect(result.current.estado).toBe('instalado');
  });

  test('instalar sem prompt não faz nada', async () => {
    const { result } = renderHook(() => useInstalacao());
    let aceitou = true;
    await act(async () => void (aceitou = await result.current.instalar()));
    expect(aceitou).toBe(false);
  });
});

describe('InstalarApp', () => {
  test('no jsdom (nada a oferecer) não desenha a seção', () => {
    const { container } = render(<InstalarApp />);
    expect(container.innerHTML).toBe('');
  });

  test('instalado ou indisponível: sem seção', () => {
    for (const estado of ['instalado', 'indisponivel'] as const) {
      const { container, unmount } = render(<InstalarAppDaTela instalacao={{ estado, instalar: async () => false }} />);
      expect(container.innerHTML).toBe('');
      unmount();
    }
  });

  test('com o prompt, o botão Instalar chama a instalação, e a tela passa no axe', async () => {
    const instalar = vi.fn(async () => true);
    const { container } = render(<InstalarAppDaTela instalacao={{ estado: 'pode_instalar', instalar }} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Aplicativo' })).toBeTruthy();
    await esperarSemViolacoesDeAcessibilidade(container);
    fireEvent.click(screen.getByRole('button', { name: 'Instalar o Pulo' }));
    expect(instalar).toHaveBeenCalledTimes(1);
  });

  test('no iPhone mostra o passo a passo, sem botão, e passa no axe', async () => {
    const { container } = render(<InstalarAppDaTela instalacao={{ estado: 'ios', instalar: async () => false }} />);
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    await esperarSemViolacoesDeAcessibilidade(container);
  });
});
