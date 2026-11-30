import { cruzam, maiorAreaLivre } from './retangulos';

/**
 * Câmera das cenas em SVG (Casa e Ilha): um centro e uma largura em unidades do desenho; a altura vem da proporção do
 * contêiner. Tudo puro: o hook `useCamera` só liga estes cálculos aos eventos.
 */
export interface Camera {
  cx: number;
  cy: number;
  /** Largura da área visível, em unidades do desenho. Menor = mais perto. */
  w: number;
}

export interface LimitesDaCamera {
  /** Centro e largura na abertura; `wEstreito` vale para contêineres quase quadrados ou em pé. */
  cx: number;
  cy: number;
  w: number;
  wEstreito: number;
  /** Altura que a abertura mostra no mínimo: em contêiner baixo, a câmera se afasta para o desenho caber. */
  hMinima?: number;
  min: number;
  max: number;
  /** Até onde o centro pode ir. */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface Tamanho {
  largura: number;
  altura: number;
}

/** Caixa do contêiner na tela (o `DOMRect` serve). */
export interface CaixaNaTela {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Ponto {
  x: number;
  y: number;
}

const PROPORCAO_ESTREITA = 1.1;
/** Cada passo da rodinha aproxima ou afasta 10%. */
export const PASSO_DA_RODINHA = 1.1;

const limitar = (valor: number, menor: number, maior: number) => Math.min(maior, Math.max(menor, valor));

export function cameraInicial(limites: LimitesDaCamera, { largura, altura }: Tamanho): Camera {
  const w = largura / altura < PROPORCAO_ESTREITA ? limites.wEstreito : limites.w;
  const paraCaber = ((limites.hMinima ?? 0) * largura) / altura;
  return { cx: limites.cx, cy: limites.cy, w: limitar(Math.max(w, paraCaber), limites.min, limites.max) };
}

export function viewBoxDe({ cx, cy, w }: Camera, { largura, altura }: Tamanho): string {
  const h = (w * altura) / largura;
  return `${cx - w / 2} ${cy - h / 2} ${w} ${h}`;
}

/** O ponto do desenho que está sob um ponto da tela. */
export function pontoNaCena({ cx, cy, w }: Camera, caixa: CaixaNaTela, tela: Ponto): Ponto {
  const h = (w * caixa.height) / caixa.width;
  return {
    x: cx - w / 2 + ((tela.x - caixa.left) / caixa.width) * w,
    y: cy - h / 2 + ((tela.y - caixa.top) / caixa.height) * h,
  };
}

/** Multiplica a largura por `fator` (menor que 1 aproxima) sem tirar do lugar o ponto sob o ponteiro. */
export function zoomNoPonto(camera: Camera, limites: LimitesDaCamera, caixa: CaixaNaTela, tela: Ponto, fator: number): Camera {
  const w = limitar(camera.w * fator, limites.min, limites.max);
  const k = w / camera.w;
  const p = pontoNaCena(camera, caixa, tela);
  // O zoom longe do centro também não pode levar a câmera para além das bordas.
  return {
    cx: limitar(p.x + (camera.cx - p.x) * k, Math.min(limites.x0, camera.cx), Math.max(limites.x1, camera.cx)),
    cy: limitar(p.y + (camera.cy - p.y) * k, Math.min(limites.y0, camera.cy), Math.max(limites.y1, camera.cy)),
    w,
  };
}

/**
 * Arrasta a partir de onde o gesto começou: `dx` e `dy` em pixels da tela. Se a câmera começou fora dos limites (o foco
 * do teclado tem limites mais largos), ela não salta de volta: só não vai mais para fora.
 */
export function arrastar(inicio: Camera, limites: LimitesDaCamera, larguraNaTela: number, dx: number, dy: number): Camera {
  const escala = inicio.w / larguraNaTela;
  return {
    w: inicio.w,
    cx: limitar(inicio.cx - dx * escala, Math.min(limites.x0, inicio.cx), Math.max(limites.x1, inicio.cx)),
    cy: limitar(inicio.cy - dy * escala, Math.min(limites.y0, inicio.cy), Math.max(limites.y1, inicio.cy)),
  };
}

/** Folga entre o que foi enquadrado e a borda, em pixels da tela. */
const FOLGA_DO_ENQUADRE = 16;

/** Quanto andar, num eixo, para o trecho caber; maior que o espaço, ele fica no meio. */
function desvio(inicio: number, tamanho: number, inicioDaCaixa: number, tamanhoDaCaixa: number): number {
  if (tamanho > tamanhoDaCaixa - 2 * FOLGA_DO_ENQUADRE) return inicio + tamanho / 2 - (inicioDaCaixa + tamanhoDaCaixa / 2);
  const antes = inicio - (inicioDaCaixa + FOLGA_DO_ENQUADRE);
  if (antes < 0) return antes;
  return Math.max(0, inicio + tamanho - (inicioDaCaixa + tamanhoDaCaixa - FOLGA_DO_ENQUADRE));
}

/**
 * Move a câmera para `alvo` (em pixels da tela) aparecer fora do que está por cima da cena (`cobertos`), sem passar
 * dos limites. Já à vista, devolve a mesma.
 */
export function enquadrar(
  camera: Camera,
  limites: LimitesDaCamera,
  caixa: CaixaNaTela,
  alvo: CaixaNaTela,
  cobertos: readonly CaixaNaTela[] = [],
): Camera {
  const dentro =
    alvo.left >= caixa.left &&
    alvo.top >= caixa.top &&
    alvo.left + alvo.width <= caixa.left + caixa.width &&
    alvo.top + alvo.height <= caixa.top + caixa.height;
  if (dentro && !cobertos.some((c) => cruzam(c, alvo))) return camera;
  const livre = maiorAreaLivre(caixa, cobertos, {
    largura: alvo.width + 2 * FOLGA_DO_ENQUADRE,
    altura: alvo.height + 2 * FOLGA_DO_ENQUADRE,
  });
  const dx = desvio(alvo.left, alvo.width, livre.left, livre.width);
  const dy = desvio(alvo.top, alvo.height, livre.top, livre.height);
  if (!dx && !dy) return camera;
  // `arrastar` anda no sentido contrário: arrastar para a direita leva a câmera para a esquerda.
  return arrastar(camera, limites, caixa.width, -dx, -dy);
}
