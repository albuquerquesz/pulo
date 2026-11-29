import { useLayoutEffect, useRef } from 'react';

import { animar, semMovimento } from '@/ui/compra';

/** O pulo na lagoa: agacha, salta até a outra folha e amassa no pouso. */
export const quadrosDoPulo = (dx: number, dy: number): Keyframe[] => [
  { transform: `translate(${dx}px, ${dy}px) scale(1, 1)` },
  { transform: `translate(${dx}px, ${dy}px) scale(1.18, .8)`, offset: 0.18 },
  { transform: `translate(${dx / 2}px, ${dy / 2 - 44}px) scale(.9, 1.14)`, offset: 0.48 },
  { transform: 'translate(0, 0) scale(1.2, .78)', offset: 0.76 },
  { transform: 'translate(0, -5px) scale(.96, 1.04)', offset: 0.88 },
  { transform: 'translate(0, 0) scale(1, 1)' },
];

/** Onde o sapo estava no último desenho. */
interface Posicao {
  x: number;
  y: number;
  pulo: number | undefined;
}

/**
 * Liga o pulo do sapo a cada marca: quando `pulo` muda, o sapo sai de onde estava e pousa na folha nova.
 * `sapo` vai no invólucro do sapo, dentro do item da folha.
 */
export function useSapoQuePula(pulo: number | undefined) {
  const sapo = useRef<HTMLSpanElement>(null);
  const antes = useRef<Posicao | null>(null);
  useLayoutEffect(() => {
    const el = sapo.current;
    const folha = el?.parentElement;
    if (!el || !folha) return;
    const anterior = antes.current;
    antes.current = { x: folha.offsetLeft, y: folha.offsetTop, pulo };
    if (!anterior || pulo === undefined || anterior.pulo === pulo || semMovimento()) return;
    el.style.transformOrigin = '50% 100%';
    void animar(el, quadrosDoPulo(anterior.x - folha.offsetLeft, anterior.y - folha.offsetTop), { duration: 620, easing: 'ease-in-out' });
  });
  return sapo;
}
