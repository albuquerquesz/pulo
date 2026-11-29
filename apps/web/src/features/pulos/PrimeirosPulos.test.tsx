import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { createMemoryRepository } from '@/data';
import type { Repository } from '@pulo/core/domain/types';
import { DEFAULT_GUIA, nextGuia, type Guia } from '@pulo/core/domain/user-metadata';

import { AppProvider, useApp } from '../app';
import type { FonteDoGuia } from '../app/conta';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { PrimeirosPulos } from './PrimeirosPulos';

type LinkFalso = { to: string; children: ReactNode; className?: string };
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: LinkFalso) => (
    <a href={to} className={className}>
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

describe('PrimeirosPulos', () => {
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
