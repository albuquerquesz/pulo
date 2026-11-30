import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { GOALS, JOIAS } from '@pulo/core/config/decisions';
import { verCasa } from '@pulo/core/domain/casa';
import { concluirMeta } from '@pulo/core/domain/goals';
import type { EntityId, Repository } from '@pulo/core/domain/types';

import { AppProvider, useApp } from '../app';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { TEXTO_SEM_NOME_DA_META } from './FormularioDeMeta';
import { MetasScreen, TEXTO_DO_LIMITE } from './MetasScreen';

function Pagina({ meta }: { meta?: EntityId }) {
  const { fase, aviso } = useApp();
  if (fase !== 'pronto') return null;
  return (
    <>
      <MetasScreen metaAberta={meta} />
      {aviso ? <output>{aviso.mensagem}</output> : null}
    </>
  );
}

async function abrir(meta?: EntityId, antes?: (repo: Repository) => Promise<unknown>) {
  const { repo, clock } = await criarContaDeExemplo();
  await antes?.(repo);
  render(
    <AppProvider repoInicial={repo} relogioInicial={clock}>
      <Pagina meta={meta} />
    </AppProvider>,
  );
  await screen.findByRole('region', { name: 'Detalhe da meta' });
  return repo;
}

const detalhe = () => within(screen.getByRole('region', { name: 'Detalhe da meta' }));
const grupo = (nome: string) => within(screen.getByRole('region', { name: nome }));
const clicar = async (elemento: HTMLElement) => {
  await act(async () => {
    fireEvent.click(elemento);
  });
};
const responder = (pergunta: string, botao: string) => clicar(within(screen.getByRole('dialog', { name: pergunta })).getByRole('button', { name: botao }));
const escolherNaMeta = async (acao: string) => {
  await clicar(detalhe().getByRole('button', { name: 'Ações da meta' }));
  await clicar(detalhe().getByRole('menuitem', { name: acao }));
};
const meta = async (repo: Repository, id: string) => (await repo.listGoals()).find((g) => g.id === id);

afterEach(() => vi.restoreAllMocks());

describe('Tela de Metas', () => {
  test('lista em dois grupos e o detalhe com ritmo, números e hábitos', async () => {
    await abrir();
    expect(grupo('Em andamento').getAllByRole('button')).toHaveLength(2);
    expect(grupo('Concluídas').getByRole('button', { name: /Correr 5 km/ })).toBeTruthy();
    await clicar(screen.getByRole('button', { name: /Ler 4 livros/ }));
    expect(detalhe().getByRole('heading', { name: 'Ler 4 livros no semestre' })).toBeTruthy();
    expect(detalhe().getByText('“Voltar a ler por prazer, não só pra faculdade.”')).toBeTruthy();
    expect(detalhe().getByText('Um pouco atrás')).toBeTruthy();
    expect(detalhe().getByTestId('linha-de-ritmo').style.left).toBe('50%');
    expect(detalhe().getByText('Dias restantes').parentElement?.textContent).toContain('90');
    expect(detalhe().getByText('1 de 4')).toBeTruthy();
    await waitFor(() => expect(grupo('Hábitos atrelados').getByText('Ler 10 páginas')).toBeTruthy());
  });

  test('abre a meta pedida pela busca', async () => {
    await abrir('ex-meta-corrida');
    expect(detalhe().getByRole('heading', { name: 'Correr 5 km sem parar' })).toBeTruthy();
    expect(detalhe().getByText('Concluída')).toBeTruthy();
    expect(detalhe().queryByTestId('linha-de-ritmo')).toBeNull();
    expect(detalhe().getByRole('img', { name: 'Baú aberto' })).toBeTruthy();
  });

  test('riscar e adicionar marcos', async () => {
    const repo = await abrir('ex-meta-ingles');
    await clicar(detalhe().getByRole('checkbox', { name: 'Unidade 4' }));
    await waitFor(async () => expect((await meta(repo, 'ex-meta-ingles'))?.milestones[3].doneAt).toBeDefined());
    await clicar(detalhe().getByRole('button', { name: 'Adicionar marco' }));
    fireEvent.change(detalhe().getByRole('textbox', { name: 'Nome do novo marco' }), { target: { value: 'Certificado' } });
    await clicar(detalhe().getByRole('button', { name: 'Adicionar' }));
    expect(await detalhe().findByRole('checkbox', { name: 'Certificado' })).toBeTruthy();
  });

  test('Backspace numa linha de marco vazia leva o foco para a anterior ou para Novo marco', async () => {
    await abrir();
    await clicar(screen.getByRole('button', { name: 'Nova meta' }));
    const form = within(screen.getByRole('dialog', { name: 'Nova meta' }));
    const campo = (nome: string) => form.getByRole('textbox', { name: nome });
    for (const marco of ['Um', 'Dois']) {
      fireEvent.change(campo('Novo marco'), { target: { value: marco } });
      fireEvent.keyDown(campo('Novo marco'), { key: 'Enter' });
      expect(document.activeElement).toBe(campo('Novo marco'));
    }
    fireEvent.change(campo('Marco 2'), { target: { value: '' } });
    const anterior = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Marco 1' });
    anterior.setSelectionRange(0, 0);
    fireEvent.keyDown(campo('Marco 2'), { key: 'Backspace' });
    expect(document.activeElement).toBe(anterior);
    expect(anterior.selectionStart).toBe(anterior.value.length);
    fireEvent.change(campo('Marco 1'), { target: { value: '' } });
    fireEvent.keyDown(campo('Marco 1'), { key: 'Backspace' });
    expect(document.activeElement).toBe(campo('Novo marco'));
  });

  test('atrelar um hábito tira ele da lista de opções', async () => {
    const repo = await abrir('ex-meta-ingles');
    await clicar(detalhe().getByRole('button', { name: 'Atrelar hábito' }));
    const opcoes = () => within(screen.getByRole('list', { name: 'Hábitos sem meta' }));
    await clicar(opcoes().getByRole('button', { name: 'Atrelar Beber água' }));
    await waitFor(() => expect(opcoes().queryByRole('button', { name: 'Atrelar Beber água' })).toBeNull());
    expect(grupo('Hábitos atrelados').getByText('Beber água')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(detalhe().getByRole('button', { name: 'Atrelar hábito' })));
    expect((await repo.listHabits()).find((h) => h.id === 'ex-habito-agua')?.goalId).toBe('ex-meta-ingles');
  });

  test('criar um hábito para a meta', async () => {
    // A conta de exemplo já está no limite de hábitos por dia: abre espaço antes.
    const repo = await abrir('ex-meta-ingles', (r) => r.deleteHabit('ex-habito-agua'));
    await clicar(detalhe().getByRole('button', { name: 'Atrelar hábito' }));
    await clicar(screen.getByRole('button', { name: 'Criar hábito para essa meta' }));
    const form = within(screen.getByRole('dialog', { name: 'Novo hábito' }));
    fireEvent.change(form.getByLabelText('Nome'), { target: { value: 'Ver um filme sem legenda' } });
    await clicar(form.getByRole('button', { name: 'Salvar' }));
    await waitFor(async () =>
      expect((await repo.listHabits()).find((h) => h.title === 'Ver um filme sem legenda')?.goalId).toBe('ex-meta-ingles'),
    );
  });

  test('abrir o baú grava uma vez só e soma as joias no saldo', async () => {
    let saldo = 0;
    const repo = await abrir('ex-meta-ingles', async (r) => {
      // O baú pede idade e todos os marcos riscados.
      const pronta = (await r.listGoals()).find((g) => g.id === 'ex-meta-ingles');
      if (!pronta) throw new Error('a conta de exemplo perdeu a meta');
      await r.saveGoal({ ...pronta, createdAt: 0, milestones: pronta.milestones.map((m) => ({ ...m, doneAt: m.doneAt ?? 1 })) });
      await concluirMeta(r, 'ex-meta-ingles', 1);
      saldo = (await verCasa(r)).saldo;
    });
    const gravar = vi.spyOn(repo, 'saveGoalChest');
    const botao = detalhe().getByRole('button', { name: `Abrir o baú e ganhar ${JOIAS.por.goalCompleted} joias` });
    await act(async () => {
      fireEvent.click(botao);
      fireEvent.click(botao);
    });
    await waitFor(() => expect(detalhe().getByRole('img', { name: 'Baú aberto' })).toBeTruthy());
    expect(gravar).toHaveBeenCalledTimes(1);
    expect((await verCasa(repo)).saldo).toBe(saldo + JOIAS.por.goalCompleted);
    expect(screen.getByTestId('joias-voando')).toBeTruthy();
  });

  test('nova meta com ícone e cor, e o limite de ativas', async () => {
    const repo = await abrir();
    await clicar(screen.getByRole('button', { name: 'Nova meta' }));
    const form = within(screen.getByRole('dialog', { name: 'Nova meta' }));
    fireEvent.change(form.getByLabelText('Qual é a meta?'), { target: { value: 'Juntar uma reserva' } });
    fireEvent.click(form.getByRole('button', { name: /Trocar o ícone/ }));
    fireEvent.click(form.getByRole('button', { name: '💰' }));
    await clicar(form.getByRole('button', { name: 'Cor sol' }));
    const novo = form.getByRole('textbox', { name: 'Novo marco' });
    fireEvent.change(novo, { target: { value: 'Mil reais' } });
    fireEvent.keyDown(novo, { key: 'Enter' });
    fireEvent.change(form.getByRole('textbox', { name: 'Novo marco' }), { target: { value: 'Dois mil' } });
    expect(form.getByRole('textbox', { name: 'Marco 1' })).toBeTruthy();
    await clicar(form.getByRole('button', { name: 'Criar meta' }));
    expect(await detalhe().findByRole('heading', { name: 'Juntar uma reserva' })).toBeTruthy();
    expect((await repo.listGoals()).find((g) => g.title === 'Juntar uma reserva')).toMatchObject({ icon: '💰', color: 'sol' });
    expect((await repo.listGoals()).find((g) => g.title === 'Juntar uma reserva')?.milestones.map((m) => m.title)).toEqual(['Mil reais', 'Dois mil']);
    await clicar(screen.getByRole('button', { name: 'Nova meta' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(TEXTO_DO_LIMITE)).toBeTruthy();
  });

  test('criar a primeira meta leva o foco para o título dela', async () => {
    const { repo, clock } = await criarContaDeExemplo();
    for (const m of await repo.listGoals()) await repo.deleteGoal(m.id);
    render(
      <AppProvider repoInicial={repo} relogioInicial={clock}>
        <Pagina />
      </AppProvider>,
    );
    const primeira = await screen.findByRole('button', { name: 'Criar minha primeira meta' });
    primeira.focus();
    await clicar(primeira);
    const form = within(screen.getByRole('dialog', { name: 'Nova meta' }));
    fireEvent.change(form.getByLabelText('Qual é a meta?'), { target: { value: 'Juntar uma reserva' } });
    await clicar(form.getByRole('button', { name: 'Criar meta' }));
    await waitFor(() => expect(document.activeElement).toBe(detalhe().getByRole('heading', { name: 'Juntar uma reserva' })));
  });

  test('meta sem nome mostra o erro no formulário e não grava', async () => {
    const repo = await abrir();
    const gravar = vi.spyOn(repo, 'saveGoal');
    await clicar(screen.getByRole('button', { name: 'Nova meta' }));
    const form = within(screen.getByRole('dialog', { name: 'Nova meta' }));
    expect(form.getByRole('button', { name: 'Cor água' })).toBeTruthy();
    expect(form.getByRole('button', { name: 'Cor atenção' })).toBeTruthy();
    await clicar(form.getByRole('button', { name: 'Criar meta' }));
    expect(form.getByRole('alert').textContent).toBe(TEXTO_SEM_NOME_DA_META);
    expect(gravar).not.toHaveBeenCalled();
    fireEvent.change(form.getByLabelText('Qual é a meta?'), { target: { value: 'Ler mais' } });
    expect(form.queryByRole('alert')).toBeNull();
  });

  test('concluir pede confirmação e deixa o baú esperando', async () => {
    const repo = await abrir('ex-meta-livros');
    await escolherNaMeta('Concluir meta');
    await responder('Concluir esta meta?', 'Concluir');
    expect(await detalhe().findByText('Risque todos os marcos para abrir o baú.')).toBeTruthy();
    expect(detalhe().queryByRole('button', { name: /Abrir o baú/ })).toBeNull();
    expect((await meta(repo, 'ex-meta-livros'))?.state).toBe('concluida');
    await escolherNaMeta('Reabrir meta');
    await waitFor(async () => expect((await meta(repo, 'ex-meta-livros'))?.state).toBe('ativa'));
  });

  test('meta nova demais mostra quando o baú abre, sem botão', async () => {
    await abrir('ex-meta-ingles', async (r) => {
      const atual = (await r.listGoals()).find((g) => g.id === 'ex-meta-ingles');
      if (!atual) throw new Error('a conta de exemplo perdeu a meta');
      const agora = Date.parse('2026-11-25T12:00:00Z');
      await r.saveGoal({ ...atual, createdAt: agora, state: 'concluida', completedAt: agora, milestones: atual.milestones.map((m) => ({ ...m, doneAt: m.doneAt ?? agora })) });
    });
    expect(detalhe().getByText(`O baú abre quando a meta completar ${GOALS.bau.idadeMinimaDias} dias.`)).toBeTruthy();
    expect(detalhe().queryByRole('button', { name: /Abrir o baú/ })).toBeNull();
  });

  test('editar remove marco, e excluir tira a meta', async () => {
    const repo = await abrir('ex-meta-livros');
    await escolherNaMeta('Editar');
    const form = within(screen.getByRole('dialog', { name: 'Editar meta' }));
    await clicar(form.getByRole('button', { name: 'Remover o marco Livro 4' }));
    await responder('Excluir este marco?', 'Excluir');
    await waitFor(async () => expect((await meta(repo, 'ex-meta-livros'))?.milestones).toHaveLength(3));
    fireEvent.keyDown(window, { key: 'Escape' });
    await escolherNaMeta('Excluir');
    expect(screen.getByRole('dialog', { name: 'Excluir esta meta?' }).textContent).toContain('Você perde');
    await responder('Excluir esta meta?', 'Excluir');
    await waitFor(async () => expect(await meta(repo, 'ex-meta-livros')).toBeUndefined());
    await waitFor(() => expect(document.activeElement?.matches('[data-meta]')).toBe(true));
  });
});
