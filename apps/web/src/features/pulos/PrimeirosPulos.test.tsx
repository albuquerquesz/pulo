import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';

import { createMemoryRepository } from '@/data';
import type { Repository } from '@pulo/core/domain/types';
import { DEFAULT_GUIA, nextGuia, type Guia } from '@pulo/core/domain/user-metadata';

import { AppProvider, useApp, type AppValue } from '../app';
import type { FonteDoGuia } from '../app/conta';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { PrimeirosPulos } from './PrimeirosPulos';

type LinkFalso = { to: string; children: ReactNode; className?: string; onClick?: () => void };
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className, onClick }: LinkFalso) => (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  ),
}));

function comGuia(base: Repository, inicial: Partial<Guia> = {}) {
  let guia: Guia = { ...DEFAULT_GUIA, ...inicial };
  const saveGuia = vi.fn<FonteDoGuia['saveGuia']>(async (patch) => {
    guia = nextGuia(guia, patch);
  });
  return { ...base, getGuia: async () => guia, saveGuia };
}

function SoPronto({ children }: { children: ReactNode }) {
  return useApp().fase === 'pronto' ? children : null;
}

function montar(repo: Repository, caminho = '/') {
  const tela = (rota: string) => (
    <AppProvider repoInicial={repo}>
      <SoPronto>
        <PrimeirosPulos caminho={rota} />
      </SoPronto>
    </AppProvider>
  );
  const { rerender } = render(tela(caminho));
  return { irPara: (rota: string) => rerender(tela(rota)) };
}

const cartao = () => screen.queryByRole('region', { name: 'Primeiros pulos' });

function telaLarga(larga: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((media) =>
    Object.assign(new EventTarget(), { matches: larga, media, onchange: null, addListener: () => undefined, removeListener: () => undefined }),
  );
}

describe('PrimeirosPulos', () => {
  beforeEach(() => telaLarga(true));
  afterEach(() => vi.restoreAllMocks());

  test('no celular nasce como pílula, abre no toque e leva o foco junto', async () => {
    telaLarga(false);
    const repo = comGuia(createMemoryRepository());
    const { irPara } = montar(repo);
    const pilula = await screen.findByRole('button', { name: 'Primeiros pulos · 0/4' });
    expect(screen.queryByRole('link')).toBeNull();
    expect(repo.saveGuia).not.toHaveBeenCalled();
    fireEvent.click(pilula);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Primeiros pulos' })));
    fireEvent.click(screen.getByRole('button', { name: 'Recolher os primeiros pulos' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Primeiros pulos · 0/4' })));
    fireEvent.click(screen.getByRole('button', { name: 'Primeiros pulos · 0/4' }));
    await screen.findByText('0 de 4');
    irPara('/metas');
    expect(await screen.findByRole('button', { name: 'Primeiros pulos · 0/4' })).toBeTruthy();
  });

  test('a missão do hábito recolhe o cartão e leva o foco aos hábitos de hoje, mesmo vindo de outra tela', async () => {
    const { irPara } = montar(comGuia(createMemoryRepository()), '/metas');
    fireEvent.click(await screen.findByRole('link', { name: /Marque um hábito/ }));
    await screen.findByRole('button', { name: 'Primeiros pulos · 0/4' });
    irPara('/');
    const secao = document.createElement('section');
    secao.id = 'habitos-de-hoje';
    secao.tabIndex = -1;
    document.body.append(secao);
    await waitFor(() => expect(document.activeElement).toBe(secao));
    secao.remove();
  });

  test('reserva o espaço de baixo enquanto aparece e devolve ao sair', async () => {
    montar(comGuia(createMemoryRepository()));
    const folga = () => document.documentElement.style.getPropertyValue('--folga-dos-pulos');
    await screen.findByText('0 de 4');
    expect(folga()).not.toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar os primeiros pulos de vez' }));
    await waitFor(() => expect(folga()).toBe(''));
  });

  test('com um aviso na tela o cartão sai da frente', async () => {
    let app: AppValue | undefined;
    function Sonda() {
      const valor = useApp();
      useEffect(() => {
        app = valor;
      });
      return null;
    }
    render(
      <AppProvider repoInicial={comGuia(createMemoryRepository())}>
        <Sonda />
        <SoPronto>
          <PrimeirosPulos caminho="/" />
        </SoPronto>
      </AppProvider>,
    );
    await screen.findByText('0 de 4');
    act(() => app?.mostrarAviso({ mensagem: 'Meta conquistada!' }));
    expect(cartao()?.className).toContain('invisible');
    act(() => app?.esconderAviso());
    expect(cartao()?.className).not.toContain('invisible');
  });
  test('aberto mostra as quatro missões, com o destino de cada uma', async () => {
    montar(comGuia(createMemoryRepository()));
    expect(await screen.findByText('0 de 4')).toBeTruthy();
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/', '/casa', '/metas', '/ilha']);
  });

  test('recolher grava o estado e o botão pequeno reabre', async () => {
    const repo = comGuia(createMemoryRepository());
    montar(repo);
    fireEvent.click(await screen.findByRole('button', { name: 'Recolher os primeiros pulos' }));
    expect(repo.saveGuia).toHaveBeenLastCalledWith({ estado: 'recolhido' });
    fireEvent.click(await screen.findByRole('button', { name: 'Primeiros pulos · 0/4' }));
    expect(repo.saveGuia).toHaveBeenLastCalledWith({ estado: 'aberto' });
    expect(await screen.findByText('0 de 4')).toBeTruthy();
  });

  test('o X dispensa de vez', async () => {
    const repo = comGuia(createMemoryRepository());
    montar(repo);
    fireEvent.click(await screen.findByRole('button', { name: 'Fechar os primeiros pulos de vez' }));
    expect(repo.saveGuia).toHaveBeenCalledWith({ estado: 'dispensado' });
    await waitFor(() => expect(cartao()).toBeNull());
  });

  test('dispensado, o foco vai para o título da tela', async () => {
    const principal = document.createElement('main');
    const tituloDaTela = principal.appendChild(document.createElement('h1'));
    document.body.append(principal);
    montar(comGuia(createMemoryRepository()));
    fireEvent.click(await screen.findByRole('button', { name: 'Fechar os primeiros pulos de vez' }));
    await waitFor(() => expect(document.activeElement).toBe(tituloDaTela));
    principal.remove();
  });

  test('com tudo feito comemora e Fechar dispensa', async () => {
    const { repo: base } = await criarContaDeExemplo();
    const repo = comGuia(base, { dicas: ['ilha'] });
    montar(repo);
    expect(await screen.findByText('Você já conhece a lagoa toda!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(repo.saveGuia).toHaveBeenCalledWith({ estado: 'dispensado' });
    await waitFor(() => expect(cartao()).toBeNull());
  });

  test('visitar a Ilha grava uma vez e risca a missão', async () => {
    const repo = comGuia(createMemoryRepository());
    const { irPara } = montar(repo, '/ilha');
    await waitFor(() => expect(repo.saveGuia).toHaveBeenCalledWith({ dica: 'ilha' }));
    expect(cartao()).toBeNull();
    irPara('/');
    expect(await screen.findByText('1 de 4')).toBeTruthy();
    irPara('/ilha');
    irPara('/');
    expect(await screen.findByText('1 de 4')).toBeTruthy();
    expect(repo.saveGuia).toHaveBeenCalledTimes(1);
  });

  test('sem onde guardar o guia, não aparece', async () => {
    montar(createMemoryRepository());
    await waitFor(() => expect(cartao()).toBeNull());
  });
});
