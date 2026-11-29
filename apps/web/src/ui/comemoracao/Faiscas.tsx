import type { CSSProperties } from 'react';

import './comemoracao.css';

/** Estilo com variáveis CSS, para as peças que se espalham. */
export type EstiloComVariaveis = CSSProperties & Record<`--${string}`, string>;

const QUANTAS = 8;

type FaiscasProps = { atrasoMs?: number };

/** As faíscas que estouram em volta do centro do elemento `relative` que as contém. */
export function Faiscas({ atrasoMs = 0 }: FaiscasProps) {
  return (
    <span aria-hidden="true" data-testid="faiscas" className="faiscas">
      {Array.from({ length: QUANTAS }, (_, i) => {
        const estilo: EstiloComVariaveis = { '--angulo': `${(360 / QUANTAS) * i}deg`, '--atraso': `${atrasoMs}ms` };
        return <i key={i} style={estilo} />;
      })}
    </span>
  );
}
