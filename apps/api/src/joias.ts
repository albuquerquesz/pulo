import type { FontesDeJoias, SessaoRecebida } from '@pulo/core/domain/joias';
import { focusSessionMapper, goalChestMapper, goalMapper, habitLogMapper, restDayMapper } from '@pulo/db';
import type { Client } from './http';
import { goalChestSelect, goalSelect, habitLogSelect, restDaySelect, sessionSelect } from './selects';

/** A sessão do domínio mais a hora em que o servidor a recebeu, que os tetos de joias olham. */
export function sessaoRecebida({ criadaEm, ...row }: Parameters<typeof focusSessionMapper.toDomain>[0] & { criadaEm?: Date | null }): SessaoRecebida {
  return { ...focusSessionMapper.toDomain(row), ...(criadaEm ? { recebidaEm: criadaEm.getTime() } : {}) };
}

/** Tudo o que gera joias, de todo o histórico. Seis leituras fixas, numa transação de quem chama. */
export async function lerFontesDeJoias(tx: Client, userId: string): Promise<FontesDeJoias> {
  const where = { userId };
  const habitLogs = await tx.habitLog.findMany({ where, select: habitLogSelect });
  const sessions = await tx.focusSession.findMany({ where, select: sessionSelect });
  const restDays = await tx.restDay.findMany({ where, select: restDaySelect });
  const goals = await tx.goal.findMany({ where, select: goalSelect });
  const baus = await tx.goalChest.findMany({ where, select: goalChestSelect });
  const credito = await tx.joiaCredit.findUnique({ where, select: { amount: true } });
  return {
    habitLogs: habitLogs.map(habitLogMapper.toDomain),
    sessions: sessions.map(sessaoRecebida),
    restDays: restDays.map(restDayMapper.toDomain),
    goals: goals.map(goalMapper.toDomain),
    baus: baus.map(goalChestMapper.toDomain),
    credito: credito?.amount ?? 0,
  };
}
