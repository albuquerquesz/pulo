import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * Roda o axe no trecho da tela e falha com o nome de cada violação. O jsdom não calcula layout nem cores,
 * então `color-contrast` fica de fora (o contraste dos tokens é conferido à parte, nos testes do tema).
 */
export async function esperarSemViolacoesDeAcessibilidade(raiz: Element): Promise<void> {
  const resultado = await axe.run(raiz, { rules: { 'color-contrast': { enabled: false } } });
  const resumo = resultado.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
  expect(resumo).toEqual([]);
}
