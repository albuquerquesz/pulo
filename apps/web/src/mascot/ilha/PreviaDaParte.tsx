import { useLayoutEffect, useRef, useState } from 'react';

import type { ParteId } from '@pulo/core/domain/casa';

import { ARTE } from './CasaDaIlha';

/** Folga em volta do desenho, em unidades do SVG. */
const FOLGA = 24;

type PreviaDaParteProps = {
  parte: ParteId;
  /** As partes já prontas: algumas mudam de cara conforme as vizinhas. */
  construidas: readonly ParteId[];
  className?: string;
};

/** A parte sozinha, já construída e enquadrada, para mostrar antes da compra. */
export function PreviaDaParte({ parte, construidas, className }: PreviaDaParteProps) {
  const desenho = useRef<SVGGElement>(null);
  const [viewBox, setViewBox] = useState<string | undefined>(undefined);

  // O enquadramento sai da caixa do próprio desenho, medida depois de pintar.
  useLayoutEffect(() => {
    const g = desenho.current;
    if (!g || typeof g.getBBox !== 'function') return;
    const { x, y, width, height } = g.getBBox();
    if (width === 0 || height === 0) return;
    setViewBox(`${x - FOLGA} ${y - FOLGA} ${width + FOLGA * 2} ${height + FOLGA * 2}`);
  }, [parte]);

  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true" className={className} style={viewBox ? undefined : { visibility: 'hidden' }}>
      <g ref={desenho} className="parte-da-casa feita">
        {ARTE[parte](new Set([...construidas, parte]))}
      </g>
    </svg>
  );
}
