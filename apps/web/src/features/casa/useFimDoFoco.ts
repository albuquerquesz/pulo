import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import type { CaixaNaTela, Tamanho } from '@/ui/camera';
import { textoDeJoias, voarAteOSaldo } from '@/ui/comemoracao';
import { centroNaTela, semMovimento } from '@/ui/compra';
import { cobertosEm, cruzam, maiorAreaLivre } from '@/ui/retangulos';

import { comemorar } from './comemorar';

const DURACAO_DO_AVISO_MS = 4000;
const SEM_DESVIO = { x: 0, y: 0 };

/** Prende o passeio do sapo neste ponto, por cima do CSS; vazio solta. */
function posicionar(sapo: SVGElement, transform: string): void {
  sapo.style.transform = transform;
}

export const textoDoFimDoFoco = (joias: number): string => (joias > 0 ? `Foco concluído! ${textoDeJoias(joias)}` : 'Foco concluído!');

/** A folga acima do sapo, que pula na comemoração. */
const FOLGA_DO_PULO_PX = 48;
const FOLGA_PX = 8;

const limitar = (valor: number, menor: number, maior: number) => Math.max(menor, Math.min(maior, valor));

/**
 * Onde o aviso fica, em px dentro do quadro: acima do sapo, abaixo, à esquerda ou à direita, o primeiro que cabe sem
 * cobrir o sapo nem o que está por cima da cena. Sem nenhum, no meio da maior área livre.
 */
export function posicaoDoAviso(quadro: Tamanho, sapo: CaixaNaTela, aviso: Tamanho, cobertos: readonly CaixaNaTela[]): Pick<CaixaNaTela, 'left' | 'top'> {
  const maximoX = quadro.largura - aviso.largura - FOLGA_PX;
  const maximoY = quadro.altura - aviso.altura - FOLGA_PX;
  const noMeio = limitar(sapo.left + sapo.width / 2 - aviso.largura / 2, FOLGA_PX, maximoX);
  const aoLado = limitar(sapo.top, FOLGA_PX, maximoY);
  const candidatos = [
    { left: noMeio, top: sapo.top - FOLGA_DO_PULO_PX - aviso.altura },
    { left: noMeio, top: sapo.top + sapo.height + FOLGA_PX },
    { left: sapo.left - FOLGA_PX - aviso.largura, top: aoLado },
    { left: sapo.left + sapo.width + FOLGA_PX, top: aoLado },
  ];
  const ocupados = [sapo, ...cobertos];
  const bom = candidatos.find(({ left, top }) => {
    const caixa = { left, top, width: aviso.largura, height: aviso.altura };
    const dentro = left >= FOLGA_PX && left <= maximoX && top >= FOLGA_PX && top <= maximoY;
    return dentro && !ocupados.some((o) => cruzam(o, caixa));
  });
  if (bom) return bom;
  // Primeiro uma área livre do sapo e dos controles; se nenhuma comporta o aviso, ao menos fora dos controles.
  const inteiro = { left: 0, top: 0, width: quadro.largura, height: quadro.altura };
  const semSapo = maiorAreaLivre(inteiro, ocupados, aviso);
  const comporta = semSapo.width >= aviso.largura && semSapo.height >= aviso.altura;
  // Cabendo, fica no meio dela sem a folga da borda, que poderia empurrá-lo de volta para cima do sapo.
  if (comporta) {
    return {
      left: semSapo.left + (semSapo.width - aviso.largura) / 2,
      top: semSapo.top + (semSapo.height - aviso.altura) / 2,
    };
  }
  const livre = maiorAreaLivre(inteiro, cobertos, aviso);
  return {
    left: limitar(livre.left + (livre.width - aviso.largura) / 2, FOLGA_PX, maximoX),
    top: limitar(livre.top + (livre.height - aviso.altura) / 2, FOLGA_PX, maximoY),
  };
}

/** O aviso do fim, com o sapo em px dentro do quadro; sem medida, fica no lugar padrão. */
export interface FimDoFoco {
  texto: string;
  sapo: CaixaNaTela | null;
}

/** Mede o quadro e o que está por cima dele, e leva o aviso para o lugar. */
function acomodar(quadro: HTMLElement, aviso: HTMLElement, sapo: CaixaNaTela): void {
  const base = quadro.getBoundingClientRect();
  const cobertos = cobertosEm(quadro).map(({ left, top, width, height }) => ({ left: left - base.left, top: top - base.top, width, height }));
  // No canto antes de medir: perto da borda o texto quebraria em mais linhas.
  aviso.style.left = '0px';
  aviso.style.top = '0px';
  const tamanho = { largura: aviso.offsetWidth, altura: aviso.offsetHeight };
  const { left, top } = posicaoDoAviso({ largura: base.width, altura: base.height }, sapo, tamanho, cobertos);
  aviso.style.left = `${left}px`;
  aviso.style.top = `${top}px`;
}

export interface PalcoDoFim {
  /** O quadro onde o aviso é posicionado. */
  quadro: RefObject<HTMLElement | null>;
  efeitos: RefObject<SVGGElement | null>;
  sapo: RefObject<SVGGElement | null>;
  /** O balão do fim, para ir ao lugar livre. */
  aviso: RefObject<HTMLElement | null>;
}

/**
 * O momento do fim do foco: o sapo comemora onde parou, as joias pagas voam até o saldo e o aviso aparece perto dele.
 * `segurarSapo` é chamado antes de a tela sair do foco, que é quando o passeio dele para.
 */
export function useFimDoFoco({ quadro, efeitos, sapo, aviso }: PalcoDoFim) {
  const [fim, setFim] = useState<FimDoFoco | null>(null);
  useLayoutEffect(() => {
    if (fim?.sapo && quadro.current && aviso.current) acomodar(quadro.current, aviso.current, fim.sapo);
  }, [fim, quadro, aviso]);
  const desvio = useRef(SEM_DESVIO);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const soltarSapo = () => {
    if (sapo.current) posicionar(sapo.current, '');
    desvio.current = SEM_DESVIO;
  };

  const segurarSapo = () => {
    const el = sapo.current;
    if (!el || semMovimento() || typeof DOMMatrixReadOnly === 'undefined') return;
    const atual = getComputedStyle(el).transform;
    if (!atual || atual === 'none') return;
    const { e, f } = new DOMMatrixReadOnly(atual);
    desvio.current = { x: e, y: f };
    posicionar(el, atual);
  };

  const comemorarFim = (joias: number) => {
    clearTimeout(timer.current);
    const corpo = sapo.current?.getBoundingClientRect();
    const base = quadro.current?.getBoundingClientRect();
    const naCena =
      corpo?.width && base ? { left: corpo.left - base.left, top: corpo.top - base.top, width: corpo.width, height: corpo.height } : null;
    setFim({ texto: textoDoFimDoFoco(joias), sapo: naCena });
    if (sapo.current && !semMovimento()) {
      const origem = centroNaTela(sapo.current);
      if (efeitos.current) void comemorar(sapo.current, efeitos.current, { x: 400, y: 0, width: 0, height: 0 }, desvio.current);
      void voarAteOSaldo(origem, joias);
    }
    timer.current = setTimeout(() => {
      setFim(null);
      soltarSapo();
    }, DURACAO_DO_AVISO_MS);
  };

  const encerrar = () => {
    clearTimeout(timer.current);
    setFim(null);
    soltarSapo();
  };

  return { fim, segurarSapo, comemorarFim, encerrar };
}
