import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { CasaDaIlha } from '@/mascot/ilha/CasaDaIlha';
import { Barra, Foguinho, Joia, FUNDO_DA_COR } from '@/ui';

import { Floco } from './Floco';
import { ProgressoDaMeta } from '../metas/ProgressoDaMeta';
import { type DadosDoTrilho, type MetaDoTrilho } from './logic';

const CARTAO = 'rounded-md border border-b-4 border-line bg-surface';
const ICONE = 'contorno-branco block size-[30px] shrink-0 @max-[330px]:size-6';
/** Em tela de 320 os números encolhem para caber numa linha só. */
const LETRA = 'text-[19px] leading-none font-extrabold tabular-nums @max-[330px]:text-[16px]';

type NumeroProps = {
  titulo: string;
  valor: ReactNode;
  cor: string;
  icone: ReactNode;
  /** Marca o número para onde as joias voam ao abrir um baú. */
  destinoDasJoias?: boolean;
};

function Numero({ titulo, valor, cor, icone, destinoDasJoias }: NumeroProps) {
  return (
    <span
      role="group"
      title={titulo}
      data-destino-das-joias={destinoDasJoias || undefined}
      aria-label={titulo}
      className={`inline-flex cursor-default items-center gap-1 rounded-sm px-0.5 py-1.5 whitespace-nowrap md:gap-2 md:px-1.5 @max-[330px]:gap-0.5 @max-[330px]:px-0 ${LETRA} hover:bg-line/50 ${cor}`}
    >
      {icone}
      {valor}
    </span>
  );
}

/** A linha de números do dia: sequência, hábitos, foco e joias. */
export function NumerosDoDia({ dados, onGelo }: { dados: DadosDoTrilho; onGelo: () => void }) {
  return (
    <div className="@container">
    <div data-testid="numeros-do-dia" className="flex flex-wrap items-center justify-between gap-x-1 px-1 pt-1 md:px-3 @max-[330px]:gap-x-0.5 @max-[330px]:px-0">
      <Numero titulo="dias seguidos" valor={dados.sequencia} cor="text-foco-texto" icone={<Foguinho className="contorno-branco -m-[3px] size-9 @max-[330px]:size-7" />} />
      {dados.gelo ? (
        <button
          type="button"
          title="gelos guardados"
          aria-label={`Gelos guardados: ${dados.gelo.guardados} de ${dados.gelo.max}. Abrir a loja de gelo`}
          onClick={onGelo}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-sm px-0.5 py-1.5 whitespace-nowrap md:px-1.5 @max-[330px]:gap-0.5 @max-[330px]:px-0 ${LETRA} text-agua-texto hover:bg-line/50`}
        >
          <Floco className="size-6 @max-[330px]:size-5" />
          {dados.gelo.guardados}/{dados.gelo.max}
        </button>
      ) : null}
      <Numero
        titulo="hábitos feitos hoje"
        valor={`${dados.habitos.feitos}/${dados.habitos.total}`}
        cor="text-sapo-texto"
        icone={
          <svg viewBox="0 0 24 24" aria-hidden="true" className={ICONE}>
            <rect x="2" y="2" width="20" height="20" rx="6" className="fill-sapo" />
            <path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="#1f2a24" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        }
      />
      <Numero
        titulo="minutos de foco hoje"
        valor={dados.minutosDeFoco}
        cor="text-foco-texto"
        icone={
          <svg viewBox="0 0 24 24" aria-hidden="true" className={ICONE}>
            <rect x="9" y="1" width="6" height="3" rx="1.5" className="fill-foco-borda" />
            <circle cx="12" cy="14" r="9" className="fill-foco" />
            <circle cx="12" cy="14" r="6.3" fill="#fff4ee" />
            <path d="M12 14V10" className="stroke-foco-borda" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        }
      />
      <Numero destinoDasJoias titulo="joias (saldo)" valor={dados.joias} cor="text-joia-texto" icone={<Joia largura={26} altura={30} contorno="branco" className="@max-[330px]:[zoom:0.8]" />} />
    </div>
    </div>
  );
}

export function CartaoDaCasa({ dados }: { dados: DadosDoTrilho }) {
  const construidas = dados.partesConstruidas.length;
  return (
    <section aria-label="Sua casa" className={`${CARTAO} shrink-0 overflow-hidden`}>
      <CasaDaIlha construidas={dados.partesConstruidas} viewBox="-140 -95 1280 1015" rotulo="Sua casa" className="block h-[230px] w-full bg-ceu" />
      <div className="flex flex-col gap-3.5 px-5 pt-[22px] pb-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-extrabold">Sua casa</h2>
          <span className="text-[13px] text-muted">
            {construidas} de {dados.totalDePartes} partes
          </span>
        </div>
        <Barra rotulo="Partes da casa construídas" feito={construidas} total={dados.totalDePartes} />
        <Link
          to="/casa"
          className="mt-3.5 flex min-h-11 w-full items-center justify-center rounded-md bg-foco px-[22px] py-3 font-extrabold text-ink-sobre-acao shadow-[inset_0_-4px_0_var(--pulo-foco-borda)] active:translate-y-[3px]"
        >
          Focar
        </Link>
      </div>
    </section>
  );
}

function Meta({ meta }: { meta: MetaDoTrilho }) {
  return (
    <li className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-3.5">
      <span aria-hidden="true" className={`grid size-12 place-items-center rounded-[14px] text-2xl shadow-[inset_0_-4px_0_rgba(0,0,0,0.1)] ${FUNDO_DA_COR[meta.cor]}`}>
        {meta.icone}
      </span>
      <div>
        <b className="mb-1.5 block">{meta.titulo}</b>
        <ProgressoDaMeta meta={meta} bau="-my-4 -mr-1 size-14" />
      </div>
    </li>
  );
}

export function CartaoDasMetas({ metas }: { metas: MetaDoTrilho[] }) {
  return (
    <section aria-label="Metas" className={`${CARTAO} flex shrink-0 flex-col gap-10 p-6`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-extrabold">Metas</h2>
        <Link to="/metas" className="-my-3 inline-flex min-h-[44px] items-center text-[13px] font-extrabold tracking-wide text-sapo-texto">
          Ver todas
        </Link>
      </div>
      {metas.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center gap-2 py-4 text-center">
          <span aria-hidden="true" className="mb-2 grid size-16 place-items-center rounded-full bg-sapo/22 text-[32px]">
            🎯
          </span>
          <h3 className="text-base font-extrabold">Nenhuma meta por enquanto</h3>
          <p className="text-sm text-muted">Uma meta grande dá rumo aos seus hábitos e focos.</p>
          <Link
            to="/metas"
            search={{ nova: true }}
            className="mt-2 rounded-md bg-sapo px-5 py-2.5 font-extrabold text-ink-sobre-acao shadow-[inset_0_-4px_0_var(--pulo-sapo-borda)] active:translate-y-[3px]"
          >
            Criar meta
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-10">
          {metas.map((m) => (
            <Meta key={m.id} meta={m} />
          ))}
        </ul>
      )}
    </section>
  );
}
