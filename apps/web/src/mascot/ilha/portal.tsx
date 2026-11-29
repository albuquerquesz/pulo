import type { KeyboardEvent } from 'react';

import { cor, mistura } from '../cores';
import { caixa, projetar, type Ponto3d } from './geometria';
import { CONTORNO, GRAMA, MADEIRA, PEDRA } from './paleta';
import { Faces } from './pecas';

/*
 * O acesso para a próxima ilha: um cais que sai da beira da grama, um arco de madeira e, ao longe, a próxima ilha.
 * Trancado (corrente e cadeado, a casinha de lá apagada) até a casa ficar inteira.
 */

// A ponte vai da beira da ilha (u 8) até a beira da próxima (u 10.9): apoiada nas duas pontas.
const BEIRA_DA_ILHA = 8;
const BEIRA_DA_PROXIMA = 10.9;
const CAIS = { u: [7.3, BEIRA_DA_PROXIMA], v: [-2.6, -0.8], z: [-0.26, 0] } as const;
const ARCO_U = [8.25, 8.55] as const;
// Os pilares ficam em cima do tabuleiro, rente às bordas, e a viga cobre os dois.
const PILAR_ESQ = { u: ARCO_U, v: [-2.6, -2.3], z: [0, 3.2] } as const;
const PILAR_DIR = { u: ARCO_U, v: [-1.1, -0.8], z: [0, 3.2] } as const;
const VIGA = { u: [8.2, 8.6], v: [-2.75, -0.65], z: [3.2, 3.6] } as const;
const PROXIMA = { u: [BEIRA_DA_PROXIMA, 12.6], v: [-2.9, -0.5], z: [-0.9, 0] } as const;
/** Uma de cada lado do tabuleiro. */
const LADOS = [-2.55, -0.85] as const;
type Trecho = readonly [de: Ponto3d, ate: Ponto3d];
// Mãos-francesas: do meio do vão até a parede de cada ilha.
const MAOS_DA_ILHA: readonly Trecho[] = LADOS.map((v) => [[9.05, v, -0.26], [BEIRA_DA_ILHA, v, -1.05]]);
// A parede de cá da próxima ilha fica de costas para nós: estas são desenhadas antes dela, que cobre as pontas.
const MAOS_DA_PROXIMA: readonly Trecho[] = LADOS.map((v) => [[9.85, v, -0.26], [BEIRA_DA_PROXIMA, v, -0.75]]);

const linha = (de: Ponto3d, ate: Ponto3d) => {
  const a = projetar(de);
  const b = projetar(ate);
  return `M${a.x} ${a.y}L${b.x} ${b.y}`;
};

function Cadeado() {
  const { x, y } = projetar([8.4, -1.7, 1.45]);
  return (
    <g data-testid="cadeado" transform={`translate(${x},${y}) scale(1.35)`}>
      <path d="M-7-4v-6a7 7 0 0 1 14 0v6" fill="none" stroke={CONTORNO} strokeWidth="4" strokeLinecap="round" />
      <rect x="-11" y="-5" width="22" height="18" rx="4" fill={cor('sol')} stroke={CONTORNO} strokeWidth="3.5" />
      <circle cx="0" cy="3" r="2.6" fill={CONTORNO} />
    </g>
  );
}

function Corrente() {
  // Duas voltas de corrente entre os pilares, presas no cadeado.
  const elos = [
    linha([8.4, -2.3, 2.4], [8.4, -1.7, 1.6]),
    linha([8.4, -1.7, 1.6], [8.4, -1.1, 2.4]),
    linha([8.4, -2.3, 0.8], [8.4, -1.7, 1.35]),
    linha([8.4, -1.7, 1.35], [8.4, -1.1, 0.8]),
  ];
  return elos.map((d) => <path key={d} d={d} fill="none" stroke={cor('etiqueta-cinza')} strokeWidth="5" strokeDasharray="7 3" strokeLinecap="round" />);
}

function MaosFrancesas({ trechos }: { trechos: readonly Trecho[] }) {
  return trechos.map(([de, ate]) => {
    const d = linha(de, ate);
    return (
      <g key={d} data-testid="mao-francesa">
        <path d={d} stroke={CONTORNO} strokeWidth="11" strokeLinecap="round" />
        <path d={d} stroke={MADEIRA.direita} strokeWidth="6" strokeLinecap="round" />
      </g>
    );
  });
}

type PortalProps = { aberto: boolean; onToque?: () => void };

/** O cais para a próxima ilha. Tocar avisa o que falta (ou que abre em breve). */
export function PortalDaProximaIlha({ aberto, onToque }: PortalProps) {
  const rotulo = aberto ? 'Caminho para a próxima ilha, aberto' : 'Caminho para a próxima ilha, trancado';
  return (
    <g
      data-testid="portal"
      className={`portal-da-ilha ${aberto ? 'aberto' : 'trancado'}`}
      // Na miniatura (sem toque) é só desenho.
      {...(onToque
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': rotulo,
            onClick: onToque,
            onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
              if (e.key === 'Enter' || e.key === ' ') onToque();
            },
          }
        : {})}
    >
      <MaosFrancesas trechos={MAOS_DA_PROXIMA} />
      <g className="proxima-ilha">
        <Faces faces={caixa(PROXIMA, { esquerda: MADEIRA.direita, direita: MADEIRA.esquerda, topo: GRAMA })} />
        <g className="predio-da-proxima">
          <Faces faces={caixa({ u: [11.5, 12.0], v: [-2.0, -1.5], z: [0, 0.9] }, { esquerda: mistura('timer-verde-borda', 80, 'contorno'), direita: cor('timer-verde-borda'), topo: cor('timer-verde') })} traco={3} />
        </g>
      </g>
      <MaosFrancesas trechos={MAOS_DA_ILHA} />
      <Faces faces={caixa(CAIS, MADEIRA)} />
      {[7.9, 8.9, 9.5, 10.1, 10.6].map((u) => (
        <path key={u} d={linha([u, -2.6, 0], [u, -0.8, 0])} stroke={mistura('madeira-escura', 70, 'contorno')} strokeWidth="2.5" />
      ))}
      <Faces faces={caixa(PILAR_ESQ, PEDRA)} traco={3.5} />
      <Faces faces={caixa(PILAR_DIR, PEDRA)} traco={3.5} />
      <Faces faces={caixa(VIGA, MADEIRA)} traco={3.5} />
      {aberto ? null : (
        <>
          <Corrente />
          <Cadeado />
        </>
      )}
    </g>
  );
}
