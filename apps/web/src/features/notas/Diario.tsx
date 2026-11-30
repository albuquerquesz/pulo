import { useState } from 'react';

import { addDays } from '@pulo/core/domain/day';
import { type Note, NOTES } from '@pulo/core/domain/notes';
import type { DateKey } from '@pulo/core/domain/types';

import { CARTAO } from '../hoje/estilos';
import { BOTAO_QUADRADO, TEXTO_LIVRE } from './estilos';
import { diaNaFaixa, diaryStrip, tituloDoDia } from './logic';
import { AvisoDeGravacao, IconeDeTraco } from './Pecas';
import { useAutoGravacao } from './useAutoGravacao';

type PaginaProps = { rotulo: string; texto: string; onGravar: (texto: string) => Promise<boolean> };

/** A folha de um dia. A chave de quem usa é a data: trocar de dia grava o que faltava. */
function Pagina({ rotulo, texto, onGravar }: PaginaProps) {
  const [valor, setValor] = useState(texto);
  const { estado, digitar, agora } = useAutoGravacao(onGravar);
  return (
    <div className={`${CARTAO} flex flex-col gap-2 p-4 md:p-6`}>
      <textarea
        aria-label={rotulo}
        placeholder="Como foi o seu dia?"
        maxLength={NOTES.bodyMaxChars}
        value={valor}
        onChange={(e) => {
          setValor(e.target.value);
          digitar(e.target.value);
        }}
        onBlur={agora}
        className={`${TEXTO_LIVRE} min-h-[50dvh]`}
      />
      <AvisoDeGravacao estado={estado} />
    </div>
  );
}

type DiarioProps = {
  paginas: readonly Note[];
  hoje: DateKey;
  onGravar: (dia: DateKey, texto: string) => Promise<boolean>;
};

export function Diario({ paginas, hoje, onGravar }: DiarioProps) {
  /** `null` acompanha o dia de hoje, mesmo quando ele vira. */
  const [escolhido, setEscolhido] = useState<DateKey | null>(null);
  const dia = escolhido ?? hoje;
  const comNota = new Set(paginas.map((p) => p.date));
  const abrir = (novo: DateKey) => setEscolhido(novo >= hoje ? null : novo);
  const titulo = tituloDoDia(dia, hoje);

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 text-xl leading-tight font-extrabold">{titulo}</h2>
        <button type="button" aria-label="Dia anterior" onClick={() => abrir(addDays(dia, -1))} className={BOTAO_QUADRADO}>
          <IconeDeTraco d="m15 6-6 6 6 6" />
        </button>
        <button type="button" aria-label="Próximo dia" disabled={dia >= hoje} onClick={() => abrir(addDays(dia, 1))} className={BOTAO_QUADRADO}>
          <IconeDeTraco d="m9 6 6 6-6 6" />
        </button>
      </div>
      {/* No celular a faixa avança nas margens: sete alvos de 44 px cabem em 320 px. */}
      <div role="group" aria-label="Últimos dias" className="-mx-3 grid grid-cols-7 md:mx-0 md:gap-2">
        {diaryStrip(dia, hoje).map((item) => {
          const { semana, numero } = diaNaFaixa(item);
          const sel = item === dia;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={sel}
              aria-label={`${tituloDoDia(item, hoje)}${comNota.has(item) ? ', com nota' : ''}`}
              onClick={() => abrir(item)}
              className={`flex min-h-16 min-w-0 cursor-pointer flex-col items-center justify-center rounded-sm ${
                sel ? 'bg-sapo text-ink-sobre-acao shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)]' : 'hover:bg-sapo/14'
              }`}
            >
              <span className="text-[11px] font-bold">{semana}</span>
              <span className="text-base font-extrabold">{numero}</span>
              <span aria-hidden="true" className={`size-1.5 rounded-full ${comNota.has(item) ? 'bg-current' : ''}`} />
            </button>
          );
        })}
      </div>
      <Pagina key={dia} rotulo={`Diário de ${titulo}`} texto={paginas.find((p) => p.date === dia)?.body ?? ''} onGravar={(texto) => onGravar(dia, texto)} />
    </div>
  );
}
