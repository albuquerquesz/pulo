import { dateKeyOf } from '@pulo/core/domain/day';
import { habitsForDate } from '@pulo/core/domain/habits';
import { verSequencia } from '@pulo/core/domain/streak';
import type { Clock, Repository, User } from '@pulo/core/domain/types';

import type { HabitoDeHoje } from '../hoje/logic';

export interface DiaCompleto {
  /** A sequência antes da última marca e depois dela. */
  de: number;
  para: number;
}

/** Se marcar este hábito é o que falta para todos os de hoje ficarem feitos. */
export const fechaODia = (habitos: readonly Pick<HabitoDeHoje, 'id' | 'feito'>[], id: string): boolean =>
  habitos.some((h) => h.id === id && !h.feito) && habitos.every((h) => h.id === id || h.feito);

export function textoDoDiaCompleto({ de, para }: DiaCompleto): string {
  if (para <= de) return 'Dia completo!';
  return `Dia completo! ${para} ${para === 1 ? 'dia seguido' : 'dias seguidos'}`;
}

/** Sem armazenamento (navegação privada), vale a memória da página. */
const jaComemorados = new Set<string>();

/** Verdadeiro só na primeira vez para esta chave. */
function primeiraVez(chave: string): boolean {
  if (jaComemorados.has(chave)) return false;
  try {
    if (window.sessionStorage.getItem(chave) !== null) return false;
    window.sessionStorage.setItem(chave, '1');
  } catch {
    jaComemorados.add(chave);
  }
  return true;
}

/**
 * Chamado depois de gravar a marca que fecharia o dia. Confere nos registros que todos os hábitos de hoje estão feitos
 * e devolve a comemoração uma única vez por dia; `null` se não é para comemorar.
 */
export async function comemorarDiaCompleto(repo: Repository, clock: Clock, user: User, antes: number): Promise<DiaCompleto | null> {
  const hoje = dateKeyOf(clock.now(), user.timezone);
  const [habitos, registros] = await Promise.all([repo.listHabits(), repo.listHabitLogs({ from: hoje, to: hoje })]);
  const feitos = new Set(registros.filter((r) => r.date === hoje).map((r) => r.habitId));
  const deHoje = habitsForDate(habitos, hoje);
  if (deHoje.length === 0 || !deHoje.every((h) => feitos.has(h.id))) return null;
  const { atual } = await verSequencia(repo, clock);
  if (!primeiraVez(`pulo:dia-completo:${user.id}:${hoje}`)) return null;
  return { de: antes, para: atual };
}
