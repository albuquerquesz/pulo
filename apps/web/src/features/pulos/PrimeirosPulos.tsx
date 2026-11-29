import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { SapoRosto } from '@/mascot';

import { cartaoNaTela, type Missao } from './logic';
import { usePrimeirosPulos } from './usePrimeirosPulos';

/** Flutua acima do app e abaixo dos modais; no celular fica logo acima do menu de baixo. */
const CANTO = 'fixed z-[25] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6';
/** Entra subindo, sem animação para quem pediu menos movimento. */
const ENTRADA =
  'transition-[opacity,translate] duration-300 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-none [:root[data-reduzir-movimento=true]_&]:transition-none';
/** A moldura de madeira dos modais, com a sombra dura: se separa dos cartões do app. */
const MOLDURA = 'rounded-[26px] border-4 border-contorno bg-madeira-clara p-2 shadow-[0_12px_0_rgba(59,42,47,0.3)]';
/** A folha de dentro, igual à dos modais. */
const FOLHA = 'rounded-2xl border-4 border-contorno bg-folha text-contorno folha-clara';
const FOCO_VISIVEL = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-contorno';

type ComFilhos = { children: ReactNode };

function Icone({ children }: ComFilhos) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5 shrink-0">
      {children}
    </svg>
  );
}

type BotaoDoTopoProps = ComFilhos & { rotulo: string; onClick: () => void };

function BotaoDoTopo({ rotulo, onClick, children }: BotaoDoTopoProps) {
  return (
    <button type="button" aria-label={rotulo} onClick={onClick} className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-contorno/10 ${FOCO_VISIVEL}`}>
      <Icone>{children}</Icone>
    </button>
  );
}

type LinhaDaMissaoProps = { missao: Missao };

function LinhaDaMissao({ missao }: LinhaDaMissaoProps) {
  const { titulo, para, feita } = missao;
  return (
    <li>
      <Link to={para} className={`flex min-h-11 items-center gap-3 rounded-xl px-2 py-1.5 text-[14px] font-extrabold hover:bg-contorno/5 ${FOCO_VISIVEL}`}>
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${feita ? 'border-sapo-borda bg-sapo text-ink-sobre-acao' : 'border-contorno/40'}`}>
          {feita ? (
            <Icone>
              <path d="m6 12 4 4 8-8" />
            </Icone>
          ) : null}
        </span>
        <span className={`min-w-0 flex-1 ${feita ? 'line-through opacity-70' : ''}`}>
          {titulo}
          <span className="sr-only">{feita ? ', feito' : ', por fazer'}</span>
        </span>
        <Icone>
          <path d="m9 6 6 6-6 6" />
        </Icone>
      </Link>
    </li>
  );
}

type PrimeirosPulosProps = { caminho: string };

/** "Primeiros pulos": o cartão flutuante que apresenta o app a quem acabou de chegar. */
export function PrimeirosPulos({ caminho }: PrimeirosPulosProps) {
  const { dados, mudar } = usePrimeirosPulos(caminho);
  if (!dados || dados.estado === 'dispensado' || !cartaoNaTela(caminho)) return null;

  const total = dados.missoes.length;
  const feitas = dados.missoes.filter((m) => m.feita).length;

  if (dados.estado === 'recolhido') {
    return (
      <section aria-label="Primeiros pulos" className={`${CANTO} ${ENTRADA} right-4`}>
        <div className="rounded-full border-4 border-contorno bg-madeira-clara p-1 shadow-[0_8px_0_rgba(59,42,47,0.3)]">
          <button
            type="button"
            onClick={() => mudar({ estado: 'aberto' })}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[3px] border-contorno bg-folha px-4 text-sm font-black text-contorno folha-clara ${FOCO_VISIVEL}`}
          >
            <span aria-hidden="true" className="contents">
              <SapoRosto className="w-7 shrink-0" />
            </span>
            Primeiros pulos · {feitas}/{total}
          </button>
        </div>
      </section>
    );
  }

  const dispensar = () => mudar({ estado: 'dispensado' });
  return (
    <section
      aria-label="Primeiros pulos"
      className={`${CANTO} ${ENTRADA} ${MOLDURA} inset-x-4 md:left-auto md:w-[360px]`}
    >
      <div className={`${FOLHA} max-h-[calc(100dvh-9rem)] overflow-y-auto p-3`}>
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="contents">
          <SapoRosto className="w-11 shrink-0" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-black">Primeiros pulos</h2>
          <p className="text-xs font-bold text-muted">
            {feitas} de {total}
          </p>
        </div>
        <BotaoDoTopo rotulo="Recolher os primeiros pulos" onClick={() => mudar({ estado: 'recolhido' })}>
          <path d="m6 9 6 6 6-6" />
        </BotaoDoTopo>
        <BotaoDoTopo rotulo="Fechar os primeiros pulos de vez" onClick={dispensar}>
          <path d="M6 6l12 12M18 6 6 18" />
        </BotaoDoTopo>
      </div>
      <div role="progressbar" aria-label="Missões feitas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitas} className="mt-2 h-2.5 overflow-hidden rounded-full border-2 border-contorno bg-line">
        <div className="h-full rounded-full bg-sapo transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(feitas / total) * 100}%` }} />
      </div>
      <ul className="mt-2 grid gap-0.5">
        {dados.missoes.map((m) => (
          <LinhaDaMissao key={m.id} missao={m} />
        ))}
      </ul>
      {feitas === total ? (
        <div className="mt-2 flex flex-col items-center gap-2 text-center">
          <p className="text-sm font-black">Você já conhece a lagoa toda!</p>
          <button type="button" onClick={dispensar} className={`min-h-11 cursor-pointer rounded-xl border-2 border-sapo-borda bg-sapo px-6 text-sm font-black text-ink-sobre-acao shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)] ${FOCO_VISIVEL}`}>
            Fechar
          </button>
        </div>
      ) : null}
      </div>
    </section>
  );
}
