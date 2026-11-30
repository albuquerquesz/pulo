import type { CaixaNaTela, Tamanho } from '@/ui/camera';

/** O que o aviso flutuante precisa saber da tela na hora em que aparece. */
export interface TelaDoAviso {
  janela: Tamanho;
  /** De `md` para cima: barra à esquerda e painel à direita; abaixo, menu e painel embaixo. */
  largo: boolean;
  barraLateral?: CaixaNaTela;
  menu?: CaixaNaTela;
  painel?: CaixaNaTela;
  /** Botões soltos nas cenas, que o aviso não cobre. */
  botoes: readonly CaixaNaTela[];
}

export interface LugarDoAviso {
  left: number;
  width: number;
  bottom: number;
}

const LARGURA_MAXIMA_PX = 576;
const MARGEM_PX = 16;
const FOLGA_NO_ESTREITO_PX = 12;
const FOLGA_NO_LARGO_PX = 24;

/** Os lados do espaço livre: no computador, entre a barra lateral e o painel. */
export function faixaDoAviso({ janela, largo, barraLateral, painel }: TelaDoAviso): Pick<LugarDoAviso, 'left' | 'width'> {
  const inicio = largo && barraLateral ? barraLateral.left + barraLateral.width : 0;
  const fim = largo && painel ? painel.left : janela.largura;
  const width = Math.min(LARGURA_MAXIMA_PX, fim - inicio - 2 * MARGEM_PX);
  return { left: inicio + (fim - inicio - width) / 2, width };
}

/** A regra única: sempre embaixo do espaço livre, acima do menu, do painel de baixo e dos botões no caminho. */
export function lugarDoAviso(tela: TelaDoAviso, altura: number): LugarDoAviso {
  const { janela, largo, menu, painel, botoes } = tela;
  const faixa = faixaDoAviso(tela);
  const folga = largo ? FOLGA_NO_LARGO_PX : FOLGA_NO_ESTREITO_PX;
  const chao = largo ? janela.altura : Math.min(janela.altura, menu?.top ?? janela.altura, painel?.top ?? janela.altura);
  let base = chao - folga;
  // De baixo para cima: desviar de um botão pode levar o aviso até o seguinte.
  for (const botao of [...botoes].sort((a, b) => b.top - a.top)) {
    const noCaminho = botao.left < faixa.left + faixa.width && faixa.left < botao.left + botao.width;
    if (noCaminho && botao.top < base && botao.top + botao.height > base - altura) base = botao.top - FOLGA_NO_ESTREITO_PX;
  }
  return { ...faixa, bottom: janela.altura - base };
}
