import { movimentoReduzido } from '@/ui/compra';
import type { EstiloComVariaveis } from '@/ui/comemoracao';
import '@/ui/comemoracao/comemoracao.css';

import { textoDoDiaCompleto, type DiaCompleto } from './diaCompleto';

const FOLHAS = 18;

/** A barra do dia cheia e as folhas caindo, por cima do cartão do topo, sem pegar toques. */
export function FestaNoTopo() {
  const parado = movimentoReduzido();
  return (
    <div aria-hidden="true" data-testid="festa-no-topo" className="dia-festa">
      <div className={`dia-barra ${parado ? '' : 'enchendo'}`} />
      {parado
        ? null
        : Array.from({ length: FOLHAS }, (_, i) => {
            const estilo: EstiloComVariaveis = {
              left: `${(i * 100) / FOLHAS + 2}%`,
              '--atraso': `${(i % 5) * 100}ms`,
              '--desvio': `${((i % 3) - 1) * 36}px`,
            };
            return <span key={i} className="dia-folha" style={estilo} />;
          })}
    </div>
  );
}

type FaixaDoDiaProps = { festa: DiaCompleto | null; onFechar: () => void };

/** A faixa que sobe do rodapé. A região fica sempre na tela para o leitor anunciar o texto. */
export function FaixaDoDia({ festa, onFechar }: FaixaDoDiaProps) {
  return (
    <div
      aria-live="polite"
      data-testid="faixa-do-dia"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 md:bottom-8"
    >
      {festa ? (
        <button
          type="button"
          onClick={onFechar}
          className="dia-faixa pointer-events-auto min-h-11 cursor-pointer rounded-full bg-sapo px-6 py-3 text-center font-extrabold text-ink-sobre-acao shadow-[inset_0_-4px_0_var(--pulo-sapo-borda)]"
        >
          {textoDoDiaCompleto(festa)}
        </button>
      ) : null}
    </div>
  );
}
