import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';

import type { Repository } from '@pulo/core/domain/types';

import { AppProvider, useApp } from '../app';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { HojeScreen } from './HojeScreen';

type LinkFalso = { to: string; search?: object; hash?: string; children: ReactNode; className?: string; 'aria-label'?: string };
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, search, hash, children, ...resto }: LinkFalso) => (
    <a href={`${to}${search ? `?${new URLSearchParams({ ...search })}` : ''}${hash ? `#${hash}` : ''}`} {...resto}>
      {children}
    </a>
  ),
}));

function SoPronto({ children }: { children: ReactNode }) {
  const { fase, aviso } = useApp();
  return fase === 'pronto' ? (
    <>
      {children}
      <p data-testid="aviso">{aviso?.mensagem}</p>
    </>
  ) : null;
}

/** `dias`: quanto o relógio anda depois do sábado do rascunho. Domingo (1) começa a semana sem nenhum cuidado. */
async function abrir({ dias = 0, preparar, topo = 'Próximo foco' }: { dias?: number; preparar?: (repo: Repository) => Promise<void>; topo?: string } = {}) {
  const { repo, clock } = await criarContaDeExemplo();
  clock.advanceDays(dias);
  await preparar?.(repo);
  render(
    <AppProvider repoInicial={repo} relogioInicial={clock}>
      <SoPronto>
        <HojeScreen />
      </SoPronto>
    </AppProvider>,
  );
  await screen.findByRole('region', { name: topo });
  return { repo };
}

const clicar = (elemento: HTMLElement) => act(async () => void fireEvent.click(elemento));

const regiao = (nome: string) => within(screen.getByRole('region', { name: nome }));

describe('Tela Hoje', () => {
  test('blocos na ordem do rascunho', async () => {
    await abrir();
    const titulos = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titulos).toEqual(['Sequência', 'Esta semana', 'Hábitos de hoje', 'Tarefas de hoje', 'Linha do dia']);
    expect(regiao('Tarefas de hoje').getByRole('link', { name: 'Ver quadro' }).getAttribute('href')).toBe('/tarefas');
  });

  test('sem hábito (só arquivados), o sapo chama para criar o primeiro', async () => {
    const arquivarTodos = async (repo: Repository) => {
      const habitos = [...(await repo.listHabits())];
      for (const h of habitos) await repo.saveHabit({ ...h, state: 'arquivado' });
    };
    await abrir({ preparar: arquivarTodos, topo: 'Primeiro hábito' });
    expect(regiao('Primeiro hábito').getByRole('link', { name: 'Criar hábito' }).getAttribute('href')).toBe('/habitos?novo=true');
    expect(screen.queryByRole('link', { name: '▶ Começar foco' })).toBeNull();
  });

  test('com hábito, a lagoa mostra a entrada e os pulos do dia', async () => {
    await abrir();
    const pulos = within(regiao('Próximo foco').getByRole('list', { name: 'Pulos de hoje' })).getAllByRole('listitem');
    expect(pulos[0]?.textContent).toBe('Entrar no Pulo, feito');
  });

  test('Começar foco e Focar levam à Casa com o vínculo', async () => {
    await abrir();
    const destino = '/casa?bloco=ex-bloco-ingles&habito=ex-habito-ingles';
    expect(screen.getByRole('link', { name: '▶ Começar foco' }).getAttribute('href')).toBe(destino);
    expect(screen.getByRole('link', { name: 'Focar em Estudar inglês' }).getAttribute('href')).toBe(destino);
  });

  test('marcar hábito atualiza a tela e o repositório', async () => {
    const { repo } = await abrir();
    await act(async () => {
      fireEvent.click(regiao('Hábitos de hoje').getByRole('checkbox', { name: 'Ler 10 páginas' }));
    });
    expect(await regiao('Hábitos de hoje').findByText('3 de 4')).toBeTruthy();
    expect((await repo.listHabitLogs()).some((r) => r.habitId === 'ex-habito-ler' && r.date === '2026-11-21')).toBe(true);
  });

  test('marcar o último hábito do dia anuncia o dia completo, uma vez só', async () => {
    window.sessionStorage.clear();
    await abrir();
    const caixas = () => regiao('Hábitos de hoje').getAllByRole('checkbox');
    const faixa = () => screen.getByTestId('faixa-do-dia');
    expect(faixa().textContent).toBe('');
    for (const caixa of caixas().filter((c) => c.getAttribute('aria-checked') === 'false')) await clicar(caixa);
    await waitFor(() => expect(faixa().textContent).toContain('Dia completo!'));
    await clicar(within(faixa()).getByRole('button'));
    const ultimo = caixas()[0];
    if (!ultimo) throw new Error('sem hábito');
    await clicar(ultimo);
    await clicar(ultimo);
    expect(faixa().textContent).toBe('');
  });

  test('concluir tarefa atualiza a tela e o repositório', async () => {
    const { repo } = await abrir();
    const nome = 'Concluir Exercícios da unidade 4';
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: nome }));
    });
    expect(screen.getByRole('checkbox', { name: nome }).getAttribute('aria-checked')).toBe('true');
    expect((await repo.listTasks()).find((t) => t.id === 'ex-tarefa-2')?.status).toBe('feito');
  });

  test('Descansar hoje grava, muda o dia na barra e desfaz', async () => {
    const { repo } = await abrir({ dias: 1 });
    await clicar(screen.getByRole('button', { name: 'Descansar hoje' }));
    expect(await regiao('Sequência').findByText('domingo, descanso')).toBeTruthy();
    expect((await repo.listRestDays()).map((r) => r.date)).toContain('2026-11-22');
    await clicar(screen.getByRole('button', { name: 'Desmarcar descanso de hoje' }));
    expect(await regiao('Sequência').findByText('domingo, hoje')).toBeTruthy();
    expect((await repo.listRestDays()).map((r) => r.date)).not.toContain('2026-11-22');
  });

  test('no limite da semana mostra a mensagem e nada muda', async () => {
    const { repo } = await abrir({
      dias: 3,
      preparar: async (r) => {
        await r.saveRestDay({ date: '2026-11-22' });
        await r.saveRestDay({ date: '2026-11-23' });
      },
    });
    const antes = await repo.listRestDays();
    await clicar(screen.getByRole('button', { name: 'Descansar hoje' }));
    expect(screen.getByTestId('aviso').textContent).toBe('Você já usou os 2 descansos desta semana.');
    expect(regiao('Sequência').getByText('terça, hoje')).toBeTruthy();
    expect(await repo.listRestDays()).toEqual(antes);
  });

  test('a recusa do servidor desfaz o que a tela adiantou', async () => {
    await abrir({ dias: 1, preparar: async (r) => void vi.spyOn(r, 'saveRestDay').mockRejectedValue(new Error('recusado')) });
    await clicar(screen.getByRole('button', { name: 'Descansar hoje' }));
    expect(await regiao('Sequência').findByRole('button', { name: 'Descansar hoje' })).toBeTruthy();
    expect(regiao('Sequência').getByText('domingo, hoje')).toBeTruthy();
  });

  test('com o dia já feito, descansar fica desligado e o botão explica por quê', async () => {
    await abrir();
    const botao = regiao('Sequência').getByRole('button', { name: 'Descansar hoje' });
    expect(botao.hasAttribute('disabled')).toBe(true);
    expect(botao.getAttribute('title')).toBe('Hoje já está feito, não precisa descansar.');
  });

  test('a marca do hábito aparece antes de a escrita responder', async () => {
    await abrir({ preparar: async (r) => void vi.spyOn(r, 'saveHabitLog').mockReturnValue(new Promise(() => {})) });
    await clicar(regiao('Hábitos de hoje').getByRole('checkbox', { name: 'Ler 10 páginas' }));
    expect(regiao('Hábitos de hoje').getByRole('checkbox', { name: 'Ler 10 páginas' }).getAttribute('aria-checked')).toBe('true');
  });

  test('dia sem blocos mostra o vazio com o caminho para focar', async () => {
    const semHoje = async (repo: Repository) => {
      for (const b of [...(await repo.listBlocks())]) if (b.weekday === 5) await repo.deleteBlock(b.id);
    };
    await abrir({ preparar: semHoje });
    expect(regiao('Linha do dia').getByRole('link', { name: 'Começar um foco' }).getAttribute('href')).toBe('/casa?');
  });
});
