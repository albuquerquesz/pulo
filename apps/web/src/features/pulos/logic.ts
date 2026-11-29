import type { FocusSession, Goal, HabitLog, Repository } from '@pulo/core/domain/types';
import type { Guia } from '@pulo/core/domain/user-metadata';

import type { FonteDoGuia } from '../app/conta';

/** Telas de entrada e as cenas cheias (foco e Ilha): o cartão nunca aparece nelas. */
const TELAS_SEM_CARTAO: readonly string[] = ['/onboarding', '/welcome', '/casa', '/ilha'];

export const cartaoNaTela = (caminho: string): boolean =>
  !TELAS_SEM_CARTAO.includes(caminho) && !caminho.startsWith('/oauth/');

export interface DadosDasMissoes {
  registros: readonly HabitLog[];
  sessoes: readonly FocusSession[];
  metas: readonly Goal[];
  guia: Guia;
}

export interface Missao {
  id: 'habito' | 'foco' | 'meta' | 'ilha';
  titulo: string;
  para: '/' | '/casa' | '/metas' | '/ilha';
  feita: boolean;
}

export function missoes({ registros, sessoes, metas, guia }: DadosDasMissoes): Missao[] {
  return [
    { id: 'habito', titulo: 'Marque um hábito', para: '/', feita: registros.length > 0 },
    { id: 'foco', titulo: 'Faça um foco', para: '/casa', feita: sessoes.some((s) => s.state === 'concluida') },
    { id: 'meta', titulo: 'Crie uma meta', para: '/metas', feita: metas.length > 0 },
    { id: 'ilha', titulo: 'Visite a Ilha', para: '/ilha', feita: guia.dicas.includes('ilha') },
  ];
}

export interface PrimeirosPassos {
  estado: Guia['estado'];
  missoes: Missao[];
}

/** O remoto responde tudo do que já veio no sync: nenhuma leitura daqui vai à rede. */
export async function carregarPrimeirosPassos(repo: Repository & FonteDoGuia): Promise<PrimeirosPassos> {
  const [guia, registros, sessoes, metas] = await Promise.all([repo.getGuia(), repo.listHabitLogs(), repo.listSessions(), repo.listGoals()]);
  return { estado: guia.estado, missoes: missoes({ registros, sessoes, metas, guia }) };
}

/** Marca a Ilha como visitada, gravando só na primeira vez. */
export async function registrarVisitaNaIlha(repo: FonteDoGuia): Promise<void> {
  const { dicas } = await repo.getGuia();
  if (!dicas.includes('ilha')) await repo.saveGuia({ dica: 'ilha' });
}
