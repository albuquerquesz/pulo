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
/** Superfície escura nos dois temas, para não se confundir com os cartões do app. */
const SUPERFICIE = 'border-[3px] border-sapo bg-contorno text-creme shadow-[0_18px_48px_rgba(0,0,0,0.45)]';
const FOCO_VISIVEL = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sapo';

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
    <button type="button" aria-label={rotulo} onClick={onClick} className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-creme/15 ${FOCO_VISIVEL}`}>
      <Icone>{children}</Icone>
    </button>
  );
}

type LinhaDaMissaoProps = { missao: Missao };

function LinhaDaMissao({ missao }: LinhaDaMissaoProps) {
  const { titulo, para, feita } = missao;
  return (
    <li>
      <Link to={para} className={`flex min-h-11 items-center gap-3 rounded-xl px-2 py-1.5 text-[14px] font-extrabold hover:bg-creme/10 ${FOCO_VISIVEL}`}>
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${feita ? 'border-sapo bg-sapo text-contorno' : 'border-creme/60'}`}>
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
        <button type="button" onClick={() => mudar({ estado: 'aberto' })} className={`flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm font-black ${SUPERFICIE} ${FOCO_VISIVEL}`}>
          Primeiros pulos · {feitas}/{total}
        </button>
      </section>
    );
  }

  const dispensar = () => mudar({ estado: 'dispensado' });
  return (
    <section
      aria-label="Primeiros pulos"
      className={`${CANTO} ${ENTRADA} ${SUPERFICIE} inset-x-4 max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-3xl p-3 md:left-auto md:w-[340px]`}
    >
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="contents">
          <SapoRosto className="w-11 shrink-0" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-black">Primeiros pulos</h2>
          <p className="text-xs font-bold opacity-75">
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
      <div role="progressbar" aria-label="Missões feitas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitas} className="mt-2 h-2 overflow-hidden rounded-full bg-creme/20">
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
          <button type="button" onClick={dispensar} className={`min-h-11 cursor-pointer rounded-xl bg-sapo px-6 text-sm font-black text-contorno shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)] ${FOCO_VISIVEL}`}>
            Fechar
          </button>
        </div>
      ) : null}
    </section>
  );
}
