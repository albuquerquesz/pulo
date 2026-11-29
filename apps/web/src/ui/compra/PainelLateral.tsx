import { useRef, type ReactNode } from 'react';

import { BotaoFechar } from '../BotaoFechar';
import { Joia } from '../Joia';
import { useDialogo } from '../useDialogo';

const BOTAO_DA_LOJA =
  'cursor-pointer rounded-[14px] border-4 border-contorno px-3.5 py-2.5 text-sm font-black tracking-wide text-contorno uppercase disabled:cursor-not-allowed disabled:opacity-50 md:py-3';
export const BOTAO_NEUTRO = `${BOTAO_DA_LOJA} bg-bege shadow-[inset_0_-5px_0_var(--pulo-bege-borda)]`;
export const BOTAO_DE_COMPRA = `${BOTAO_DA_LOJA} bg-lima-clara shadow-[inset_0_-5px_0_var(--pulo-lima)]`;

/** O texto do botão de compra com o preço em joias. */
export function RotuloComPreco({ acao, preco }: { acao: string; preco: number }) {
  return (
    <>
      {acao}{' '}
      <span className="ml-1.5 inline-flex items-center gap-1">
        <Joia />
        {preco}
      </span>
    </>
  );
}

/** Uma frase presa acima dos botões, como o quanto falta. */
export function AvisoDoPainel({ children }: { children: ReactNode }) {
  return <p className="shrink-0 px-3 text-center text-sm font-black md:px-4">{children}</p>;
}

export type PainelLateralProps = {
  /** Nome do diálogo para leitores de tela. */
  rotulo: string;
  titulo: string;
  subtitulo: string;
  /** Uma compra a caminho: o painel não fecha, para a animação não perder a cena. */
  ocupado: boolean;
  onFechar: () => void;
  /** Vem antes do título, como as abas dos lugares. */
  topo?: ReactNode;
  children: ReactNode;
  avisos?: ReactNode;
  /** Os botões do pé. */
  rodape?: ReactNode;
};

/** O painel de compra das cenas: à direita no computador e embaixo no celular, sem cobrir o desenho. */
export function PainelLateral({ rotulo, titulo, subtitulo, ocupado, onFechar, topo, children, avisos, rodape }: PainelLateralProps) {
  const painel = useRef<HTMLElement>(null);
  const fechar = () => {
    if (!ocupado) onFechar();
  };
  // O painel não cobre a cena: o Tab segue livre.
  useDialogo({ aberto: true, onFechar: fechar, caixa: painel, prender: false });
  return (
    <section
      ref={painel}
      role="dialog"
      tabIndex={-1}
      aria-label={rotulo}
      className="relative z-5 flex max-h-[58%] shrink-0 flex-col border-t-4 border-contorno bg-folha text-contorno md:max-h-none md:w-[380px] md:border-t-0 md:border-l-4"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pt-3 pb-2 md:gap-4 md:px-4">
        {topo}
        <div className="flex items-start justify-between gap-2">
          <p className="flex flex-col">
            <b className="text-xl font-black">{titulo}</b>
            <span className="text-xs font-bold text-contorno/70">{subtitulo}</span>
          </p>
          <span className="relative size-11 shrink-0">
            <BotaoFechar onFechar={fechar} className="top-0 right-0" />
          </span>
        </div>
        {children}
      </div>
      {avisos}
      {rodape ? <div className="flex shrink-0 gap-2.5 px-3 pt-1 pb-3 md:px-4 md:pb-4">{rodape}</div> : null}
    </section>
  );
}
