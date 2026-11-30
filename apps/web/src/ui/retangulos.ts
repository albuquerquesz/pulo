/** Contas com caixas na tela: o que está por cima de uma cena e onde sobra espaço. */
import type { CaixaNaTela, Tamanho } from './camera';

/** Marca, nas cenas, o que fica por cima do desenho (barras, seletor, botões e placas). */
export const SOBRE_A_CENA = { 'data-sobre-a-cena': true } as const;

export const cruzam = (a: CaixaNaTela, b: CaixaNaTela): boolean =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

/** As caixas do que está marcado por cima da cena; o que está escondido não conta. */
export const cobertosEm = (raiz: ParentNode): CaixaNaTela[] =>
  [...raiz.querySelectorAll('[data-sobre-a-cena]')].map((el) => el.getBoundingClientRect()).filter((c) => c.width > 0 && c.height > 0);

/** As bordas possíveis num eixo: as do espaço e as dos obstáculos que caem dentro dele. */
const bordas = (inicio: number, fim: number, outras: number[]): number[] =>
  [...new Set([inicio, fim, ...outras.filter((v) => v > inicio && v < fim)])].sort((a, b) => a - b);

/**
 * O maior retângulo de `caixa` sem nada por cima. Com `minimo`, vale primeiro o maior em que ele cabe.
 * Sem nenhum espaço livre, devolve a própria caixa.
 */
export function maiorAreaLivre(caixa: CaixaNaTela, cobertos: readonly CaixaNaTela[], minimo: Tamanho = { largura: 0, altura: 0 }): CaixaNaTela {
  const xs = bordas(caixa.left, caixa.left + caixa.width, cobertos.flatMap((c) => [c.left, c.left + c.width]));
  const ys = bordas(caixa.top, caixa.top + caixa.height, cobertos.flatMap((c) => [c.top, c.top + c.height]));
  let melhor = caixa;
  let nota = -1;
  let cabe = false;
  for (const left of xs) {
    for (const direita of xs) {
      for (const top of ys) {
        for (const base of ys) {
          const livre = { left, top, width: direita - left, height: base - top };
          if (livre.width <= 0 || livre.height <= 0 || cobertos.some((c) => cruzam(c, livre))) continue;
          const serve = livre.width >= minimo.largura && livre.height >= minimo.altura;
          const area = livre.width * livre.height;
          if ((cabe && !serve) || (cabe === serve && area <= nota)) continue;
          melhor = livre;
          nota = area;
          cabe = serve;
        }
      }
    }
  }
  return melhor;
}
