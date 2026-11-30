import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import type { Repository } from '@pulo/core/domain/types';

import { AppProvider, useApp } from '../app';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { DIA_DE_EXEMPLO } from '../../testing/conta-de-exemplo/rascunho';
import { TarefasScreen } from './TarefasScreen';

const navegar = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navegar }));

const TITULO = 'Resumo do capítulo 3 de Bioquímica';

async function abrir() {
  const { repo, clock } = await criarContaDeExemplo();
  function Sonda() {
    return useApp().fase === 'pronto' ? <TarefasScreen /> : null;
  }
  render(
    <AppProvider repoInicial={repo} relogioInicial={clock}>
      <Sonda />
    </AppProvider>,
  );
  await screen.findByRole('article', { name: TITULO });
  return repo;
}

const coluna = (nome: string) => within(screen.getByRole('region', { name: nome }));
const cartao = (nome: string) => screen.getByRole('article', { name: nome });
const tarefa = async (repo: Repository, id: string) => (await repo.listTasks()).find((t) => t.id === id);

async function abrirGaveta(nome = TITULO) {
  await act(async () => {
    fireEvent.click(within(cartao(nome)).getByText(nome));
  });
  return within(screen.getByRole('dialog', { name: 'Detalhe da tarefa' }));
}

const teclar = async (campo: HTMLElement, key: string) => {
  await act(async () => {
    fireEvent.keyDown(campo, { key });
  });
};

beforeEach(() => navegar.mockClear());
afterEach(() => vi.restoreAllMocks());

describe('Tarefas', () => {
  test('quadro com contagens, filtro por prazo e subtarefas no cartão', async () => {
    const repo = await abrir();
    expect(coluna('A fazer').getAllByRole('article')).toHaveLength(3);
    expect(within(cartao(TITULO)).getByText('1/3 🍅')).toBeTruthy();
    expect(within(cartao('Marcar dentista')).queryByText('Subtarefas')).toBeNull();
    await act(async () => {
      fireEvent.click(within(cartao(TITULO)).getByRole('checkbox', { name: 'Mapa mental' }));
    });
    expect((await repo.listSubtasks()).find((s) => s.title === 'Mapa mental')?.done).toBe(true);
    expect(await within(cartao(TITULO)).findByText('3/5')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    expect(coluna('A fazer').getAllByRole('article')).toHaveLength(2);
    expect(coluna('Ideias').queryAllByRole('article')).toHaveLength(0);
  });

  test('arrastar muda o status no repositório, e Feito risca o cartão', async () => {
    const repo = await abrir();
    await act(async () => {
      fireEvent.dragStart(cartao('Marcar dentista'));
    });
    await act(async () => {
      fireEvent.dragOver(screen.getByRole('region', { name: 'Feito' }));
      fireEvent.drop(screen.getByRole('region', { name: 'Feito' }));
    });
    expect(await tarefa(repo, 'ex-tarefa-4')).toMatchObject({ status: 'feito', completedAt: expect.any(Number) });
    await waitFor(() => expect(coluna('Feito').getAllByRole('article')).toHaveLength(3));
    expect(within(cartao('Marcar dentista')).getByText('Marcar dentista').className).toContain('line-through');
  });

  test('Adicionar abre um campo na coluna: Enter cria e Esc cancela', async () => {
    const repo = await abrir();
    const abrirCampo = (botao: string) => {
      fireEvent.click(coluna('Ideias').getByRole('button', { name: botao }));
      return coluna('Ideias').getByRole('textbox', { name: 'Nova tarefa em Ideias' });
    };
    let campo = abrirCampo('Adicionar');
    fireEvent.change(campo, { target: { value: '  Comprar caderno  ' } });
    await teclar(campo, 'Enter');
    await waitFor(() => expect(coluna('Ideias').getAllByRole('article').at(-1)?.getAttribute('aria-label')).toBe('Comprar caderno'));
    expect((await repo.listTasks()).find((t) => t.title === 'Comprar caderno')?.status).toBe('ideias');
    await teclar(campo, 'Escape');
    expect(coluna('Ideias').queryByRole('textbox')).toBeNull();

    const antes = (await repo.listTasks()).length;
    campo = abrirCampo('Adicionar tarefa em Ideias');
    await teclar(campo, 'Enter');
    fireEvent.change(campo, { target: { value: 'Desistir' } });
    await teclar(campo, 'Escape');
    expect(coluna('Ideias').queryByRole('textbox')).toBeNull();
    expect(await repo.listTasks()).toHaveLength(antes);
  });

  test('+ Subtarefa no cartão abre o campo e grava com Enter', async () => {
    const repo = await abrir();
    fireEvent.click(within(cartao(TITULO)).getByRole('button', { name: 'Subtarefa' }));
    const campo = within(cartao(TITULO)).getByRole('textbox', { name: 'Nova subtarefa' });
    fireEvent.change(campo, { target: { value: 'Revisar' } });
    await teclar(campo, 'Enter');
    await waitFor(() => expect(within(cartao(TITULO)).getByRole('checkbox', { name: 'Revisar' })).toBeTruthy());
    expect((await repo.listSubtasks()).find((s) => s.title === 'Revisar')?.taskId).toBe('ex-tarefa-1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a gaveta carrega a atividade, comenta com Enter e fecha com Esc', async () => {
    const repo = await abrir();
    const gaveta = await abrirGaveta();
    expect(await gaveta.findByText(/moveu para Fazendo · ontem/)).toBeTruthy();
    expect(gaveta.getByText(/criou a tarefa · há 3 dias/)).toBeTruthy();
    const campo = gaveta.getByRole('textbox', { name: 'Comentário' });
    fireEvent.change(campo, { target: { value: 'Falta o fichamento' } });
    await teclar(campo, 'Enter');
    expect(await gaveta.findByText('Falta o fichamento')).toBeTruthy();
    expect((await repo.listTaskActivity('ex-tarefa-1')).comments).toHaveLength(1);
    await teclar(window.document.body, 'Escape');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('subtarefa com Enter, e Esc no campo não fecha a gaveta', async () => {
    const repo = await abrir();
    const gaveta = await abrirGaveta('Marcar dentista');
    fireEvent.click(gaveta.getByRole('button', { name: 'Subtarefa' }));
    const campo = gaveta.getByRole('textbox', { name: 'Nova subtarefa' });
    fireEvent.change(campo, { target: { value: 'Ligar na clínica' } });
    await teclar(campo, 'Enter');
    expect((await repo.listSubtasks()).filter((s) => s.taskId === 'ex-tarefa-4').map((s) => s.title)).toEqual(['Ligar na clínica']);
    expect(await gaveta.findByRole('button', { name: 'Remover Ligar na clínica' })).toBeTruthy();
    await teclar(campo, 'Escape');
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  test('propriedades e título gravam; fechar guarda o que estava sendo digitado', async () => {
    const repo = await abrir();
    const gaveta = await abrirGaveta('Marcar dentista');
    const escolher = async (nome: string, valor: string) => {
      await act(async () => {
        fireEvent.change(gaveta.getByRole('combobox', { name: nome }), { target: { value: valor } });
      });
    };
    await escolher('Prioridade', 'alta');
    await escolher('Pomodoros', '2');
    await escolher('Etiquetas', 'Saúde');
    await escolher('Meta', 'ex-meta-livros');
    await escolher('Prazo', '');
    const titulo = gaveta.getByRole('textbox', { name: 'Título da tarefa' });
    titulo.focus();
    titulo.textContent = 'Marcar dentista na terça';
    fireEvent.input(titulo);
    await act(async () => {
      fireEvent.click(screen.getByTestId('fundo-da-gaveta'));
    });
    const salva = await tarefa(repo, 'ex-tarefa-4');
    expect(salva).toMatchObject({
      title: 'Marcar dentista na terça',
      priority: 'alta',
      pomodorosEstimated: 2,
      tags: ['Pessoal', 'Saúde'],
      goalId: 'ex-meta-livros',
    });
    expect(salva).not.toHaveProperty('dueDate');
  });

  test('prazo num controle só: Escolher data abre o campo, e ano pela metade não grava', async () => {
    const repo = await abrir();
    const gaveta = await abrirGaveta('Marcar dentista');
    const antes = (await tarefa(repo, 'ex-tarefa-4'))?.dueDate;
    const escolherData = async (valor: string) => {
      await act(async () => {
        fireEvent.change(gaveta.getByRole('combobox', { name: 'Prazo' }), { target: { value: 'outra' } });
      });
      const campo = gaveta.getByLabelText('Data do prazo');
      expect(gaveta.queryByRole('combobox', { name: 'Prazo' })).toBeNull();
      fireEvent.change(campo, { target: { value: valor } });
      await teclar(campo, 'Enter');
    };
    await escolherData('0002-01-01');
    expect((await tarefa(repo, 'ex-tarefa-4'))?.dueDate).toBe(antes);
    await escolherData('2027-01-05');
    expect((await tarefa(repo, 'ex-tarefa-4'))?.dueDate).toBe('2027-01-05');
    expect(document.activeElement).toBe(gaveta.getByRole('combobox', { name: 'Prazo' }));
    expect(await within(cartao('Marcar dentista')).findByText(/05\/01\/2027/)).toBeTruthy();
  });

  test('Esc fecha a gaveta e devolve o foco ao cartão que a abriu', async () => {
    await abrir();
    await abrirGaveta('Marcar dentista');
    await teclar(window.document.body, 'Escape');
    expect(document.activeElement).toBe(within(cartao('Marcar dentista')).getByRole('button', { name: 'Marcar dentista' }));
  });

  test('focar leva para a Casa com a tarefa, e excluir pede confirmação', async () => {
    const repo = await abrir();
    let gaveta = await abrirGaveta();
    fireEvent.click(gaveta.getByRole('button', { name: 'Focar nessa tarefa' }));
    expect(navegar).toHaveBeenCalledWith({ to: '/casa', search: { tarefa: 'ex-tarefa-1' } });
    gaveta = await abrirGaveta();
    const pedir = () =>
      act(async () => {
        fireEvent.click(gaveta.getByRole('button', { name: 'Excluir' }));
      });
    const responder = (botao: string) =>
      act(async () => {
        fireEvent.click(within(screen.getByRole('dialog', { name: 'Excluir esta tarefa?' })).getByRole('button', { name: botao }));
      });
    await pedir();
    expect(screen.getByText(`"${TITULO}" e as subtarefas dela somem. Não dá para desfazer.`)).toBeTruthy();
    await responder('Cancelar');
    expect(await tarefa(repo, 'ex-tarefa-1')).toBeDefined();
    expect(screen.getByRole('dialog', { name: 'Detalhe da tarefa' })).toBeTruthy();
    await pedir();
    await responder('Excluir');
    expect(await tarefa(repo, 'ex-tarefa-1')).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole('article', { name: TITULO })).toBeNull());
  });

  test('com o filtro Hoje, a tarefa nova nasce com prazo hoje e continua à vista', async () => {
    const repo = await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    fireEvent.click(coluna('Ideias').getByRole('button', { name: 'Adicionar' }));
    const campo = coluna('Ideias').getByRole('textbox', { name: 'Nova tarefa em Ideias' });
    fireEvent.change(campo, { target: { value: 'Entregar hoje' } });
    await teclar(campo, 'Enter');
    expect(await screen.findByRole('article', { name: 'Entregar hoje' })).toBeTruthy();
    expect((await repo.listTasks()).find((t) => t.title === 'Entregar hoje')?.dueDate).toBe(DIA_DE_EXEMPLO);
  });

  test('Esc no campo de tarefa nova devolve o foco ao Adicionar', async () => {
    await abrir();
    fireEvent.click(coluna('Ideias').getByRole('button', { name: 'Adicionar' }));
    await teclar(coluna('Ideias').getByRole('textbox', { name: 'Nova tarefa em Ideias' }), 'Escape');
    expect(document.activeElement).toBe(coluna('Ideias').getByRole('button', { name: 'Adicionar' }));
  });

  test('Esc no campo de subtarefa da gaveta devolve o foco ao botão', async () => {
    await abrir();
    const gaveta = await abrirGaveta('Marcar dentista');
    fireEvent.click(gaveta.getByRole('button', { name: 'Subtarefa' }));
    await teclar(gaveta.getByRole('textbox', { name: 'Nova subtarefa' }), 'Escape');
    expect(document.activeElement).toBe(gaveta.getByRole('button', { name: 'Subtarefa' }));
  });

  test('mover pelo menu leva o foco junto com o cartão', async () => {
    await abrir();
    const mover = () => within(cartao('Marcar dentista')).getByRole('combobox', { name: 'Mover Marcar dentista' });
    mover().focus();
    await act(async () => {
      fireEvent.change(mover(), { target: { value: 'feito' } });
    });
    await waitFor(() => expect(coluna('Feito').getByRole('article', { name: 'Marcar dentista' })).toBeTruthy());
    await waitFor(() => expect(document.activeElement).toBe(mover()));
  });

  test('excluir leva o foco para um vizinho no quadro', async () => {
    await abrir();
    const doQuadro = coluna('A fazer').getAllByRole('article');
    const indice = doQuadro.indexOf(cartao('Marcar dentista'));
    const vizinho = (doQuadro[indice + 1] ?? doQuadro[indice - 1])?.querySelector('[role="button"]');
    const gaveta = await abrirGaveta('Marcar dentista');
    await act(async () => {
      fireEvent.click(gaveta.getByRole('button', { name: 'Excluir' }));
    });
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Excluir esta tarefa?' })).getByRole('button', { name: 'Excluir' }));
    });
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Marcar dentista' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(vizinho));
  });
});
