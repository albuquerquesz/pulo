import { Link } from '@tanstack/react-router';

import type { GuiaPatch } from '@pulo/core/domain/user-metadata';

import { CARTAO } from '../hoje/estilos';
import { passoAtual, type DadosDoGuia, type Passo } from './logic';

const BOTAO_IR =
  'shrink-0 cursor-pointer rounded-xl bg-sapo px-3 py-1.5 text-[13px] font-black whitespace-nowrap text-contorno shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)] active:translate-y-0.5';
/** Flutua sobre a tela, fora do layout: some sem deixar buraco quando é dispensado. */
const FLUTUANTE = 'guia-entra w-full shadow-[0_12px_32px_rgba(0,0,0,0.22)] md:w-[380px] xl:w-full';
const BOTAO_DISCRETO = 'cursor-pointer rounded-lg px-2 py-1 text-[13px] font-extrabold text-muted hover:text-ink';

/** O anel do progresso, como o de configuração dos apps: cheio na proporção dos passos feitos. */
function Anel({ feitos, total, tamanho }: { feitos: number; total: number; tamanho: number }) {
  const raio = 19;
  const volta = 2 * Math.PI * raio;
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width={tamanho} height={tamanho} className="shrink-0">
      <circle cx="24" cy="24" r={raio} fill="none" stroke="var(--pulo-line)" strokeWidth="7" />
      <circle
        cx="24"
        cy="24"
        r={raio}
        fill="none"
        stroke="var(--pulo-sapo-borda)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${(volta * feitos) / total} ${volta}`}
        transform="rotate(-90 24 24)"
        className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
      />
      {tamanho >= 40 ? (
        <text x="24" y="29" textAnchor="middle" fontSize="13" fontWeight="900" fill="currentColor">
          {feitos}/{total}
        </text>
      ) : null}
    </svg>
  );
}

function ItemDoPasso({ passo, atual }: { passo: Passo; atual: boolean }) {
  const fundo = passo.feito ? 'border-line bg-bg opacity-60' : atual ? 'border-sapo-borda bg-sapo/15' : 'border-line bg-bg';
  return (
    <li className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2.5 ${fundo}`}>
      <span className="min-w-0 flex-1">
        <b className={`block text-[15px] font-black ${passo.feito ? 'line-through' : ''}`}>
          {passo.titulo}
          <span className="sr-only">{passo.feito ? ', feito' : ', por fazer'}</span>
        </b>
        <small className="block text-[12.5px] font-bold text-muted">{passo.detalhe}</small>
      </span>
      {passo.feito ? (
        <span aria-hidden="true" className="shrink-0 text-[13px] font-black text-sapo-borda">
          ✓ Feito
        </span>
      ) : (
        <Link to={passo.para} hash={passo.id === 'habito' ? 'habitos-de-hoje' : undefined} className={BOTAO_IR} aria-label={`Ir: ${passo.titulo}`}>
          Ir ›
        </Link>
      )}
    </li>
  );
}

type CartaoDoGuiaProps = { dados: DadosDoGuia; mudar: (patch: GuiaPatch) => void };

/**
 * "Primeiros pulos": três passos para pegar o jeito, sem prender ninguém.
 * Cada passo se risca sozinho quando a pessoa faz a coisa de verdade; dá para recolher ou dispensar de vez.
 */
export function CartaoDoGuia({ dados, mudar }: CartaoDoGuiaProps) {
  const { guia, progresso } = dados;
  const { feitos, total } = progresso;

  if (progresso.completo) {
    return (
      <section aria-label="Primeiros pulos" className={`${CARTAO} ${FLUTUANTE} flex flex-col items-center gap-1 p-4 text-center`}>
        <span aria-hidden="true" className="text-4xl">
          🎉
        </span>
        <h2 className="text-lg font-black">Você pegou o jeito!</h2>
        <p className="text-sm font-bold text-muted">O resto é com você: Ilha, Metas e Tarefas estão logo ali.</p>
        <button type="button" onClick={() => mudar({ estado: 'dispensado' })} className={`${BOTAO_IR} mt-2`}>
          Fechar
        </button>
      </section>
    );
  }

  if (guia.estado === 'recolhido') {
    return (
      <div className="flex items-center gap-1 rounded-full">
        <button
          type="button"
          onClick={() => mudar({ estado: 'aberto' })}
          className="flex cursor-pointer items-center gap-2.5 rounded-full border-2 border-b-4 border-line bg-surface py-1.5 pr-4 pl-2 text-sm font-black shadow-[0_8px_24px_rgba(0,0,0,0.22)]"
        >
          <Anel feitos={feitos} total={total} tamanho={28} />
          Primeiros pulos · {feitos}/{total}
        </button>
        <button type="button" onClick={() => mudar({ estado: 'dispensado' })} className={BOTAO_DISCRETO} aria-label="Não mostrar mais os primeiros pulos">
          ×
        </button>
      </div>
    );
  }

  const atual = passoAtual(progresso);
  return (
    <section aria-labelledby="guia-titulo" className={`${CARTAO} ${FLUTUANTE} max-h-[calc(100dvh-8rem)] overflow-y-auto p-4`}>
      <div className="flex items-center gap-3">
        <Anel feitos={feitos} total={total} tamanho={48} />
        <div className="min-w-0">
          <h2 id="guia-titulo" className="text-lg font-black">
            Primeiros pulos
          </h2>
          <p className="text-[13px] font-bold text-muted">Três coisas para pegar o jeito do Pulo.</p>
        </div>
        <button
          type="button"
          onClick={() => mudar({ estado: 'recolhido' })}
          aria-label="Esconder os primeiros pulos"
          className="-mt-1 -mr-1 ml-auto grid size-9 shrink-0 cursor-pointer place-items-center self-start rounded-full text-xl leading-none font-black text-muted hover:bg-bg hover:text-ink"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <ol className="mt-3.5 grid gap-2">
        {progresso.passos.map((p) => (
          <ItemDoPasso key={p.id} passo={p} atual={p.id === atual} />
        ))}
      </ol>
    </section>
  );
}
