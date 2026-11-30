import type { ReactNode } from 'react';

import { JOIAS } from '@pulo/core/config/decisions';
import { estadoDoBau, numerosDaMeta, podeAbrirBau, ritmo } from '@pulo/core/domain/goals';
import type { EntityId, Goal } from '@pulo/core/domain/types';
import { FUNDO_DA_COR, Joia, MenuDeAcoes } from '@/ui';

import { metaNaTela } from '../casca/logic';
import { CARTAO } from '../hoje/estilos';
import { ICONE } from './estilos';
import { HabitosDaMeta } from './HabitosDaMeta';
import { posicaoDoRitmo, seloDoRitmo, textoDaData, textoDosDias, type DadosMetas, type Selo } from './logic';
import { Marcos } from './Marcos';
import { ProgressoDaMeta } from './ProgressoDaMeta';

const ETIQUETA = 'inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line px-3 py-[5px] text-[13px] font-extrabold';
const TOM: Record<Selo['tom'], string> = { bom: 'bg-sapo/30', atras: 'bg-sol/40' };
const BOTAO_CHEIO =
  'min-h-11 cursor-pointer rounded-md bg-sapo px-[22px] py-3 font-extrabold text-ink-sobre-acao shadow-[inset_0_-4px_0_var(--pulo-sapo-borda)] active:translate-y-[3px]';

function Numero({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-extrabold tracking-[0.06em] text-muted uppercase">{rotulo}</dt>
      <dd className="text-[22px] font-extrabold tabular-nums">{children}</dd>
    </div>
  );
}

export interface AcoesDaMeta {
  alternarMarco: (id: EntityId) => void;
  adicionarMarco: (titulo: string) => Promise<boolean>;
  atrelar: (habitoId: EntityId) => void;
  criarHabito: () => void;
  abrirBau: () => void;
  concluir: () => void;
  reabrir: () => void;
  editar: () => void;
  apagar: () => void;
}

type DetalheDaMetaProps = { meta: Goal; dados: DadosMetas; timeZone: string; acoes: AcoesDaMeta };

/** O detalhe à direita: cabeçalho com as ações, progresso, marcos e hábitos atrelados. */
export function DetalheDaMeta({ meta, dados, timeZone, acoes }: DetalheDaMetaProps) {
  const naTela = metaNaTela(meta, dados.baus);
  const pace = ritmo(meta, dados.hoje, timeZone);
  const selo = seloDoRitmo(pace.estado);
  const numeros = numerosDaMeta(meta, { habits: dados.habitos, habitLogs: dados.registros, sessions: dados.sessoes }, dados.hoje);
  const bau = dados.baus.find((b) => b.goalId === meta.id);
  // Concluída e com o baú fechado: ou ele abre agora, ou a tela diz o que falta.
  const abertura = estadoDoBau(meta, dados.baus) === 'fechado' ? podeAbrirBau(meta, dados.baus, dados.agora) : null;
  const joias = bau?.joias ?? JOIAS.por.goalCompleted;
  const concluida = meta.state === 'concluida';

  return (
    <div className="flex flex-col gap-5">
      <div className={`${CARTAO} grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-[18px] p-5 @min-[26rem]:p-6`}>
        <span aria-hidden="true" className={`${ICONE} size-16 rounded-[18px] text-[32px] ${FUNDO_DA_COR[naTela.cor]}`}>
          {naTela.icone}
        </span>
        {/* Quando a coluna ficaria com menos de uns 200 px, o texto desce e usa a largura toda do cartão. */}
        <div className="min-w-0 @max-[26rem]:col-span-3 @max-[26rem]:row-start-2">
          <h2 data-titulo-da-meta={meta.id} tabIndex={-1} className="text-2xl leading-[1.15] font-extrabold break-words">{meta.title}</h2>
          {meta.why ? <p className="mt-2 text-muted italic">“{meta.why}”</p> : null}
          <div className="mt-3.5 flex flex-wrap gap-2">
            <span className={`${ETIQUETA} bg-line/70`}>📅 {textoDaData(meta, dados.hoje, timeZone)}</span>
            {selo ? <span className={`${ETIQUETA} ${TOM[selo.tom]}`}>{selo.texto}</span> : null}
            <span className={`${ETIQUETA} bg-line/70`}>
              {estadoDoBau(meta, dados.baus) === 'aberto' ? (
                'baú já aberto'
              ) : (
                <>
                  <span className="inline-flex items-center gap-1">
                    <Joia />+{joias}
                  </span>
                  no baú
                </>
              )}
            </span>
          </div>
        </div>
        <div className="col-start-3 row-start-1">
          <MenuDeAcoes
            rotulo="Ações da meta"
            acoes={[
              {
                rotulo: concluida ? 'Reabrir meta' : 'Concluir meta',
                icone: (
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {concluida ? (
                      <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4" />
                    ) : (
                      <path d="M4.5 12.5 10 18 19.5 7" />
                    )}
                  </svg>
                ),
                onEscolher: concluida ? acoes.reabrir : acoes.concluir,
              },
              {
                rotulo: 'Editar',
                icone: (
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
                    <path d="M13.5 6.5l4 4" />
                  </svg>
                ),
                onEscolher: acoes.editar,
              },
              {
                rotulo: 'Excluir',
                icone: (
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4.5 7h15M9.5 7V4.5h5V7" />
                    <path d="M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5" />
                  </svg>
                ),
                onEscolher: acoes.apagar,
              },
            ]}
          />
        </div>
      </div>

      <div className={`${CARTAO} flex flex-col gap-3 p-5 @min-[26rem]:p-6`}>
        <ProgressoDaMeta meta={naTela} grande marca={posicaoDoRitmo(pace)} bau="-my-[18px] -mr-1 size-16" onAbrirBau={abertura?.ok ? acoes.abrirBau : undefined} />
        <dl className="mt-1 grid grid-cols-3 gap-3">
          <Numero rotulo="Foco na meta">{numeros.minutosDeFoco} min</Numero>
          <Numero rotulo="Hábitos feitos">{numeros.habitosFeitos}</Numero>
          <Numero rotulo="Dias restantes">{textoDosDias(meta, numeros.diasRestantes)}</Numero>
        </dl>
        {abertura?.ok ? (
          <button type="button" onClick={acoes.abrirBau} className={BOTAO_CHEIO}>
            Abrir o baú e ganhar {joias} joias
          </button>
        ) : null}
        {abertura && !abertura.ok ? <p className="text-sm font-extrabold text-muted">{abertura.error.message}</p> : null}
      </div>

      <Marcos meta={meta} timeZone={timeZone} onAlternar={acoes.alternarMarco} onAdicionar={acoes.adicionarMarco} />

      <HabitosDaMeta
        meta={meta}
        atrelados={numeros.habitos}
        habitos={dados.habitos}
        registros={dados.registros}
        hoje={dados.hoje}
        onAtrelar={acoes.atrelar}
        onCriar={acoes.criarHabito}
      />
    </div>
  );
}
