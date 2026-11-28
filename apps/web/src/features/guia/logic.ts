import { DICAS_DO_GUIA, type DicaDoGuia, type Guia } from '@pulo/core/domain/user-metadata';
import type { Repository, User } from '@pulo/core/domain/types';

/**
 * O guia vale para contas criadas a partir do lançamento dele (28/11/2026, 00h em Brasília).
 * Quem já usava o app não vê um passo a passo do que já conhece.
 */
export const GUIA_VALE_DESDE = Date.UTC(2026, 10, 28, 3);

export type IdDoPasso = 'habito' | 'foco' | 'loja';

export interface Passo {
  id: IdDoPasso;
  titulo: string;
  detalhe: string;
  feito: boolean;
  /** Para onde o "Ir" leva. */
  para: '/' | '/casa';
}

export interface Progresso {
  passos: readonly Passo[];
  feitos: number;
  total: number;
  completo: boolean;
}

/** O que os dados já dizem: hábito marcado e foco começado contam sozinhos, a loja vista vem do guia. */
export interface Feitos {
  habito: boolean;
  foco: boolean;
  loja: boolean;
}

export function progressoDoGuia(feitos: Feitos): Progresso {
  const passos: Passo[] = [
    { id: 'habito', titulo: 'Marque um hábito', detalhe: 'Cada hábito feito é uma vitória-régia para o sapo.', feito: feitos.habito, para: '/' },
    { id: 'foco', titulo: 'Faça um foco', detalhe: 'Na Casa, a partir de 15 minutos. Rende joias.', feito: feitos.foco, para: '/casa' },
    { id: 'loja', titulo: 'Espie a loja da Casa', detalhe: 'É onde as joias viram móveis.', feito: feitos.loja, para: '/casa' },
  ];
  const total = passos.length;
  const quantos = passos.filter((p) => p.feito).length;
  return { passos, feitos: quantos, total, completo: quantos === total };
}

/** O primeiro passo por fazer: é o que ganha destaque no cartão. */
export function passoAtual(progresso: Progresso): IdDoPasso | null {
  return progresso.passos.find((p) => !p.feito)?.id ?? null;
}

export function guiaValeParaConta(user: User): boolean {
  return user.createdAt >= GUIA_VALE_DESDE;
}

export interface DadosDoGuia {
  guia: Guia;
  progresso: Progresso;
}

/** Lê o estado do guia e o que a pessoa já fez. */
export async function carregarGuia(repo: Repository, guia: Guia): Promise<DadosDoGuia> {
  const [marcas, sessoes] = await Promise.all([repo.listHabitLogs(), repo.listSessions()]);
  return { guia, progresso: progressoDoGuia({ habito: marcas.length > 0, foco: sessoes.length > 0, loja: guia.lojaVista }) };
}

/** A dica do sapo de cada tela, mostrada uma vez na primeira visita. */
export const DICAS: Record<DicaDoGuia, { caminho: string; titulo: string; texto: string }> = {
  casa: { caminho: '/casa', titulo: 'Esta é a Casa do sapo', texto: 'Toque em Focar! e escolha os minutos. Quando o tempo acabar, as joias caem sozinhas.' },
  tarefas: { caminho: '/tarefas', titulo: 'Suas tarefas', texto: 'Crie tarefas e mova cada uma de coluna conforme for andando. As com prazo para hoje aparecem no Hoje.' },
  habitos: { caminho: '/habitos', titulo: 'Seus hábitos', texto: 'Cada hábito aparece no Hoje nos dias que você escolher. Até 5 por dia rendem joias.' },
  metas: { caminho: '/metas', titulo: 'Suas metas', texto: 'Divida uma meta em marcos e ligue hábitos a ela. Concluída, ela abre um baú de joias.' },
  ilha: { caminho: '/ilha', titulo: 'A Ilha do sapo', texto: 'As joias que você junta constroem a Ilha, parte por parte. O que fica pronto é seu para sempre.' },
};

/** A dica da tela aberta, se ainda não foi vista. */
export function dicaDaTela(caminho: string, guia: Guia): DicaDoGuia | null {
  if (guia.estado === 'dispensado') return null;
  const id = DICAS_DO_GUIA.find((d) => DICAS[d].caminho === caminho);
  return id && !guia.dicas.includes(id) ? id : null;
}
