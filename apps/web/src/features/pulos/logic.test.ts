import { createMemoryRepository } from '@/data';
import { DEFAULT_GUIA, nextGuia, type Guia, type GuiaPatch } from '@pulo/core/domain/user-metadata';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';

import { carregarPrimeirosPassos, cartaoNaTela, missoes } from './logic';

describe('cartaoNaTela', () => {
  test.each(['/', '/habitos', '/metas', '/perfil', '/semana', '/tarefas'])('aparece em %s', (caminho) => {
    expect(cartaoNaTela(caminho)).toBe(true);
  });

  test.each(['/onboarding', '/welcome', '/oauth/consent', '/casa', '/ilha'])('não aparece em %s', (caminho) => {
    expect(cartaoNaTela(caminho)).toBe(false);
  });
});

describe('missoes', () => {
  test('conta nova não tem nada feito', async () => {
    const repo = createMemoryRepository();
    const lista = missoes({ registros: await repo.listHabitLogs(), sessoes: await repo.listSessions(), metas: await repo.listGoals(), guia: DEFAULT_GUIA });
    expect(lista.map((m) => m.feita)).toEqual([false, false, false, false]);
  });

  test('hábito, foco concluído e meta saem dos dados; a Ilha sai do guia', async () => {
    const { repo } = await criarContaDeExemplo();
    const dados = { registros: await repo.listHabitLogs(), sessoes: await repo.listSessions(), metas: await repo.listGoals() };
    expect(missoes({ ...dados, guia: DEFAULT_GUIA }).map((m) => m.feita)).toEqual([true, true, true, false]);
    expect(missoes({ ...dados, guia: { ...DEFAULT_GUIA, dicas: ['ilha'] } }).every((m) => m.feita)).toBe(true);
  });

  test('missão guardada no guia continua feita sem o dado', () => {
    const guia: Guia = { ...DEFAULT_GUIA, dicas: ['metas'] };
    const meta = missoes({ registros: [], sessoes: [], metas: [], guia }).find((m) => m.id === 'meta');
    expect(meta?.feita).toBe(true);
  });

  test('a meta criada fica feita mesmo depois de excluída', async () => {
    const { repo: base } = await criarContaDeExemplo();
    let guia: Guia = DEFAULT_GUIA;
    const repo = {
      ...base,
      getGuia: async () => guia,
      saveGuia: async (patch: GuiaPatch) => {
        guia = nextGuia(guia, patch);
      },
    };
    await carregarPrimeirosPassos(repo);
    const semDados = { ...repo, listGoals: async () => [] };
    const depois = await carregarPrimeirosPassos(semDados);
    expect(depois.missoes.find((m) => m.id === 'meta')?.feita).toBe(true);
  });

  test('foco que não foi concluído não conta', async () => {
    const { repo } = await criarContaDeExemplo();
    const interrompidas = (await repo.listSessions()).map((s) => ({ ...s, state: 'interrompida' as const }));
    const foco = missoes({ registros: [], sessoes: interrompidas, metas: [], guia: DEFAULT_GUIA }).find((m) => m.id === 'foco');
    expect(foco?.feita).toBe(false);
  });
});
