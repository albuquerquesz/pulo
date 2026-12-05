import type { LinkKey } from '@pulo/core/domain/foco/targets';
import {
  type ApiErrorCode,
  achievementsResponseSchema,
  type FreezeStatusResponse,
  freezeStatusResponseSchema,
  metricsResponseSchema,
  type GenerateProposalBody,
  type GenerateProposalResponse,
  type ProposalDecisionBody,
  type ProposalDecisionResponse,
  generateProposalResponseSchema,
  proposalDecisionResponseSchema,
  type McpConnection,
  mcpConnectionsResponseSchema,
  statsResponseSchema,
  streakResponseSchema,
  habitStatsResponseSchema,
  taskCommentSchema,
  taskEventSchema,
} from '@pulo/core/api/schemas';
import { ACCOUNT, DEFAULT_TIMEZONE } from '@pulo/core/config/decisions';
import type { BatchWrites } from '@pulo/core/data/batch';
import type { AchievementSource } from '@pulo/core/domain/achievements';
import { systemClock } from '@pulo/core/domain/clock';
import { dateKeyOf, inRange } from '@pulo/core/domain/day';
import type { FreezeSource } from '@pulo/core/domain/gelo';
import type { HabitStatsSource } from '@pulo/core/domain/habit-stats';
import type { FreezePurchaseList, JoiasForaDoCache } from '@pulo/core/domain/joias';
import type { MetricsSource } from '@pulo/core/domain/metricas';
import type { StatsSource } from '@pulo/core/domain/stats';
import type { StreakSource } from '@pulo/core/domain/streak';
import type {
  Achievement,
  Clock,
  DateKey,
  DateRange,
  EntityId,
  FocusSession,
  FreezeSummary,
  Goal,
  GoalChest,
  Habit,
  HabitLog,
  HabitStats,
  IslandPurchase,
  Purchase,
  RoomDecor,
  RoomSpot,
  MascotState,
  Preferences,
  ProfileMetrics,
  ProfileStats,
  Repository,
  RestDay,
  RoutineBlock,
  Streak,
  Task,
  TaskActivity,
  TaskComment,
  TaskSubtask,
  User,
  WeeklyProposal,
} from '@pulo/core/domain/types';
import {
  DEFAULT_USER_METADATA,
  type Guia,
  type GuiaPatch,
  type PreferencesPatch,
  type UserMetadata,
  type UserMetadataPatch,
  applyUserMetadataPatch,
  metadataPatchFromUser,
  preferencesFromMetadata,
  userFromMetadata,
} from '@pulo/core/domain/user-metadata';
import {
  type PushDevice,
  type PushPreferences,
  type PushPreferencesPatch,
  type PushSubscribeBody,
  type PushTestResult,
  pushConfigResponseSchema,
  pushDeviceResponseSchema,
  pushDevicesResponseSchema,
  pushPreferencesResponseSchema,
  pushTestResponseSchema,
} from '@pulo/core/api/push';
import type { InferResponseType } from 'hono/client';
import { z } from 'zod';
import { type ApiClient, type ApiOptions, createApiClient, readJson } from './api';
import {
  cloneAchievement,
  cloneBlock,
  cloneFreezeSummary,
  cloneGoal,
  cloneGoalChest,
  cloneHabit,
  cloneHabitLog,
  cloneIslandPurchase,
  cloneRoomDecor,
  cloneMascot,
  cloneProposal,
  cloneRestDay,
  cloneSession,
  cloneStreak,
  cloneSubtask,
  cloneTask,
} from './clone';
import { Collection } from './collection';
import { MENSAGENS_DA_API, RemoteError } from './errors';
import { DEFAULT_HISTORY_DAYS, syncRange } from './sync-range';

export interface RemoteRepositoryOptions extends ApiOptions {
  /** Relógio para escolher a janela do sync. Padrão: relógio do sistema. */
  clock?: Clock;
  /** Dias de histórico no sync da abertura (padrão 180, veja `syncRange`). */
  historyDays?: number;
  /** Tentativas extras quando duas escritas colidem no servidor (`conflito_concorrente`). Padrão 2. */
  retries?: number;
}

/** A pessoa logada, como o servidor devolve no sync. */
export interface Account {
  id: EntityId;
  name: string;
  email: string;
  image: string | null;
}

/**
 * `Repository` do core sobre a API. Lê tudo de uma vez no começo (`GET /api/sync`) e responde as leituras pelo cache.
 * Escritas atualizam o cache na hora e vão ao servidor com o `PUT` ou `DELETE` da rota; se falharem, o cache volta
 * ao que era e o erro (`RemoteError`, com texto em português) sobe para a tela.
 */
export interface RemoteRepository
  extends Repository,
    BatchWrites,
    StreakSource,
    StatsSource,
    AchievementSource,
    HabitStatsSource,
    FreezeSource,
    FreezePurchaseList,
    JoiasForaDoCache,
    MetricsSource {
  readonly account: Account;
  /**
   * `POST /api/proposals/generate`: o servidor lê os dados, aplica as regras, consulta a IA (se houver) e guarda a proposta.
   * `date` (qualquer dia da semana) é opcional: o padrão é a semana de agora, pelo relógio do servidor e o fuso da pessoa.
   * `proposta` e `existente` entram no cache de propostas.
   */
  generateProposal(date?: GenerateProposalBody['date']): Promise<GenerateProposalResponse>;
  /**
   * `POST /api/proposals/:id/decision`: aceitar, editar, negar ou desfazer, com os blocos aplicados na mesma transação do servidor.
   * Troca no cache a proposta e os blocos pelo que o servidor devolveu. Se o servidor recusar (ex.: `bloco_mudou`), o cache é relido.
   */
  decideProposal(id: EntityId, decision: ProposalDecisionBody): Promise<ProposalDecisionResponse>;
  /**
   * A sequência calculada pelo servidor (todo o histórico). Vem no sync; depois de uma escrita que pode mudá-la
   * (ou da virada do dia), espera as escritas pendentes e chama `GET /api/streak`. Se a rede falhar, devolve a última.
   */
  getStreak(): Promise<Streak>;
  /**
   * As conquistas calculadas pelo servidor (vêm no sync). Depois de uma escrita que pode mudá-las (ou da virada do dia),
   * chama `GET /api/achievements`. Se a rede falhar, devolve as últimas.
   */
  getAchievements(): Promise<Achievement[]>;
  /** Avisa quando uma escrita destrava conquistas, para o app comemorar. Devolve a função que cancela o aviso. */
  onNewAchievements(listener: (unlocked: Achievement[]) => void): () => void;
  /** As preferências da conta (vêm no sync). */
  getPreferences(): Promise<Preferences>;
  /** Muda só as preferências enviadas (`PATCH /api/me/metadata`), com cache otimista. */
  savePreferences(patch: PreferencesPatch): Promise<void>;
  /** O guia "Primeiros pulos" (vem no sync, nos metadados da conta). */
  getGuia(): Promise<Guia>;
  /** Grava uma mudança no guia, com cache otimista. */
  saveGuia(patch: GuiaPatch): Promise<void>;
  /**
   * Os números de todo o tempo (`stats` do sync). Depois de uma escrita que pode mudá-los, chama `GET /api/stats`.
   * Se a rede falhar, devolve os últimos.
   */
  getStats(): Promise<ProfileStats>;
  /** `GET /api/habits/:id/stats`: calculadas pelo servidor, sem cache. Espera as escritas pendentes. */
  getHabitStats(id: EntityId): Promise<HabitStats>;
  /**
   * Pomodoros feitos por tarefa, de todo o histórico: os do `GET /api/sync` mais os focos concluídos aqui depois dele.
   * Sem rede; espera as escritas pendentes.
   */
  getPomodoros(): Promise<Record<EntityId, number>>;
  /**
   * Os gelos guardados e os gastos ainda não vistos (vêm no sync). Depois de uma escrita que mexe na sequência
   * (ou da virada do dia), chama `GET /api/gelo`. Se a rede falhar, devolve os últimos.
   */
  getFreezes(): Promise<FreezeSummary>;
  /** `POST /api/gelo`: o servidor confere o saldo e o máximo. Sem otimismo; a recusa sobe como `RemoteError`. */
  buyFreeze(): Promise<void>;
  /** `PUT /api/gelo/visto`: some o aviso na hora e volta se o servidor recusar. */
  markFreezesSeen(): Promise<void>;
  /**
   * `GET /api/gelo`: todos os dias já protegidos, do mais antigo ao mais novo (o sync só traz os não vistos).
   * Sem cache. Espera as escritas pendentes.
   */
  getFreezeDates(): Promise<DateKey[]>;
  /** `GET /api/profile/metrics`: calculadas pelo servidor, sem cache. Espera as escritas pendentes. */
  getMetrics(): Promise<ProfileMetrics>;
  /** `GET /api/data/export`: todos os dados da conta, prontos para virar um arquivo. Espera as escritas pendentes. */
  exportData(): Promise<Record<string, unknown>>;
  /** Os aplicativos (Claude e outros) com acesso à conta. */
  listConnections(): Promise<McpConnection[]>;
  /** Revoga o acesso de um aplicativo. */
  disconnect(clientId: string): Promise<void>;
  /** `DELETE /api/account`: exclui a conta de vez e limpa o cache. A tela pede a confirmação antes de chamar. */
  deleteAccount(): Promise<void>;
  /** Avisos por push (`/api/push`, sem cache). A chave pública VAPID; falha com `push_nao_configurado` se o servidor não tem as chaves. */
  getPushConfig(): Promise<string>;
  /** Os aparelhos com avisos ligados (nunca traz endereço nem chaves). */
  listPushDevices(): Promise<PushDevice[]>;
  /** Guarda a inscrição deste aparelho; repetir só renova. */
  subscribePush(subscription: PushSubscribeBody): Promise<PushDevice>;
  /** Tira da conta o aparelho que tem este endereço de inscrição. */
  unsubscribePush(endpoint: string): Promise<void>;
  /** Tira da conta um aparelho da lista. */
  removePushDevice(id: string): Promise<void>;
  /** Pede um aviso de teste aos aparelhos desta conta (sem nova tentativa automática: repetir mandaria dois). */
  sendPushTest(): Promise<PushTestResult>;
  getPushPreferences(): Promise<PushPreferences>;
  savePushPreferences(patch: PushPreferencesPatch): Promise<PushPreferences>;
  /** Lê tudo de novo do servidor e troca o cache (ex.: ao voltar de um tempo sem internet). */
  reload(): Promise<void>;
}

/** Abre o repositório remoto: faz o sync inicial. Falha com `RemoteError` (`sessao` se não há login). */
export async function createRemoteRepository(options: RemoteRepositoryOptions): Promise<RemoteRepository> {
  const repository = new ApiRepository(options);
  await repository.reload();
  return repository;
}

type SyncData = InferResponseType<ApiClient['api']['sync']['$get'], 200>;

const compareBlocks = (a: RoutineBlock, b: RoutineBlock) => a.weekday - b.weekday || a.startMinutes - b.startMinutes;
const taskActivitySchema = z.object({ events: z.array(taskEventSchema), comments: z.array(taskCommentSchema) });
const logKey = (habitId: EntityId, date: DateKey) => `${habitId}|${date}`;

const ilhaSomenteLeitura = () =>
  new RemoteError({ kind: 'api', status: 404, code: 'rota_inexistente', mensagem: 'A ilha antiga é só para leitura.' });
/** Chaves das escritas que podem mudar a sequência: hábitos e registros, sessões, descansos, perfil e apagar tudo. */
const SESSION_OPTIONALS = ['intention', 'habitId', 'goalId', 'taskId'] as const;
const STREAK_LOCKS = /^(habit|log|session|rest):|^(user|all)$/;
/** As que mudam a sequência, as compras, as tarefas e as metas mudam as conquistas. */
const ACHIEVEMENT_LOCKS = /^(habit|log|session|rest|house|room|task|goal):|^(user|all)$/;

class ApiRepository implements RemoteRepository {
  private readonly client: ApiClient;
  private readonly clock: Clock;
  private readonly historyDays: number;
  private readonly retries: number;

  private accountValue: Account = { id: '', name: '', email: '', image: null };
  private metadata: UserMetadata | null = null;
  /** O último perfil que o servidor confirmou, e quantas mudanças ainda estão a caminho. */
  private confirmedMetadata: UserMetadata | null = null;
  private metadataWrites = 0;
  private mascot: MascotState | null = null;
  private joiaCredit = 0;
  /** Joias dos registros que o sync não traz (veja `JoiasForaDoCache`). */
  private joiasForaDaJanela = 0;
  private streak: Streak | null = null;
  /** Chave do dia (`dayKey`) em que a sequência guardada foi lida; `null` quando uma escrita a envelheceu. */
  private streakDay: string | null = null;
  /** Conta as escritas que podem mudar a sequência, para não dar por nova uma leitura que cruzou com elas. */
  private streakVersion = 0;
  private freezes: FreezeSummary | null = null;
  /** Como `streakDay`, para o gelo (que envelhece com as mesmas escritas). */
  private freezesDay: string | null = null;
  private stats: ProfileStats | null = null;
  private statsStale = false;
  private achievements: Achievement[] | null = null;
  /** Como `streakDay` e `streakVersion`, para as conquistas. */
  private achievementsDay: DateKey | null = null;
  private achievementsVersion = 0;
  private readonly achievementListeners = new Set<(unlocked: Achievement[]) => void>();

  private readonly blocks = new Collection<RoutineBlock>((b) => b.id, cloneBlock);
  private readonly habits = new Collection<Habit>((h) => h.id, cloneHabit);
  private readonly habitLogs = new Collection<HabitLog>((l) => logKey(l.habitId, l.date), cloneHabitLog);
  private readonly sessions = new Collection<FocusSession>((s) => s.id, cloneSession);
  private readonly restDays = new Collection<RestDay>((r) => r.date, cloneRestDay);
  private readonly proposals = new Collection<WeeklyProposal>((p) => p.id, cloneProposal);
  private readonly goals = new Collection<Goal>((g) => g.id, cloneGoal);
  private readonly goalChests = new Collection<GoalChest>((b) => b.goalId, cloneGoalChest);
  private readonly islandPurchases = new Collection<IslandPurchase>((p) => p.item, cloneIslandPurchase);

  private readonly housePurchases = new Collection<Purchase>((p) => p.item, cloneIslandPurchase);
  private readonly roomDecor = new Collection<RoomDecor>((d) => d.item, cloneRoomDecor);
  private readonly freezePurchases = new Collection<Purchase>((p) => p.item, cloneIslandPurchase);

  private readonly tasks = new Collection<Task>((t) => t.id, cloneTask);
  private readonly subtasks = new Collection<TaskSubtask>((s) => s.id, cloneSubtask);
  private pomodoros: Record<EntityId, number> = {};

  /** Uma escrita por chave de cada vez, na ordem em que foram pedidas (escritas em chaves diferentes seguem em paralelo). */
  private readonly locks = new Map<string, Promise<void>>();
  /** Sobe quando uma escrita começa e quando termina: um sync que cruzou com alguma está velho. */
  private writes = 0;

  constructor(options: RemoteRepositoryOptions) {
    this.client = createApiClient(options);
    this.clock = options.clock ?? systemClock;
    this.historyDays = options.historyDays ?? DEFAULT_HISTORY_DAYS;
    this.retries = options.retries ?? 2;
  }

  get account(): Account {
    return { ...this.accountValue };
  }

  /**
   * Um sync que cruzou com uma escrita é descartado e pedido de novo, uma vez; cruzando outra vez, o cache fica como
   * está (as escritas já o atualizaram) e a próxima releitura acerta o resto.
   */
  async reload(): Promise<void> {
    for (let tentativa = 0; tentativa < 2; tentativa += 1) {
      // Escritas a caminho primeiro: a leitura não pode apagar do cache o que ainda não chegou ao servidor.
      await Promise.all(this.locks.values());
      const antes = this.writes;
      const query = syncRange(this.clock.now(), this.historyDays);
      const data = await readJson(await this.client.api.sync.$get({ query }));
      if (this.writes === antes) return this.applySync(data);
    }
  }

  private applySync(data: SyncData): void {
    this.accountValue = { id: data.user.id, name: data.user.name, email: data.user.email, image: data.user.image };
    this.metadata = data.metadata;
    this.mascot = data.mascot;
    this.streak = data.streak;
    this.streakDay = this.dayKey();
    this.stats = data.stats;
    this.statsStale = false;
    this.achievements = data.achievements;
    this.achievementsDay = this.today();
    this.blocks.replaceAll(data.blocks);
    this.habits.replaceAll(data.habits);
    this.habitLogs.replaceAll(data.habitLogs);
    this.sessions.replaceAll(data.sessions);
    this.restDays.replaceAll(data.restDays);
    this.proposals.replaceAll(data.proposals);
    this.goals.replaceAll(data.goals);
    this.goalChests.replaceAll(data.goalChests);
    this.tasks.replaceAll(data.tasks);
    this.subtasks.replaceAll(data.subtasks);
    this.pomodoros = { ...data.pomodoros };
    this.islandPurchases.replaceAll(data.islandPurchases);
    this.housePurchases.replaceAll(data.housePurchases);
    this.roomDecor.replaceAll(data.roomDecor);
    this.joiaCredit = data.joiaCredit;
    this.joiasForaDaJanela = data.joiasForaDaJanela;
    this.freezes = data.gelo;
    this.freezesDay = this.dayKey();
    this.freezePurchases.replaceAll(data.gelosComprados);
  }

  // ---------- Escrita com cache otimista ----------

  private serial(lock: string, task: () => Promise<void>): Promise<void> {
    this.writes += 1;
    const run = (this.locks.get(lock) ?? Promise.resolve()).then(task);
    const settle = () => {
      this.writes += 1;
      if (STREAK_LOCKS.test(lock)) this.expireStreak();
      if (ACHIEVEMENT_LOCKS.test(lock)) this.expireAchievements();
    };
    const settled = run.then(settle, settle);
    this.locks.set(lock, settled);
    void settled.then(() => {
      if (this.locks.get(lock) === settled) this.locks.delete(lock);
    });
    return run;
  }

  /** Repete só quando duas escritas colidiram no servidor. */
  private async withRetry<T>(task: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await task();
      } catch (error) {
        const colisao: ApiErrorCode = 'conflito_concorrente';
        if (!(error instanceof RemoteError) || error.code !== colisao || attempt >= this.retries) throw error;
      }
    }
  }

  /**
   * Grava `next` no cache (ou apaga, se `null`), manda `send` ao servidor e, se falhar, volta ao último valor confirmado.
   * O rollback só acontece se ninguém mexeu na mesma chave depois (compara a instância guardada).
   */
  private async write<V>(
    collection: Collection<V>,
    lock: string,
    key: string,
    next: V | null,
    send: () => Promise<void>,
    undoExtra?: () => void,
  ): Promise<void> {
    const settle = collection.begin(key, next);
    try {
      await this.serial(lock, () => this.withRetry(send));
    } catch (error) {
      if (settle(false)) undoExtra?.();
      throw error;
    }
    settle(true);
  }

  /**
   * Como `write`, para vários itens numa só chamada (`PUT /api/blocks` ou `/api/habits`, atômica no servidor).
   * Se falhar, cada item volta ao confirmado (só os que ninguém mexeu depois).
   */
  private async writeMany<V>(
    collection: Collection<V>,
    lock: string,
    items: readonly V[],
    keyOf: (item: V) => string,
    send: () => Promise<void>,
  ): Promise<void> {
    const settles = items.map((item) => collection.begin(keyOf(item), item));
    try {
      await this.serial(lock, () => this.withRetry(send));
    } catch (error) {
      for (const settle of settles) settle(false);
      throw error;
    }
    for (const settle of settles) settle(true);
  }

  private mascotFrom(mascot: MascotState | null): void {
    if (mascot) this.mascot = cloneMascot(mascot);
  }

  /** Guarda o que a escrita destravou e avisa quem quer comemorar. */
  private unlocked(fresh: Achievement[]): void {
    if (fresh.length === 0) return;
    const byId = new Map(fresh.map((item) => [item.id, item]));
    this.achievements = this.achievements?.map((item) => byId.get(item.id) ?? item) ?? null;
    for (const listener of this.achievementListeners) listener(fresh.map(cloneAchievement));
  }

  // ---------- Usuário (metadados da conta) ----------

  async getUser(): Promise<User | null> {
    return this.metadata ? userFromMetadata(this.accountValue.id, this.metadata) : null;
  }

  async saveUser(user: User): Promise<void> {
    await this.patchMetadata(metadataPatchFromUser(user));
  }

  async getPreferences(): Promise<Preferences> {
    return preferencesFromMetadata(this.metadata ?? DEFAULT_USER_METADATA);
  }

  async savePreferences(patch: PreferencesPatch): Promise<void> {
    await this.patchMetadata(patch);
  }

  async getGuia(): Promise<Guia> {
    const { guia } = this.metadata ?? DEFAULT_USER_METADATA;
    return { ...guia, dicas: [...guia.dicas] };
  }

  async saveGuia(patch: GuiaPatch): Promise<void> {
    await this.patchMetadata({ guia: patch });
  }

  private async patchMetadata(patch: UserMetadataPatch): Promise<void> {
    if (this.metadataWrites === 0) this.confirmedMetadata = this.metadata;
    this.metadataWrites += 1;
    // Otimista, com a mesma função que o servidor usa (o `completedAt` real vem na resposta).
    if (this.metadata) this.metadata = applyUserMetadataPatch(this.metadata, patch, this.clock.now());
    const mine = this.metadata;
    try {
      await this.serial('user', () =>
        this.withRetry(async () => {
          const { metadata } = await readJson(await this.client.api.me.metadata.$patch({ json: patch }));
          this.metadata = metadata;
          this.confirmedMetadata = metadata;
        }),
      );
    } catch (error) {
      // Volta ao confirmado, a não ser que uma mudança mais nova já esteja na tela.
      if (this.metadata === mine) this.metadata = this.confirmedMetadata;
      throw error;
    } finally {
      this.metadataWrites -= 1;
    }
  }

  // ---------- Blocos ----------

  async listBlocks(): Promise<RoutineBlock[]> {
    return this.blocks.values().sort(compareBlocks);
  }

  saveBlock(block: RoutineBlock): Promise<void> {
    const body = this.blockBody(block);
    return this.write(this.blocks, `block:${block.id}`, block.id, block, async () => {
      await readJson(await this.client.api.blocks[':id'].$put({ param: { id: block.id }, json: body }));
    });
  }

  saveBlocks(blocks: readonly RoutineBlock[]): Promise<void> {
    if (blocks.length === 0) return Promise.resolve();
    const body = blocks.map((block) => this.blockBody(block));
    return this.writeMany(this.blocks, 'blocks:batch', blocks, (b) => b.id, async () => {
      await readJson(await this.client.api.blocks.$put({ json: { blocks: body } }));
    });
  }

  /** Como no hábito: o ícone que o bloco em cache tinha e este não tem mais sai com `null` (omitir manteria). */
  private blockBody(block: RoutineBlock) {
    const removed = block.icon === undefined && this.blocks.peek(block.id)?.icon !== undefined;
    return removed ? { ...block, icon: null } : block;
  }

  deleteBlock(id: EntityId): Promise<void> {
    // O servidor solta os focos do bloco; o cache faz o mesmo, senão concluir um foco em andamento é recusado.
    const relink = this.unlinkSessions('blockId', id);
    return this.write(
      this.blocks,
      `block:${id}`,
      id,
      null,
      async () => {
        await readJson(await this.client.api.blocks[':id'].$delete({ param: { id } }));
      },
      relink,
    );
  }

  // ---------- Hábitos ----------

  async listHabits(): Promise<Habit[]> {
    return this.habits.values();
  }

  /**
   * Na API, campo omitido mantém o gravado e `null` limpa: o que o hábito em cache tinha e este não tem mais vai como
   * `null` (o lembrete desligado, como `false`).
   */
  private habitBody(habit: Habit) {
    const cached = this.habits.peek(habit.id);
    const removed = <K extends 'goalId' | 'icon' | 'color' | 'period' | 'reminderMinutes'>(key: K) =>
      habit[key] === undefined && cached?.[key] !== undefined ? null : habit[key];
    return {
      ...habit,
      goalId: removed('goalId'),
      icon: removed('icon'),
      color: removed('color'),
      period: removed('period'),
      reminderMinutes: removed('reminderMinutes'),
      reminderOn: habit.reminderOn ?? (cached?.reminderOn ? false : undefined),
    };
  }

  /** A meta nova do hábito precisa ter chegado ao servidor. */
  private async afterGoals(habits: readonly Habit[]): Promise<void> {
    await Promise.all(habits.map((habit) => (habit.goalId === undefined ? undefined : this.locks.get(`goal:${habit.goalId}`))));
  }

  saveHabit(habit: Habit): Promise<void> {
    const body = this.habitBody(habit);
    return this.write(this.habits, `habit:${habit.id}`, habit.id, habit, async () => {
      await this.afterGoals([habit]);
      await readJson(await this.client.api.habits[':id'].$put({ param: { id: habit.id }, json: body }));
    });
  }

  saveHabits(habits: readonly Habit[]): Promise<void> {
    if (habits.length === 0) return Promise.resolve();
    const body = habits.map((habit) => this.habitBody(habit));
    return this.writeMany(this.habits, 'habits:batch', habits, (h) => h.id, async () => {
      await this.afterGoals(habits);
      await readJson(await this.client.api.habits.$put({ json: { habits: body } }));
    });
  }

  deleteHabit(id: EntityId): Promise<void> {
    // O servidor apaga os registros do hábito junto e solta os focos; o cache faz o mesmo e devolve se der erro.
    const relink = this.unlinkSessions('habitId', id);
    const logs = this.habitLogs.raw().filter((log) => log.habitId === id);
    for (const log of logs) this.habitLogs.remove(logKey(log.habitId, log.date));
    return this.write(
      this.habits,
      `habit:${id}`,
      id,
      null,
      async () => {
        await readJson(await this.client.api.habits[':id'].$delete({ param: { id } }));
        await this.refreshJoiasForaDaJanela();
      },
      () => {
        relink();
        for (const log of logs) this.habitLogs.restore(logKey(log.habitId, log.date), log);
      },
    );
  }

  async listHabitLogs(range?: DateRange): Promise<HabitLog[]> {
    return this.habitLogs
      .values()
      .filter((log) => !range || inRange(log.date, range.from, range.to))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  saveHabitLog(log: HabitLog): Promise<void> {
    const { habitId, date } = log;
    return this.write(this.habitLogs, `log:${logKey(habitId, date)}`, logKey(habitId, date), log, async () => {
      const { newAchievements } = await readJson(
        await this.client.api['habit-logs'][':habitId'][':date'].$put({ param: { habitId, date }, json: log }),
      );
      this.unlocked(newAchievements);
    });
  }

  deleteHabitLog(habitId: EntityId, date: DateKey): Promise<void> {
    return this.write(this.habitLogs, `log:${logKey(habitId, date)}`, logKey(habitId, date), null, async () => {
      await readJson(await this.client.api['habit-logs'][':habitId'][':date'].$delete({ param: { habitId, date } }));
    });
  }

  // ---------- Sessões de foco ----------

  async listSessions(): Promise<FocusSession[]> {
    return this.sessions.values().sort((a, b) => a.startedAt - b.startedAt);
  }

  /** O alvo pode estar sendo criado agora: o foco espera a escrita dele. A sessão fica como o servidor devolveu. */
  saveSession(session: FocusSession): Promise<void> {
    const { id, habitId, goalId, taskId } = session;
    const previous = this.sessions.peek(id);
    const body = this.sessionBody(session, previous);
    const targets = [habitId && `habit:${habitId}`, goalId && `goal:${goalId}`, taskId && `task:${taskId}`];
    let stored: FocusSession | undefined;
    const done = this.write(this.sessions, `session:${id}`, id, session, async () => {
      await Promise.all(targets.map((lock) => (lock ? this.locks.get(lock) : undefined)));
      const { session: saved, mascot, newAchievements } = await readJson(
        await this.client.api.sessions[':id'].$put({ param: { id }, json: body }),
      );
      // Muda a instância guardada no lugar (o rollback compara identidade): o vínculo é o do servidor.
      if (stored) {
        for (const key of SESSION_OPTIONALS) delete stored[key];
        Object.assign(stored, saved);
      }
      if (saved.state === 'concluida' && previous?.state !== 'concluida' && saved.taskId !== undefined) {
        this.pomodoros[saved.taskId] = (this.pomodoros[saved.taskId] ?? 0) + 1;
      }
      this.mascotFrom(mascot);
      this.unlocked(newAchievements);
    });
    // `write` já guardou a cópia otimista antes de devolver a promessa.
    stored = this.sessions.peek(id);
    return done;
  }

  /** Como no hábito: a intenção ou o vínculo que a sessão em cache tinha e esta não tem mais vai como `null`. */
  private sessionBody(session: FocusSession, cached: FocusSession | undefined) {
    const removed = (key: (typeof SESSION_OPTIONALS)[number]) =>
      session[key] === undefined && cached?.[key] !== undefined ? null : session[key];
    return {
      ...session,
      intention: removed('intention'),
      habitId: removed('habitId'),
      goalId: removed('goalId'),
      taskId: removed('taskId'),
    };
  }

  /** Solta no cache os focos ligados ao alvo apagado. Devolve como desfazer (só nas sessões que ninguém mexeu depois). */
  private unlinkSessions(key: LinkKey | 'blockId', id: EntityId): () => void {
    const released = this.sessions
      .raw()
      .filter((session) => session[key] === id)
      .map((session) => {
        const { [key]: _removed, ...rest } = session;
        return { before: session, after: this.sessions.put(rest) };
      });
    return () => {
      for (const { before, after } of released) {
        if (this.sessions.peek(before.id) === after) this.sessions.restore(before.id, before);
      }
    };
  }

  async getPomodoros(): Promise<Record<EntityId, number>> {
    await Promise.all(this.locks.values());
    return Object.fromEntries(Object.entries(this.pomodoros).filter(([taskId]) => this.tasks.peek(taskId) !== undefined));
  }

  // ---------- Dias de descanso ----------

  async listRestDays(): Promise<RestDay[]> {
    return this.restDays.values().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  saveRestDay(restDay: RestDay): Promise<void> {
    const { date } = restDay;
    return this.write(this.restDays, `rest:${date}`, date, restDay, async () => {
      const { mascot, newAchievements } = await readJson(await this.client.api['rest-days'][':date'].$put({ param: { date } }));
      this.mascotFrom(mascot);
      this.unlocked(newAchievements);
    });
  }

  deleteRestDay(date: DateKey): Promise<void> {
    return this.write(this.restDays, `rest:${date}`, date, null, async () => {
      const { mascot } = await readJson(await this.client.api['rest-days'][':date'].$delete({ param: { date } }));
      this.mascotFrom(mascot);
    });
  }

  // ---------- Propostas ----------

  async listProposals(): Promise<WeeklyProposal[]> {
    return this.proposals.values().sort((a, b) => (a.weekStart < b.weekStart ? 1 : a.weekStart > b.weekStart ? -1 : 0));
  }

  saveProposal(proposal: WeeklyProposal): Promise<void> {
    return this.write(this.proposals, `proposal:${proposal.id}`, proposal.id, proposal, async () => {
      await readJson(await this.client.api.proposals[':id'].$put({ param: { id: proposal.id }, json: proposal }));
    });
  }

  async generateProposal(date?: GenerateProposalBody['date']): Promise<GenerateProposalResponse> {
    const response = await this.callAndParse(
      'proposal:generate',
      async () => await this.client.api.proposals.generate.$post({ json: date === undefined ? {} : { date } }),
      generateProposalResponseSchema,
    );
    if (response.outcome === 'proposta' || response.outcome === 'existente') this.proposals.put(response.proposal);
    return response;
  }

  async decideProposal(id: EntityId, decision: ProposalDecisionBody): Promise<ProposalDecisionResponse> {
    try {
      const response = await this.callAndParse(
        `proposal:${id}`,
        async () => await this.client.api.proposals[':id'].decision.$post({ param: { id }, json: decision }),
        proposalDecisionResponseSchema,
      );
      this.proposals.put(response.proposal);
      this.blocks.replaceAll(response.blocks);
      return response;
    } catch (error) {
      // O servidor é a verdade: se recusou, o cache pode estar atrás (bloco mexido em outro aparelho). Releia sem esconder o erro.
      if (error instanceof RemoteError && error.kind === 'api') await this.reload().catch(() => undefined);
      throw error;
    }
  }

  /** Uma chamada em série por chave, com repetição em `conflito_concorrente`; a resposta passa pelo schema do contrato. */
  private async callAndParse<S extends z.ZodType>(
    lock: string,
    send: () => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>,
    schema: S,
  ): Promise<z.output<S>> {
    let result: z.output<S> | undefined;
    await this.serial(lock, () =>
      this.withRetry(async () => {
        const raw = await readJson(await send());
        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          throw new RemoteError({ kind: 'resposta_invalida', mensagem: MENSAGENS_DA_API.erro_interno, cause: parsed.error });
        }
        result = parsed.data;
      }),
    );
    if (result === undefined) throw new RemoteError({ kind: 'resposta_invalida', mensagem: MENSAGENS_DA_API.erro_interno });
    return result;
  }

  // ---------- Metas ----------

  async listGoals(): Promise<Goal[]> {
    return this.goals.values().sort((a, b) => a.createdAt - b.createdAt);
  }

  saveGoal(goal: Goal): Promise<void> {
    return this.write(this.goals, `goal:${goal.id}`, goal.id, goal, async () => {
      const { newAchievements } = await readJson(await this.client.api.goals[':id'].$put({ param: { id: goal.id }, json: goal }));
      this.unlocked(newAchievements);
    });
  }

  deleteGoal(id: EntityId): Promise<void> {
    // O servidor solta o vínculo das tarefas e dos hábitos e apaga o baú; o cache faz o mesmo e devolve se der erro.
    const chest = this.goalChests.peek(id);
    this.goalChests.remove(id);
    const habits = this.habits.raw().filter((habit) => habit.goalId === id);
    const released = habits.map(({ goalId: _goalId, ...habit }) => this.habits.put(habit));
    const linked = this.tasks.raw().filter((task) => task.goalId === id);
    const unlinked = linked.map(({ goalId: _goalId, ...task }) => this.tasks.put(task));
    const relink = this.unlinkSessions('goalId', id);
    return this.write(
      this.goals,
      `goal:${id}`,
      id,
      null,
      async () => {
        await readJson(await this.client.api.goals[':id'].$delete({ param: { id } }));
      },
      () => {
        relink();
        if (chest !== undefined) this.goalChests.restore(id, chest);
        habits.forEach((habit, i) => {
          if (this.habits.peek(habit.id) === released[i]) this.habits.restore(habit.id, habit);
        });
        linked.forEach((task, i) => {
          if (this.tasks.peek(task.id) === unlinked[i]) this.tasks.restore(task.id, task);
        });
      },
    );
  }

  async listGoalChests(): Promise<GoalChest[]> {
    return this.goalChests.values().sort((a, b) => a.abertoEm - b.abertoEm);
  }

  /** Usa a mesma fila da meta, para a conclusão chegar antes. As joias e a hora ficam as do servidor. */
  saveGoalChest(chest: GoalChest): Promise<void> {
    const { goalId } = chest;
    return this.write(this.goalChests, `goal:${goalId}`, goalId, chest, async () => {
      const saved = await readJson(await this.client.api.goals[':id'].chest.$post({ param: { id: goalId } }));
      this.goalChests.put(saved.chest);
      this.unlocked(saved.newAchievements);
    });
  }

  // ---------- Tarefas ----------

  async listTasks(): Promise<Task[]> {
    return this.tasks.values().sort((a, b) => a.createdAt - b.createdAt);
  }

  /**
   * O cartão aparece na hora. As escritas de uma tarefa (ela, subtarefas e comentários) seguem em ordem.
   */
  saveTask(task: Task): Promise<void> {
    const { id, goalId } = task;
    const previous = this.tasks.peek(id);
    const next: Task = previous ? { ...task, createdAt: previous.createdAt } : task;
    let stored: Task | undefined;
    const done = this.write(this.tasks, `task:${id}`, id, next, async () => {
      // A meta pode estar sendo criada agora: espera a escrita dela.
      if (goalId !== undefined) await this.locks.get(`goal:${goalId}`);
      const { task: saved, newAchievements } = await readJson(await this.client.api.tasks[':id'].$put({ param: { id }, json: task }));
      // Muda as instâncias guardadas no lugar: o rollback compara identidade.
      const server = { createdAt: saved.createdAt };
      // A minha cópia (a que um rollback posterior devolve) e a atual.
      for (const cached of [stored, this.tasks.peek(id)]) {
        if (cached) Object.assign(cached, server);
      }
      this.unlocked(newAchievements);
    });
    // `write` já guardou a cópia otimista antes de devolver a promessa.
    stored = this.tasks.peek(id);
    return done;
  }

  deleteTask(id: EntityId): Promise<void> {
    const own = this.subtasks.raw().filter((subtask) => subtask.taskId === id);
    for (const subtask of own) this.subtasks.remove(subtask.id);
    const relink = this.unlinkSessions('taskId', id);
    return this.write(
      this.tasks,
      `task:${id}`,
      id,
      null,
      async () => {
        await readJson(await this.client.api.tasks[':id'].$delete({ param: { id } }));
      },
      () => {
        relink();
        for (const subtask of own) this.subtasks.restore(subtask.id, subtask);
      },
    );
  }

  async listSubtasks(): Promise<TaskSubtask[]> {
    return this.subtasks.values().sort((a, b) => a.position - b.position);
  }

  saveSubtask(subtask: TaskSubtask): Promise<void> {
    const { id, taskId } = subtask;
    return this.write(this.subtasks, `task:${taskId}`, id, subtask, async () => {
      await readJson(await this.client.api.tasks[':id'].subtasks[':subId'].$put({ param: { id: taskId, subId: id }, json: subtask }));
    });
  }

  deleteSubtask(taskId: EntityId, id: EntityId): Promise<void> {
    return this.write(this.subtasks, `task:${taskId}`, id, null, async () => {
      await readJson(await this.client.api.tasks[':id'].subtasks[':subId'].$delete({ param: { id: taskId, subId: id } }));
    });
  }

  /** Comentários e histórico não ficam em cache: são lidos quando a gaveta abre. */
  addTaskComment(comment: TaskComment): Promise<void> {
    const { taskId } = comment;
    return this.serial(`task:${taskId}`, () =>
      this.withRetry(async () => {
        await readJson(await this.client.api.tasks[':id'].comments.$post({ param: { id: taskId }, json: comment }));
      }),
    );
  }

  /** `GET /api/tasks/:id/activity`, depois das escritas pendentes da tarefa. */
  async listTaskActivity(id: EntityId): Promise<TaskActivity> {
    await this.locks.get(`task:${id}`);
    return this.callAndParse(
      `activity:${id}`,
      async () => await this.client.api.tasks[':id'].activity.$get({ param: { id } }),
      taskActivitySchema,
    );
  }

  // ---------- Ilha ----------

  async listIslandPurchases(): Promise<IslandPurchase[]> {
    return this.islandPurchases.values().sort((a, b) => a.createdAt - b.createdAt);
  }

  /** A ilha antiga só é lida: a API não grava mais compras nela (o que vale é a casa). */
  saveIslandPurchase(_purchase: IslandPurchase): Promise<void> {
    return Promise.reject(ilhaSomenteLeitura());
  }

  // ---------- Casa e quarto ----------

  async listHousePurchases(): Promise<Purchase[]> {
    return this.housePurchases.values().sort((a, b) => a.createdAt - b.createdAt);
  }

  /** O servidor confere o saldo e o preço; se recusar, a compra sai do cache e o erro sobe. */
  saveHousePurchase(purchase: Purchase): Promise<void> {
    const { item } = purchase;
    return this.write(this.housePurchases, `house:${item}`, item, purchase, async () => {
      const { newAchievements } = await readJson(await this.client.api.house[':item'].$put({ param: { item }, json: purchase }));
      this.unlocked(newAchievements);
    });
  }

  async listRoomDecor(): Promise<RoomDecor[]> {
    return this.roomDecor.values().sort((a, b) => a.createdAt - b.createdAt);
  }

  saveRoomDecor(decor: RoomDecor): Promise<void> {
    const { item } = decor;
    return this.write(this.roomDecor, `room:${item}`, item, decor, async () => {
      const { newAchievements } = await readJson(await this.client.api.room[':item'].$put({ param: { item }, json: decor }));
      this.unlocked(newAchievements);
    });
  }

  async moveRoomDecor(item: string, spot: RoomSpot): Promise<void> {
    const atual = this.roomDecor.peek(item);
    if (!atual) return;
    await this.write(this.roomDecor, `room:${item}`, item, { ...atual, ...spot }, async () => {
      await readJson(await this.client.api.room[':item'].$patch({ param: { item }, json: spot }));
    });
  }

  async getJoiasForaDaJanela(): Promise<number> {
    return this.joiasForaDaJanela;
  }

  /** Relê só o que veio de fora da janela: apagar um hábito leva registros antigos junto. */
  private async refreshJoiasForaDaJanela(): Promise<void> {
    if (this.joiasForaDaJanela === 0) return;
    try {
      const query = syncRange(this.clock.now(), this.historyDays);
      this.joiasForaDaJanela = (await readJson(await this.client.api.sync.$get({ query }))).joiasForaDaJanela;
    } catch {
      // A exclusão já valeu; o próximo `reload` acerta o saldo.
    }
  }

  async getJoiaCredit(): Promise<number> {
    return this.joiaCredit;
  }

  // ---------- Estado do sapo ----------

  async getMascotState(): Promise<MascotState | null> {
    return this.mascot ? cloneMascot(this.mascot) : null;
  }

  /** O servidor é quem calcula o sapo (ao encerrar sessão e ao mexer em descanso). Aqui só atualiza o cache da sessão. */
  async saveMascotState(state: MascotState): Promise<void> {
    this.mascot = cloneMascot(state);
  }

  // ---------- Sequência ----------

  private today(): DateKey {
    return dateKeyOf(this.clock.now(), this.metadata?.timezone ?? DEFAULT_TIMEZONE);
  }

  /** Chave da sequência e do gelo guardados: muda na virada do app e no começo do dia da pessoa. */
  private dayKey(): string {
    const timeZone = this.metadata?.timezone ?? DEFAULT_TIMEZONE;
    return `${this.today()}|${dateKeyOf(this.clock.now(), timeZone, this.metadata?.profile?.dayStartMinutes)}`;
  }

  private expireStreak(): void {
    this.streakVersion += 1;
    this.streakDay = null;
    this.freezesDay = null;
    this.statsStale = true;
  }

  async getStreak(): Promise<Streak> {
    await Promise.all(this.locks.values());
    const day = this.dayKey();
    if (this.streak && this.streakDay === day) return cloneStreak(this.streak);
    const version = this.streakVersion;
    try {
      const raw = await readJson(await this.client.api.streak.$get());
      this.streak = streakResponseSchema.parse(raw).streak;
      if (version === this.streakVersion) this.streakDay = day;
    } catch (error) {
      if (!this.streak) throw error;
    }
    return cloneStreak(this.streak);
  }

  // ---------- Gelo ----------

  async listFreezePurchases(): Promise<Purchase[]> {
    return this.freezePurchases.values().sort((a, b) => a.createdAt - b.createdAt);
  }

  async getFreezes(): Promise<FreezeSummary> {
    await Promise.all(this.locks.values());
    const day = this.dayKey();
    if (this.freezes && this.freezesDay === day) return cloneFreezeSummary(this.freezes);
    const version = this.streakVersion;
    try {
      const raw = await readJson(await this.client.api.gelo.$get());
      this.applyFreezes(freezeStatusResponseSchema.parse(raw));
      if (version === this.streakVersion) this.freezesDay = day;
    } catch (error) {
      if (!this.freezes) throw error;
    }
    if (!this.freezes) throw new RemoteError({ kind: 'resposta_invalida', mensagem: MENSAGENS_DA_API.erro_interno });
    return cloneFreezeSummary(this.freezes);
  }

  async getFreezeDates(): Promise<DateKey[]> {
    await Promise.all(this.locks.values());
    const raw = await readJson(await this.client.api.gelo.$get());
    const status = freezeStatusResponseSchema.parse(raw);
    this.applyFreezes(status);
    return status.usados;
  }

  async buyFreeze(): Promise<void> {
    // O saldo depende de tudo o que rende joias: espera as escritas pendentes.
    await Promise.all(this.locks.values());
    const status = await this.callAndParse('gelo', async () => await this.client.api.gelo.$post(), freezeStatusResponseSchema);
    this.applyFreezes(status);
    this.freezesDay = this.dayKey();
  }

  async markFreezesSeen(): Promise<void> {
    const before = this.freezes;
    const mine = before ? { ...before, recentes: [] } : null;
    this.freezes = mine;
    try {
      await this.serial('gelo', () =>
        this.withRetry(async () => {
          await readJson(await this.client.api.gelo.visto.$put());
        }),
      );
    } catch (error) {
      if (this.freezes === mine) this.freezes = before;
      throw error;
    }
  }

  private applyFreezes({ guardados, max, recentes, compras }: FreezeStatusResponse): void {
    this.freezes = { guardados, max, recentes };
    this.freezePurchases.replaceAll(compras);
  }

  // ---------- Conquistas ----------

  private expireAchievements(): void {
    this.achievementsVersion += 1;
    this.achievementsDay = null;
  }

  async getAchievements(): Promise<Achievement[]> {
    await Promise.all(this.locks.values());
    const day = this.today();
    if (this.achievements && this.achievementsDay === day) return this.achievements.map(cloneAchievement);
    const version = this.achievementsVersion;
    try {
      const raw = await readJson(await this.client.api.achievements.$get());
      this.achievements = achievementsResponseSchema.parse(raw).achievements;
      if (version === this.achievementsVersion) this.achievementsDay = day;
    } catch (error) {
      if (!this.achievements) throw error;
    }
    return this.achievements.map(cloneAchievement);
  }

  onNewAchievements(listener: (unlocked: Achievement[]) => void): () => void {
    this.achievementListeners.add(listener);
    return () => void this.achievementListeners.delete(listener);
  }

  // ---------- Perfil e conta ----------

  async getStats(): Promise<ProfileStats> {
    await Promise.all(this.locks.values());
    if (this.stats && !this.statsStale) return { ...this.stats };
    const version = this.streakVersion;
    try {
      const raw = await readJson(await this.client.api.stats.$get());
      this.stats = statsResponseSchema.parse(raw).stats;
      if (version === this.streakVersion) this.statsStale = false;
    } catch (error) {
      if (!this.stats) throw error;
    }
    return { ...this.stats };
  }

  async getHabitStats(id: EntityId): Promise<HabitStats> {
    await Promise.all(this.locks.values());
    const raw = await readJson(await this.client.api.habits[':id'].stats.$get({ param: { id } }));
    return habitStatsResponseSchema.parse(raw).stats;
  }

  async getMetrics(): Promise<ProfileMetrics> {
    await Promise.all(this.locks.values());
    const raw = await readJson(await this.client.api.profile.metrics.$get());
    return metricsResponseSchema.parse(raw).metrics;
  }

  async exportData(): Promise<Record<string, unknown>> {
    await Promise.all(this.locks.values());
    return readJson(await this.client.api.data.export.$get());
  }

  // ---------- Avisos por push (PWA): /api/push ----------

  /** A chave pública VAPID, o `applicationServerKey` da inscrição. Falha com `push_nao_configurado` se o servidor não tem as chaves. */
  async getPushConfig(): Promise<string> {
    const raw = await readJson(await this.client.api.push.config.$get());
    return pushConfigResponseSchema.parse(raw).publicKey;
  }

  async listPushDevices(): Promise<PushDevice[]> {
    const raw = await readJson(await this.client.api.push.subscriptions.$get());
    return pushDevicesResponseSchema.parse(raw).devices;
  }

  /** Guarda a inscrição deste aparelho. Repetir é seguro (só renova), então pode tentar de novo. */
  async subscribePush(subscription: PushSubscribeBody): Promise<PushDevice> {
    return this.withRetry(async () => {
      const raw = await readJson(await this.client.api.push.subscriptions.$post({ json: subscription }));
      return pushDeviceResponseSchema.parse(raw).device;
    });
  }

  /** Tira da conta o aparelho que tem este endereço (o app sabe o endereço, não o id). */
  async unsubscribePush(endpoint: string): Promise<void> {
    await this.withRetry(async () => {
      await readJson(await this.client.api.push.subscriptions.$delete({ query: { endpoint } }));
    });
  }

  async removePushDevice(id: string): Promise<void> {
    await this.withRetry(async () => {
      await readJson(await this.client.api.push.subscriptions[':id'].$delete({ param: { id } }));
    });
  }

  /** Pede um aviso de teste. Sem nova tentativa automática: repetir mandaria dois avisos. */
  async sendPushTest(): Promise<PushTestResult> {
    const raw = await readJson(await this.client.api.push.test.$post());
    return pushTestResponseSchema.parse(raw);
  }

  async getPushPreferences(): Promise<PushPreferences> {
    const raw = await readJson(await this.client.api.push.preferences.$get());
    return pushPreferencesResponseSchema.parse(raw).preferences;
  }

  async savePushPreferences(patch: PushPreferencesPatch): Promise<PushPreferences> {
    return this.withRetry(async () => {
      const raw = await readJson(await this.client.api.push.preferences.$patch({ json: patch }));
      return pushPreferencesResponseSchema.parse(raw).preferences;
    });
  }

  async listConnections(): Promise<McpConnection[]> {
    const raw = await readJson(await this.client.api.mcp.connections.$get());
    return mcpConnectionsResponseSchema.parse(raw).connections;
  }

  async disconnect(clientId: string): Promise<void> {
    await this.withRetry(async () => {
      await readJson(await this.client.api.mcp.connections[':clientId'].$delete({ param: { clientId } }));
    });
  }

  async deleteAccount(): Promise<void> {
    await this.serial('all', async () => {
      await readJson(await this.client.api.account.$delete({ json: { confirm: ACCOUNT.deleteConfirmation } }));
      this.clearCache();
      this.accountValue = { id: '', name: '', email: '', image: null };
      this.metadata = null;
      this.streak = null;
      this.stats = null;
      this.achievements = null;
      this.freezes = null;
    });
  }

  private clearCache(): void {
    const collections = [this.blocks, this.habits, this.habitLogs, this.sessions, this.restDays, this.proposals, this.goals, this.goalChests, this.tasks, this.subtasks, this.islandPurchases, this.housePurchases, this.roomDecor, this.freezePurchases];
    for (const collection of collections) {
      collection.clear();
    }
    this.mascot = null;
    this.joiaCredit = 0;
    this.joiasForaDaJanela = 0;
    this.pomodoros = {};
  }

  // ---------- Apagar tudo ----------

  /** `DELETE /api/data` e depois zera o perfil (a pessoa volta ao onboarding). Sem otimismo: só limpa o cache com o servidor confirmando. */
  async clearAll(): Promise<void> {
    await this.serial('all', () =>
      this.withRetry(async () => {
        await readJson(await this.client.api.data.$delete());
        this.clearCache();
        const { metadata } = await readJson(
          await this.client.api.me.metadata.$patch({ json: { profile: null, onboardingCompleted: false } }),
        );
        this.metadata = metadata;
      }),
    );
  }
}
