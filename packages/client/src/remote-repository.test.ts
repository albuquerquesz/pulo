// Roda a API de verdade (Hono + Better Auth + Prisma) no mesmo processo, sobre o Postgres de teste.
// O `fetch` do cliente é o `app.fetch`: nenhuma rede, nenhum mock da API.
import { createHarness, envelhecerHabito, envelhecerMeta, TEST_NOW, TEST_ORIGIN, type TestUser } from '@pulo/api/src/testing';
import { DEFAULT_TIMEZONE, HOUSE, JOIAS, MAX_HABITS_PER_DAY } from '@pulo/core/config/decisions';
import { addDays, dateKeyOf } from '@pulo/core/domain/day';
import { verConquistas } from '@pulo/core/domain/achievements';
import { verSequencia } from '@pulo/core/domain/streak';
import { verEstatisticasDoHabito } from '@pulo/core/domain/habit-stats';
import { comprarNaIlha } from '@pulo/core/domain/ilha';
import { verCasa } from '@pulo/core/domain/casa';
import { verDescanso } from '@pulo/core/domain/descanso';
import { comprarGelo, marcarGeloVisto, verGelo } from '@pulo/core/domain/gelo';
import { verMetricas } from '@pulo/core/domain/metricas';
import { criarPlanoInicial } from '@pulo/core/domain/routine';
import { defineRepositoryContract } from '@pulo/core/data/repository-contract';
import type { Habit, RoutineBlock, Task, FocusSession, User } from '@pulo/core/domain/types';
import { type TestDatabase, createTestDatabase } from '@pulo/db/testing';
import { type FetchLike, MENSAGENS_DA_API, RemoteError, createRemoteRepository } from './index';

let database: TestDatabase;
let h: ReturnType<typeof createHarness>;

beforeAll(async () => {
  database = await createTestDatabase();
  h = createHarness(database);
});
afterAll(async () => {
  await database.close();
});

const clock = { now: () => TEST_NOW };
const HOJE = dateKeyOf(TEST_NOW, DEFAULT_TIMEZONE);

/** `fetch` que anota cada chamada e repassa para a API real. */
function recordingFetch(): { fetch: FetchLike; calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    fetch: (request) => {
      calls.push(`${request.method} ${new URL(request.url).pathname}`);
      return h.app.fetch(request);
    },
  };
}

/** O navegador mandaria o cookie HttpOnly e o Origin sozinho; no teste (sem navegador) o `fetch` os acrescenta. */
function asBrowser(me: TestUser, fetch: FetchLike): FetchLike {
  return (request) => {
    const headers = new Headers(request.headers);
    headers.set('cookie', me.cookie);
    headers.set('origin', TEST_ORIGIN);
    return fetch(new Request(request, { headers }));
  };
}

async function open(me: TestUser, fetch: FetchLike = (request) => h.app.fetch(request)) {
  return createRemoteRepository({
    baseUrl: 'http://api.test',
    fetch: asBrowser(me, fetch),
    clock,
    retries: 0,
  });
}

const uuid = () => crypto.randomUUID();
const bloco = (extra: Partial<RoutineBlock> = {}): RoutineBlock => ({
  id: uuid(), weekday: 1, startMinutes: 540, durationMinutes: 30, kind: 'foco', ...extra,
});
const habito = (extra: Partial<Habit> = {}): Habit => ({ id: uuid(), title: 'Ler', weekdays: [0], state: 'ativo', ...extra });

// ---------- O contrato compartilhado do Repository ----------

/**
 * O servidor só grava uma compra da ilha se a pessoa tem joias (`validarCompra`). Cada pessoa do contrato ganha
 * dias de descanso antigos, fora da janela do sync: o servidor conta as joias, mas o cache (e o contrato) não os vê.
 */
async function joiasForaDaJanela(me: TestUser) {
  await database.db.restDay.createMany({
    data: Array.from({ length: 150 }, (_, i) => ({ userId: me.id, date: new Date(Date.UTC(2024, 0, 1 + i)) })),
  });
}

defineRepositoryContract(
  'RemoteRepository (API real)',
  async () => {
    const me = await h.newUser();
    await joiasForaDaJanela(me);
    return { repository: await open(me), userId: me.id };
  },
  {
    mascotIsServerDerived: true,
    propostasSaoDoServidor: true,
    ilhaSomenteLeitura: true,
    now: TEST_NOW,
    envelhecer: { habito: (id) => envelhecerHabito(database, id), meta: (id) => envelhecerMeta(database, id) },
  },
);

// ---------- Comportamento próprio do remoto ----------

describe('RemoteRepository: sync e cache', () => {
  it('abre com UM GET /api/sync, lê tudo do cache e cada escrita é uma chamada', async () => {
    const me = await h.newUser();
    const first = await open(me);
    await first.saveBlock(bloco());
    await first.saveHabit(habito());

    const { fetch, calls } = recordingFetch();
    const repo = await open(me, fetch);
    expect(calls).toEqual(['GET /api/sync']);

    await repo.listBlocks();
    await repo.listHabits();
    await repo.listHabitLogs();
    await repo.listSessions();
    await repo.listRestDays();
    await repo.listProposals();
    await repo.getMascotState();
    await repo.getUser();
    expect(calls).toEqual(['GET /api/sync']);

    const b = bloco({ weekday: 2 });
    await repo.saveBlock(b);
    await repo.deleteBlock(b.id);
    expect(calls.slice(1)).toEqual([`PUT /api/blocks/${b.id}`, `DELETE /api/blocks/${b.id}`]);
    expect(await repo.listBlocks()).toHaveLength(1);
  });

  it('a conta e os dados vêm só da pessoa logada', async () => {
    const [ana, beto] = [await h.newUser(), await h.newUser()];
    const a = await open(ana);
    await a.saveBlock(bloco());
    const b = await open(beto);
    expect(await b.listBlocks()).toEqual([]);
    expect(b.account.id).toBe(beto.id);
    expect(b.account.id).not.toBe(a.account.id);
  });

  it('reload troca o cache pelo que o servidor tem', async () => {
    const me = await h.newUser();
    const a = await open(me);
    const outroAparelho = await open(me);
    await outroAparelho.saveBlock(bloco({ title: 'Do outro aparelho' }));
    expect(await a.listBlocks()).toEqual([]);
    await a.reload();
    expect((await a.listBlocks()).map((x) => x.title)).toEqual(['Do outro aparelho']);
  });

  it('blocos saem em ordem de dia e horário', async () => {
    const repo = await open(await h.newUser());
    await repo.saveBlock(bloco({ weekday: 3, startMinutes: 600 }));
    await repo.saveBlock(bloco({ weekday: 1, startMinutes: 900 }));
    await repo.saveBlock(bloco({ weekday: 1, startMinutes: 60 }));
    expect((await repo.listBlocks()).map((x) => [x.weekday, x.startMinutes])).toEqual([[1, 60], [1, 900], [3, 600]]);
  });

  it('o sapo vem do servidor ao encerrar uma sessão', async () => {
    const repo = await open(await h.newUser());
    const start = TEST_NOW - 3_600_000;
    await repo.saveSession({ id: uuid(), startedAt: start, endedAt: start + 25 * 60_000, plannedMinutes: 25, state: 'concluida', pausedMs: 0 });
    const mascot = await repo.getMascotState();
    expect(mascot).toMatchObject({ phase: 1, updatedAt: TEST_NOW });
    expect(mascot?.careDays).toBeGreaterThanOrEqual(1);
  });
});

describe('RemoteRepository: sequência', () => {
  it('vem no sync e só volta ao servidor depois de uma escrita que pode mudá-la', async () => {
    const me = await h.newUser();
    const { fetch, calls } = recordingFetch();
    const repo = await open(me, fetch);
    expect(await verSequencia(repo, clock)).toMatchObject({ atual: 0, recorde: 0 });
    expect(calls).toEqual(['GET /api/sync']);

    const x = habito({ weekdays: [2] });
    await repo.saveHabit(x);
    const gravando = repo.saveHabitLog({ habitId: x.id, date: dateKeyOf(TEST_NOW, DEFAULT_TIMEZONE), doneAt: TEST_NOW });
    // Pedida com a escrita ainda no ar: espera ela terminar.
    expect(await repo.getStreak()).toMatchObject({ atual: 1, recorde: 1 });
    await gravando;
    await repo.getStreak();
    expect(calls.filter((c) => c === 'GET /api/streak')).toHaveLength(1);
  });

  it('sem rede depois de uma escrita, devolve a última conhecida', async () => {
    const me = await h.newUser();
    let caiu = false;
    const repo = await open(me, (request) => {
      if (caiu) throw new TypeError('Network request failed');
      return h.app.fetch(request);
    });
    await repo.saveRestDay({ date: HOJE });
    caiu = true;
    expect(await repo.getStreak()).toMatchObject({ atual: 0, recorde: 0 });
  });
});

describe('RemoteRepository: gelo, descanso e métricas', () => {
  it('vem no sync, compra com joias, entra no saldo e o use case do core funciona', async () => {
    const me = await h.newUser();
    await database.db.joiaCredit.create({ data: { userId: me.id, amount: 60 } });
    const { fetch, calls } = recordingFetch();
    const repo = await open(me, fetch);
    expect(await verGelo(repo, clock)).toEqual({ guardados: 1, max: 2, recentes: [] });
    expect(calls).toEqual(['GET /api/sync']);

    expect(await comprarGelo(repo, clock)).toMatchObject({ ok: true, value: { guardados: 2 } });
    expect((await verCasa(repo)).saldo).toBe(10);
    await expect(repo.buyFreeze()).rejects.toMatchObject({ code: 'gelo_no_maximo', mensagem: MENSAGENS_DA_API.gelo_no_maximo });
    expect((await verCasa(await open(me))).saldo).toBe(10);
  });

  it('aviso do gelo gasto: aparece, é marcado como visto e volta se a rede cair', async () => {
    const me = await h.newUser();
    await database.db.freezeUse.create({ data: { userId: me.id, date: new Date('2026-11-16') } });
    let caiu = false;
    const repo = await open(me, (request) => {
      if (caiu) throw new TypeError('Network request failed');
      return h.app.fetch(request);
    });
    expect((await repo.getFreezes()).recentes).toEqual(['2026-11-16']);
    expect(await repo.getFreezeDates()).toEqual(['2026-11-16']);
    caiu = true;
    await expect(repo.markFreezesSeen()).rejects.toMatchObject({ kind: 'rede' });
    expect((await repo.getFreezes()).recentes).toEqual(['2026-11-16']);
    caiu = false;
    await marcarGeloVisto(repo, clock);
    expect((await repo.getFreezes()).recentes).toEqual([]);
    expect((await (await open(me)).getFreezes()).recentes).toEqual([]);
  });

  it('descanso fora de hoje é recusado e o cache volta; métricas vêm do servidor', async () => {
    const me = await h.newUser();
    const repo = await open(me);
    await expect(repo.saveRestDay({ date: '2026-11-10' })).rejects.toMatchObject({ code: 'descanso_so_hoje' });
    expect(await repo.listRestDays()).toEqual([]);
    await repo.saveRestDay({ date: HOJE });
    expect((await verDescanso(repo, clock)).restantesNaSemana).toBe(1);
    expect((await verMetricas(repo, clock))?.descanso).toMatchObject({ total: 1 });
  });
});

describe('RemoteRepository: conquistas', () => {
  it('vêm no sync, avisam ao destravar e só voltam ao servidor depois de uma escrita que pode mudá-las', async () => {
    const me = await h.newUser();
    const { fetch, calls } = recordingFetch();
    // Três descansos de antes entram direto no banco: pela API só dá para marcar o de hoje.
    await database.db.restDay.createMany({
      data: ['2026-11-01', '2026-11-03', '2026-11-05'].map((date) => ({ userId: me.id, date: new Date(date) })),
    });
    const repo = await open(me, fetch);
    const avisos: string[][] = [];
    const cancelar = repo.onNewAchievements((novas) => avisos.push(novas.map((item) => item.id)));
    expect((await verConquistas(repo, clock)).filter((item) => item.conquistada)).toEqual([]);
    expect(calls).toEqual(['GET /api/sync']);

    await repo.saveRestDay({ date: HOJE });
    await repo.saveRestDay({ date: HOJE });
    expect(avisos).toEqual([['descanso-sabido']]);

    const depois = await repo.getAchievements();
    expect(depois.find((item) => item.id === 'descanso-sabido')).toMatchObject({ conquistada: true, conquistadaEm: TEST_NOW });
    await repo.getAchievements();
    expect(calls.filter((c) => c === 'GET /api/achievements')).toHaveLength(1);

    cancelar();
    await repo.saveSession({
      id: uuid(), startedAt: TEST_NOW - 60 * 60_000, endedAt: TEST_NOW - 10 * 60_000, plannedMinutes: 50, state: 'concluida', pausedMs: 0,
    });
    expect(avisos).toHaveLength(1);
    expect((await repo.getAchievements()).find((item) => item.id === 'foco-profundo')).toMatchObject({ conquistada: true });
  });
});

describe('RemoteRepository: usuário nos metadados da conta', () => {
  const user = (id: string): User => ({
    id, frogName: 'Pulinho', timezone: 'America/Recife', dayStartMinutes: 360, dayEndMinutes: 1260,
    theme: 'escuro', reduceMotion: true, createdAt: TEST_NOW,
  });

  it('guarda no servidor e outro aparelho lê o mesmo User', async () => {
    const me = await h.newUser();
    const a = await open(me);
    expect(await a.getUser()).toBeNull();
    await a.saveUser(user(me.id));
    const b = await open(me);
    expect(await b.getUser()).toEqual(user(me.id));
    const meta = await (await me.call('GET', '/api/me')).json();
    expect(meta.metadata).toMatchObject({ theme: 'escuro', timezone: 'America/Recife', onboarding: { completed: true } });
  });

  it('clearAll volta ao onboarding mas mantém a conta e o tema', async () => {
    const me = await h.newUser();
    const a = await open(me);
    await a.saveUser(user(me.id));
    await a.saveBlock(bloco());
    await a.clearAll();
    const b = await open(me);
    expect(await b.getUser()).toBeNull();
    expect(await b.listBlocks()).toEqual([]);
    expect((await (await me.call('GET', '/api/me')).json()).metadata.onboarding).toEqual({ completed: false, completedAt: null });
  });

  it('nome do sapo inválido é recusado e o cache volta', async () => {
    const me = await h.newUser();
    const a = await open(me);
    await a.saveUser(user(me.id));
    await expect(a.saveUser({ ...user(me.id), frogName: '   ' })).rejects.toMatchObject({ kind: 'api', code: 'corpo_invalido' });
    expect((await a.getUser())?.frogName).toBe('Pulinho');
  });
});

describe('RemoteRepository: erros e rollback', () => {
  it('sem login o sync falha com erro de sessão', async () => {
    const erro = await createRemoteRepository({ baseUrl: 'http://api.test', fetch: (r) => h.app.fetch(r), clock }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(RemoteError);
    expect(erro).toMatchObject({ kind: 'sessao', status: 401, code: 'nao_autenticado' });
  });

  it('bloco inválido no servidor: erro em português e o cache volta', async () => {
    const repo = await open(await h.newUser());
    const bom = bloco();
    await repo.saveBlock(bom);
    const erro = await repo.saveBlock({ ...bom, durationMinutes: 500 }).catch((e: unknown) => e);
    expect(erro).toMatchObject({ kind: 'api', status: 400, code: 'corpo_invalido' });
    expect(erro).toHaveProperty('mensagem', 'Alguma informação não ficou certa. Confira os campos e tente de novo.');
    expect(await repo.listBlocks()).toEqual([bom]);
  });

  it('um bloco novo recusado some do cache', async () => {
    const repo = await open(await h.newUser());
    await expect(repo.saveBlock(bloco({ durationMinutes: 1 }))).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.listBlocks()).toEqual([]);
  });

  it('limite de hábitos por dia: 409 e o hábito não fica no cache', async () => {
    const repo = await open(await h.newUser());
    for (let i = 0; i < MAX_HABITS_PER_DAY; i += 1) await repo.saveHabit(habito({ title: `H${i}` }));
    const sexto = habito({ title: 'sobra' });
    await expect(repo.saveHabit(sexto)).rejects.toMatchObject({ code: 'limite_por_dia', status: 409 });
    expect((await repo.listHabits()).some((x) => x.id === sexto.id)).toBe(false);
    expect(await repo.listHabits()).toHaveLength(MAX_HABITS_PER_DAY);
  });

  it('ilha antiga: só leitura, a compra é recusada e sai do cache', async () => {
    const me = await h.newUser();
    await database.db.islandPurchase.create({ data: { userId: me.id, item: 'antiga:ponte', cost: 20, createdAt: new Date(TEST_NOW) } });
    const repo = await open(me);
    await expect(repo.saveIslandPurchase({ item: 'banco', cost: 8, createdAt: TEST_NOW })).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.listIslandPurchases()).toEqual([{ item: 'ponte', cost: 20, createdAt: TEST_NOW }]);
  });

  it('apagar o bloco de um foco em andamento deixa concluir o foco', async () => {
    const repo = await open(await h.newUser());
    const block = bloco();
    await repo.saveBlock(block);
    const running: FocusSession = {
      id: crypto.randomUUID(), blockId: block.id, startedAt: TEST_NOW - 25 * 60_000, plannedMinutes: 25, state: 'em_andamento', pausedMs: 0,
    };
    await repo.saveSession(running);
    await repo.deleteBlock(block.id);
    const [unlinked] = await repo.listSessions();
    expect(unlinked.blockId).toBeUndefined();
    await repo.saveSession({ ...unlinked, state: 'concluida', endedAt: TEST_NOW });
    expect((await repo.listSessions())[0].state).toBe('concluida');
  });

  it('apagar hábito recusado devolve o hábito e os registros', async () => {
    const me = await h.newUser();
    let falhar = false;
    const repo = await open(me, (request) => (falhar && request.method === 'DELETE' ? Response.json({ error: 'erro_interno' }, { status: 500 }) : h.app.fetch(request)));
    const x = habito({ weekdays: [0, 1, 2, 3, 4, 5, 6] });
    await repo.saveHabit(x);
    await envelhecerHabito(database, x.id);
    await repo.saveHabitLog({ habitId: x.id, date: '2026-11-12', doneAt: 1 });
    falhar = true;
    await expect(repo.deleteHabit(x.id)).rejects.toMatchObject({ code: 'erro_interno' });
    expect(await repo.listHabits()).toEqual([x]);
    expect(await repo.listHabitLogs()).toHaveLength(1);
  });

  it('sem rede: erro "rede" com o texto da lagoa, e a leitura continua do cache', async () => {
    const me = await h.newUser();
    let caiu = false;
    const repo = await open(me, (request) => {
      if (caiu) throw new TypeError('Network request failed');
      return h.app.fetch(request);
    });
    const b = bloco();
    await repo.saveBlock(b);
    caiu = true;
    const erro = await repo.saveBlock(bloco()).catch((e: unknown) => e);
    expect(erro).toMatchObject({ kind: 'rede', transitorio: true });
    expect(erro).toHaveProperty('mensagem', expect.stringContaining('A lagoa ficou sem sinal'));
    await expect(repo.deleteBlock(b.id)).rejects.toMatchObject({ kind: 'rede' });
    expect(await repo.listBlocks()).toEqual([b]);
    await expect(repo.reload()).rejects.toMatchObject({ kind: 'rede' });
    expect(await repo.listBlocks()).toEqual([b]);
  });

  it('escrita feita durante a releitura sobrevive: o sync velho é descartado e pedido de novo', async () => {
    const me = await h.newUser();
    const b = bloco();
    let durante: (() => Promise<void>) | undefined;
    let syncs = 0;
    const repo = await open(me, async (request) => {
      const resposta = await h.app.fetch(request);
      if (new URL(request.url).pathname === '/api/sync') {
        syncs += 1;
        const escrever = durante;
        durante = undefined;
        // A resposta já saiu do servidor sem esta escrita.
        await escrever?.();
      }
      return resposta;
    });
    durante = () => repo.saveBlock(b);
    await repo.reload();
    expect(syncs).toBe(3);
    expect(await repo.listBlocks()).toEqual([b]);
  });

  it('sessão encerrada não muda: o cache fica com a versão do servidor', async () => {
    const repo = await open(await h.newUser());
    const start = TEST_NOW - 3_600_000;
    const s = { id: uuid(), startedAt: start, endedAt: start + 60_000, plannedMinutes: 25, state: 'interrompida' as const, pausedMs: 0 };
    await repo.saveSession(s);
    await expect(repo.saveSession({ ...s, state: 'concluida' })).rejects.toMatchObject({ code: 'sessao_encerrada' });
    expect(await repo.listSessions()).toEqual([s]);
  });

  it('o rollback não desfaz uma escrita mais nova da mesma chave', async () => {
    let chamada = 0;
    const repo = await open(await h.newUser(), (request) => {
      if (request.method === 'PUT') {
        chamada += 1;
        // A primeira escrita falha; a segunda passa.
        if (chamada === 1) return Response.json({ error: 'erro_interno' }, { status: 500 });
      }
      return h.app.fetch(request);
    });
    const id = uuid();
    const [primeira, segunda] = [bloco({ id, title: 'A' }), bloco({ id, title: 'B' })];
    const falha = repo.saveBlock(primeira).catch((e: unknown) => e);
    const ok = repo.saveBlock(segunda);
    expect(await falha).toBeInstanceOf(RemoteError);
    await ok;
    expect(await repo.listBlocks()).toEqual([segunda]);
    await repo.reload();
    expect(await repo.listBlocks()).toEqual([segunda]);
  });

  it('duas edições seguidas sem rede voltam ao que o servidor confirmou', async () => {
    let fora = false;
    const repo = await open(await h.newUser(), (request) => {
      if (fora && request.method !== 'GET') return Response.json({ error: 'erro_interno' }, { status: 500 });
      return h.app.fetch(request);
    });
    const id = uuid();
    const salvo = bloco({ id, title: 'Confirmado' });
    await repo.saveBlock(salvo);
    fora = true;
    const falhas = [repo.saveBlock({ ...salvo, title: 'A' }), repo.saveBlock({ ...salvo, title: 'B' })];
    for (const falha of falhas) await expect(falha).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.listBlocks()).toEqual([salvo]);
  });

  it('colisão no servidor (conflito_concorrente) é repetida e passa', async () => {
    const me = await h.newUser();
    let tentativas = 0;
    const repo = await createRemoteRepository({
      baseUrl: 'http://api.test',
      clock,
      retries: 2,
      fetch: asBrowser(me, (request) => {
        if (request.method === 'PUT') {
          tentativas += 1;
          if (tentativas < 3) return Response.json({ error: 'conflito_concorrente' }, { status: 409 });
        }
        return h.app.fetch(request);
      }),
    });
    const b = bloco();
    await repo.saveBlock(b);
    expect(tentativas).toBe(3);
    await repo.reload();
    expect(await repo.listBlocks()).toEqual([b]);
  });

  it('corpo de erro fora do contrato vira resposta_invalida', async () => {
    const me = await h.newUser();
    const repo = await open(me, (request) => (request.method === 'PUT' ? new Response('<html>502</html>', { status: 502 }) : h.app.fetch(request)));
    await expect(repo.saveBlock(bloco())).rejects.toMatchObject({ kind: 'resposta_invalida', status: 502 });
  });

  it('escritas em lote: o plano inicial vira 2 chamadas e grava tudo no servidor', async () => {
    const me = await h.newUser();
    const { fetch, calls } = recordingFetch();
    const repo = await open(me, fetch);
    const plan = await criarPlanoInicial(repo, TEST_NOW);
    expect(calls.filter((c) => c !== 'GET /api/sync').sort()).toEqual(['PUT /api/blocks', 'PUT /api/habits']);
    expect(await repo.listBlocks()).toHaveLength(plan.blocks.length);

    const fresh = await open(me);
    expect((await fresh.listBlocks()).map((b) => b.id).sort()).toEqual(plan.blocks.map((b) => b.id).sort());
    expect((await fresh.listHabits()).map((x) => x.id).sort()).toEqual(plan.habits.map((x) => x.id).sort());
  });

  it('lote recusado pelo servidor desfaz o cache inteiro e sobe o erro', async () => {
    const dona = await h.newUser();
    const outra = await h.newUser();
    const alheio = bloco();
    await (await open(dona)).saveBlock(alheio);

    const repo = await open(outra);
    const meu = bloco({ weekday: 3 });
    await expect(repo.saveBlocks([meu, alheio])).rejects.toMatchObject({ kind: 'api', code: 'conflito_de_id', status: 409 });
    expect(await repo.listBlocks()).toEqual([]);

    const cheio = Array.from({ length: MAX_HABITS_PER_DAY + 1 }, () => habito({ weekdays: [4] }));
    await expect(repo.saveHabits(cheio)).rejects.toMatchObject({ code: 'limite_por_dia' });
    expect(await repo.listHabits()).toEqual([]);
  });

  it('lote vazio não chama o servidor', async () => {
    const me = await h.newUser();
    const { fetch, calls } = recordingFetch();
    const repo = await open(me, fetch);
    await repo.saveBlocks([]);
    await repo.saveHabits([]);
    expect(calls).toEqual(['GET /api/sync']);
  });
});

describe('RemoteRepository: perfil e conta', () => {
  it('grava preferências, relê estatísticas, exporta e exclui a conta', async () => {
    const me = await h.newUser();
    const { fetch, calls } = recordingFetch();
    const repo = await open(me, fetch);
    expect(await repo.getStats()).toMatchObject({ habitosFeitos: 0, minutosDeFoco: 0 });
    expect(calls).not.toContain('GET /api/stats');

    await repo.savePreferences({ focusMinutes: 45, vacation: { ligado: true } });
    expect(await repo.getPreferences()).toMatchObject({ focusMinutes: 45, vacation: { ligado: true } });
    const again = await open(me);
    expect(await again.getPreferences()).toEqual(await repo.getPreferences());
    await expect(repo.savePreferences({ focusMinutes: 5 })).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.getPreferences()).toMatchObject({ focusMinutes: 45 });

    await repo.saveHabit({ id: 'habito-perfil', title: 'Ler', weekdays: [0], state: 'ativo' });
    await envelhecerHabito(database, 'habito-perfil');
    await repo.saveHabitLog({ habitId: 'habito-perfil', date: '2026-11-16', doneAt: TEST_NOW });
    expect(await repo.getStats()).toMatchObject({ habitosFeitos: 1 });
    expect(calls).toContain('GET /api/stats');

    expect(await repo.listConnections()).toEqual([]);
    await repo.disconnect('nenhum');
    expect(await repo.exportData()).toMatchObject({ habits: [{ id: 'habito-perfil' }] });

    await repo.deleteAccount();
    expect(await repo.listHabits()).toEqual([]);
    expect(await database.db.user.count({ where: { id: me.id } })).toBe(0);
  });
});

describe('RemoteRepository: tarefas', () => {
  const tarefa = (extra: Partial<Task> = {}): Task => ({
    id: uuid(), title: 'Estudar', status: 'afazer', position: 1, priority: 'normal', tags: [], pomodorosEstimated: 1, createdAt: TEST_NOW - 1, ...extra,
  });

  it('a subtarefa espera a tarefa e outro aparelho vê tudo', async () => {
    const me = await h.newUser();
    const repo = await open(me);
    const nova = tarefa();
    const sub = { id: uuid(), taskId: nova.id, title: 'passo', done: false, position: 1 };
    const meta = { id: uuid(), title: 'm', state: 'ativa' as const, milestones: [], createdAt: TEST_NOW };
    // Tudo disparado junto, como a tela faria.
    await Promise.all([repo.saveGoal(meta), repo.saveTask({ ...nova, goalId: meta.id }), repo.saveSubtask(sub)]);
    expect(await repo.listTasks()).toEqual([{ ...nova, goalId: meta.id }]);
    await repo.addTaskComment({ id: uuid(), taskId: nova.id, body: 'anotado', createdAt: TEST_NOW - 1 });
    expect((await repo.listTaskActivity(nova.id)).comments).toHaveLength(1);

    const outro = await open(me);
    expect(await outro.listTasks()).toEqual(await repo.listTasks());
    expect(await outro.listSubtasks()).toEqual([sub]);
  });

  it('desfaz a escrita otimista quando o servidor recusa', async () => {
    const me = await h.newUser();
    let quebrado = false;
    const repo = await open(me, (request) =>
      quebrado && request.method !== 'GET' ? Promise.reject(new TypeError('sem rede')) : h.app.fetch(request),
    );
    const nova = tarefa();
    const sub = { id: uuid(), taskId: nova.id, title: 'passo', done: false, position: 1 };
    await repo.saveTask(nova);
    await repo.saveSubtask(sub);
    const antes = await repo.listTasks();
    quebrado = true;

    const movendo = repo.saveTask({ ...antes[0], status: 'fazendo' });
    expect((await repo.listTasks())[0].status).toBe('fazendo');
    await expect(movendo).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.listTasks()).toEqual(antes);
    await expect(repo.deleteTask(nova.id)).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.listTasks()).toEqual(antes);
    expect(await repo.listSubtasks()).toEqual([sub]);
    await expect(repo.saveTask(tarefa())).rejects.toBeInstanceOf(RemoteError);
    expect(await repo.listTasks()).toEqual(antes);
  });

  it('conflito: id de outra pessoa e meta apagada em outro aparelho sobem o erro e o cache volta', async () => {
    const dona = await h.newUser();
    const intrusa = await h.newUser();
    const alheia = tarefa();
    await (await open(dona)).saveTask(alheia);
    const repo = await open(intrusa);
    await expect(repo.saveTask(alheia)).rejects.toMatchObject({ code: 'nao_encontrado' });
    await expect(repo.saveTask(tarefa({ goalId: uuid() }))).rejects.toMatchObject({ code: 'referencia_inexistente' });
    expect(await repo.listTasks()).toEqual([]);
  });
});


describe('RemoteRepository: baú e hábito atrelado', () => {
  it('o baú vem do servidor, outro aparelho vê e o recusado sai do cache', async () => {
    const me = await h.newUser();
    const repo = await open(me);
    const nova = { id: 'meta-bau', title: 'x', state: 'ativa' as const, milestones: [], createdAt: TEST_NOW };
    await repo.saveGoal(nova);
    await envelhecerMeta(database, nova.id);
    const goal = { ...nova, state: 'concluida' as const, completedAt: TEST_NOW };
    const habit = { id: 'habito-bau', title: 'ler', weekdays: [0 as const], state: 'ativo' as const, goalId: goal.id };
    // Sem esperar: o hábito e o baú aguardam a meta chegar.
    await Promise.all([repo.saveGoal(goal), repo.saveHabit(habit), repo.saveGoalChest({ goalId: goal.id, abertoEm: 1, joias: 999 })]);
    const chest = { goalId: goal.id, abertoEm: TEST_NOW, joias: JOIAS.por.goalCompleted };
    expect(await repo.listGoalChests()).toEqual([chest]);
    const outro = await open(me);
    expect(await outro.listGoalChests()).toEqual([chest]);
    expect(await outro.listHabits()).toEqual([habit]);

    await expect(repo.saveGoalChest({ goalId: goal.id, abertoEm: 1, joias: 999 })).rejects.toMatchObject({ code: 'bau_ja_aberto' });
    expect(await repo.listGoalChests()).toEqual([chest]);

    // Soltar chega ao servidor (um corpo sem `goalId` manteria a meta).
    const { goalId: _goalId, ...solto } = habit;
    await repo.saveHabits([solto]);
    expect(await (await open(me)).listHabits()).toEqual([solto]);
  });
});

describe('hábitos v2 (spec 17)', () => {
  it('grava e tira os campos novos do hábito e o ícone do bloco; as estatísticas vêm do servidor', async () => {
    const me = await h.newUser();
    const repo = await open(me);
    const completo = habito({ icon: '📚', color: 'sol', period: 'noite', reminderMinutes: 1260, reminderOn: true, state: 'pausado' });
    const icone = bloco({ icon: '🐸' });
    // Marca enquanto está ativo: pausado não aceita marca nova.
    await Promise.all([repo.saveHabit({ ...completo, state: 'ativo' }), repo.saveBlock(icone)]);
    await envelhecerHabito(database, completo.id);
    await repo.saveHabitLog({ habitId: completo.id, date: '2026-11-16', doneAt: TEST_NOW });
    await repo.saveHabit(completo);
    const lido = await open(me);
    expect(await lido.listHabits()).toEqual([completo]);
    expect(await lido.listBlocks()).toEqual([icone]);
    expect(await verEstatisticasDoHabito(repo, completo.id, clock)).toMatchObject({ total: 1, recorde: 1 });

    const limpo = habito({ id: completo.id, reminderMinutes: 1260 });
    const { icon: _icon, ...semIcone } = icone;
    await Promise.all([lido.saveHabit(limpo), lido.saveBlocks([semIcone])]);
    const fim = await open(me);
    expect(await fim.listHabits()).toEqual([limpo]);
    expect(await fim.listBlocks()).toEqual([semIcone]);
  });
});

describe('RemoteRepository: foco com intenção e vínculo (spec 19)', () => {
  const meta = () => ({ id: uuid(), title: 'm', state: 'ativa' as const, milestones: [], createdAt: TEST_NOW });
  const foco = (extra: Partial<FocusSession> = {}): FocusSession => ({
    id: uuid(), startedAt: TEST_NOW - 25 * 60_000, plannedMinutes: 25, state: 'em_andamento', pausedMs: 0, ...extra,
  });

  it('espera o alvo, limpa o que saiu, conta pomodoros e solta o foco ao apagar o alvo', async () => {
    const me = await h.newUser();
    const repo = await open(me);
    const goal = meta();
    const task: Task = { id: uuid(), title: 't', status: 'afazer', position: 1, priority: 'normal', tags: [], pomodorosEstimated: 1, createdAt: TEST_NOW - 1 };
    const open1 = foco({ goalId: goal.id, intention: 'ler' });
    await Promise.all([repo.saveGoal(goal), repo.saveTask(task), repo.saveSession(open1)]);

    // Troca o alvo e tira a intenção.
    const { goalId: _goal, intention: _intention, ...bare } = open1;
    await repo.saveSession({ ...bare, taskId: task.id });
    expect(await (await open(me)).listSessions()).toEqual([{ ...bare, taskId: task.id }]);

    const done: FocusSession = { ...bare, taskId: task.id, state: 'concluida', endedAt: TEST_NOW };
    await repo.saveSession(done);
    await repo.saveSession(done);
    expect(await repo.getPomodoros()).toEqual({ [task.id]: 1 });
    expect(await (await open(me)).getPomodoros()).toEqual({ [task.id]: 1 });

    await repo.deleteTask(task.id);
    const { taskId: _task, ...unlinked } = done;
    expect(await repo.listSessions()).toEqual([unlinked]);
    expect(await repo.getPomodoros()).toEqual({});
    expect(await (await open(me)).listSessions()).toEqual([unlinked]);
  });

  it('alvo apagado em outro aparelho: o foco encerra e o cache fica como o servidor', async () => {
    const me = await h.newUser();
    const repo = await open(me);
    const goal = meta();
    await repo.saveGoal(goal);
    const running = foco({ goalId: goal.id });
    await repo.saveSession(running);
    await (await open(me)).deleteGoal(goal.id);
    await repo.saveSession({ ...running, state: 'concluida', endedAt: TEST_NOW });
    expect((await repo.listSessions())[0]).not.toHaveProperty('goalId');
  });

  it('apagar alvo recusado devolve o vínculo no cache', async () => {
    const me = await h.newUser();
    let falhar = false;
    const repo = await open(me, (request) => (falhar ? Response.json({ error: 'erro_interno' }, { status: 500 }) : h.app.fetch(request)));
    const goal = meta();
    await repo.saveGoal(goal);
    const running = foco({ goalId: goal.id });
    await repo.saveSession(running);
    falhar = true;
    await expect(repo.deleteGoal(goal.id)).rejects.toMatchObject({ code: 'erro_interno' });
    expect(await repo.listSessions()).toEqual([running]);
  });
});

describe('RemoteRepository: saldo com histórico fora do intervalo', () => {
  it('soma o que o servidor contou fora do sync, e o ganho novo entra por cima', async () => {
    const me = await h.newUser();
    const habitId = uuid();
    await database.db.habit.create({
      data: { id: habitId, userId: me.id, title: 'Ler', weekdays: [0, 1, 2, 3, 4, 5, 6], createdAt: new Date('2024-01-01') },
    });
    await database.db.habitLog.createMany({
      data: Array.from({ length: 40 }, (_, i) => ({ userId: me.id, habitId, date: new Date(Date.UTC(2025, 0, 1 + i)), doneAt: new Date(TEST_NOW) })),
    });
    await database.db.restDay.create({ data: { userId: me.id, date: new Date('2025-03-01') } });
    // Gasta mais do que o intervalo do sync renderia sozinho.
    const cerca = { item: 'cerca', cost: HOUSE.partCost.cerca, createdAt: TEST_NOW };
    await database.db.joiaCredit.create({ data: { userId: me.id, amount: 10 } });
    const antigas = 40 * JOIAS.por.habitDone + JOIAS.por.restDay + 10;

    const repo = await open(me);
    expect((await verCasa(repo)).saldo).toBe(antigas);
    await repo.saveHousePurchase(cerca);
    expect((await verCasa(repo)).saldo).toBe(antigas - cerca.cost);
    const gravando = repo.saveHabitLog({ habitId, date: HOJE, doneAt: TEST_NOW });
    expect((await verCasa(repo)).saldo).toBe(antigas - cerca.cost + JOIAS.por.habitDone);
    await gravando;
    expect((await verCasa(await open(me))).saldo).toBe(antigas - cerca.cost + JOIAS.por.habitDone);

    // Apagar o hábito leva os registros antigos também.
    await repo.deleteHabit(habitId);
    expect((await verCasa(repo)).saldo).toBe((await verCasa(await open(me))).saldo);
    expect((await verCasa(repo)).ganhas.total).toBe(JOIAS.por.restDay + 10);

    await repo.clearAll();
    expect((await verCasa(repo)).ganhas.total).toBe(0);
  });
});
