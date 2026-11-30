import { useEffect, useRef, useState, type RefObject } from 'react';

import { textoDeJoias, voarAteOSaldo } from '@/ui/comemoracao';
import { centroNaTela, semMovimento, type PontoNaTela } from '@/ui/compra';

import { comemorar } from './comemorar';

const DURACAO_DO_AVISO_MS = 4000;
const SEM_DESVIO = { x: 0, y: 0 };

/** Prende o passeio do sapo neste ponto, por cima do CSS; vazio solta. */
function posicionar(sapo: SVGElement, transform: string): void {
  sapo.style.transform = transform;
}

export const textoDoFimDoFoco = (joias: number): string => (joias > 0 ? `Foco concluído! ${textoDeJoias(joias)}` : 'Foco concluído!');

/** A menor altura do topo do sapo (21rem) em que o aviso cabe acima dele sem chegar ao seletor de cômodo. */
const ESPACO_ACIMA_PX = 336;

/** O topo do sapo (`x` no meio dele) e a base, em px dentro do quadro. */
export interface LugarDoSapo extends PontoNaTela {
  base: number;
}

/**
 * O aviso acompanha o sapo sem cobrir o rosto: vai acima dele quando cabe, senão logo abaixo, sem sair da cena.
 */
export const posicaoDoAviso = ({ x, y, base }: LugarDoSapo) => {
  const acima = y >= ESPACO_ACIMA_PX;
  return {
    acima,
    estilo: {
      left: `clamp(7.5rem, ${x}px, calc(100% - 7.5rem))`,
      top: acima ? `${y}px` : `min(${base + 8}px, calc(100% - 6rem))`,
    },
  };
};

/** O aviso do fim, em px dentro do desenho do quarto; sem medida, fica no lugar padrão. */
export interface FimDoFoco {
  texto: string;
  ponto: LugarDoSapo | null;
}

export interface PalcoDoFim {
  /** O quadro onde o aviso é posicionado. */
  quadro: RefObject<HTMLElement | null>;
  efeitos: RefObject<SVGGElement | null>;
  sapo: RefObject<SVGGElement | null>;
}

/**
 * O momento do fim do foco: o sapo comemora onde parou, as joias pagas voam até o saldo e o aviso aparece perto dele.
 * `segurarSapo` é chamado antes de a tela sair do foco, que é quando o passeio dele para.
 */
export function useFimDoFoco({ quadro, efeitos, sapo }: PalcoDoFim) {
  const [fim, setFim] = useState<FimDoFoco | null>(null);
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
    const ponto =
      corpo?.width && base ? { x: corpo.left + corpo.width / 2 - base.left, y: corpo.top - base.top, base: corpo.bottom - base.top } : null;
    setFim({ texto: textoDoFimDoFoco(joias), ponto });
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
