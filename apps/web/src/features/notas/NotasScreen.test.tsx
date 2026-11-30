import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { NOTES, providesNotes } from '@pulo/core/domain/notes';

import { AppProvider, useApp } from '../app';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { dataRelativa, diaryStrip, tituloDoDia } from './logic';
import { NotasScreen } from './NotasScreen';

async function abrir() {
  const { repo, clock } = await criarContaDeExemplo();
  function Sonda() {
    return useApp().fase === 'pronto' ? <NotasScreen /> : null;
  }
  const tela = render(
    <AppProvider repoInicial={repo} relogioInicial={clock}>
      <Sonda />
    </AppProvider>,
  );
  await screen.findByRole('textbox', { name: /^Diário de/ });
  if (!providesNotes(repo)) throw new Error('sem notas');
  return { repo, tela };
}

const clicar = (nome: string | RegExp, papel: 'button' | 'menuitem' = 'button') =>
  act(async () => {
    fireEvent.click(screen.getByRole(papel, { name: nome }));
  });
const escrever = (nome: string | RegExp, value: string) =>
  act(async () => {
    fireEvent.change(screen.getByRole('textbox', { name: nome }), { target: { value } });
  });
const esperar = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

afterEach(() => vi.useRealTimers());

describe('textos', () => {
  test('título do dia e data relativa, sem hífen', () => {
    expect(tituloDoDia('2026-11-29', '2026-11-29')).toBe('Domingo, 29 de novembro');
    expect(tituloDoDia('2025-12-01', '2026-11-29')).toBe('Segunda, 1 de dezembro de 2025');
    const meioDia = Date.UTC(2026, 10, 28, 15);
    expect(dataRelativa(meioDia, '2026-11-29', 'America/Sao_Paulo')).toBe('ontem');
    expect(dataRelativa(meioDia, '2026-12-20', 'America/Sao_Paulo')).toBe('28 nov');
  });
});

describe('faixa do diário', () => {
  test('a faixa tem 7 dias e nunca passa de hoje', () => {
    expect(diaryStrip('2026-11-29', '2026-11-29').at(0)).toBe('2026-11-23');
    expect(diaryStrip('2026-11-25', '2026-11-29').at(-1)).toBe('2026-11-29');
    const old = diaryStrip('2026-11-01', '2026-11-29');
    expect(old).toHaveLength(NOTES.stripDays);
    expect(old[3]).toBe('2026-11-01');
  });
});

describe('Notas', () => {
  test('o diário grava depois da pausa e não passa de hoje', async () => {
    const { repo } = await abrir();
    expect(screen.getByRole('button', { name: 'Próximo dia' }).hasAttribute('disabled')).toBe(true);
    vi.useFakeTimers();
    await escrever(/^Diário de/, 'um bom dia');
    expect(screen.getByRole('status').textContent).toBe('Salvando…');
    expect(await repo.listNotes()).toEqual([]);
    await esperar(NOTES.autosaveMs);
    expect(screen.getByRole('status').textContent).toBe('Salvo');
    expect(await repo.listNotes()).toMatchObject([{ kind: 'diario', body: 'um bom dia' }]);
    expect(screen.getByRole('button', { name: /com nota/ })).toBeTruthy();
  });

  test('trocar de dia grava o que faltava no dia certo', async () => {
    const { repo } = await abrir();
    await escrever(/^Diário de/, 'hoje');
    await clicar('Dia anterior');
    expect(screen.getByRole('textbox', { name: /^Diário de/ })).toHaveProperty('value', '');
    await escrever(/^Diário de/, 'ontem');
    await clicar('Próximo dia');
    expect(screen.getByRole('textbox', { name: /^Diário de/ })).toHaveProperty('value', 'hoje');
    const paginas = (await repo.listNotes()).sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? -1 : 1));
    expect(paginas.map((p) => p.body)).toEqual(['ontem', 'hoje']);
  });

  test('criar, escrever, fixar, buscar e excluir uma nota', async () => {
    const { repo } = await abrir();
    await clicar('Notas');
    await clicar('Criar minha primeira nota');
    await escrever('Título da nota', 'Compras');
    await escrever('Texto da nota', 'pão\nleite');
    await clicar('Voltar para a lista');
    expect(await repo.listNotes()).toMatchObject([{ title: 'Compras', body: 'pão\nleite', pinned: false }]);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar nas notas' }), { target: { value: 'leite' } });
    expect(screen.getByRole('button', { name: /Compras/ })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar nas notas' }), { target: { value: 'nada disso' } });
    expect(screen.getByText('Nada encontrado.')).toBeTruthy();
  });

  test('excluir não deixa o texto pendente recriar a nota', async () => {
    const { repo } = await abrir();
    await clicar('Notas');
    await clicar('Criar minha primeira nota');
    await clicar('Ações da nota');
    await clicar('Fixar', 'menuitem');
    expect(await repo.listNotes()).toMatchObject([{ pinned: true }]);
    await escrever('Texto da nota', 'rascunho');
    await clicar('Ações da nota');
    await clicar('Excluir', 'menuitem');
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Excluir esta nota?' })).getByRole('button', { name: 'Excluir' }));
    });
    expect(await repo.listNotes()).toEqual([]);
    expect(screen.getByText('Nenhuma nota ainda')).toBeTruthy();
  });
});
