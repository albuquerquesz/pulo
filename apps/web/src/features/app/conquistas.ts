import type { Achievement } from '@pulo/core/domain/types';

/** O aviso do que acabou de ser conquistado, com o nome de cada uma. */
export function textoDasConquistas(novas: readonly Achievement[]): string {
  const nomes = novas.map(({ emoji, nome, id }) => [emoji, nome ?? id].filter(Boolean).join(' '));
  return `${novas.length === 1 ? 'Conquista nova' : 'Conquistas novas'}: ${nomes.join(', ')}!`;
}
