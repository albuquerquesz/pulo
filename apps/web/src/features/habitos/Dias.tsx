import type { Weekday } from '@pulo/core/domain/types';

import { letraDoDia, nomeDoDia, SEMANA_DA_TELA } from './logic';

type DiasProps = { dias: readonly Weekday[]; onAlternar: (dia: Weekday) => void };

/** Os sete dias da frequência (`.dsem`). */
export function Dias({ dias, onAlternar }: DiasProps) {
  return (
    <div role="group" aria-label="Dias da semana" className="flex w-full min-w-0 max-w-[26rem] gap-0.5 @min-[20rem]:gap-1 @min-[26rem]:gap-3.5">
      {SEMANA_DA_TELA.map((dia) => {
        const ligado = dias.includes(dia);
        return (
          <button
            key={dia}
            type="button"
            aria-pressed={ligado}
            aria-label={nomeDoDia(dia)}
            onClick={() => onAlternar(dia)}
            className={`grid h-[44px] min-w-0 max-w-[44px] flex-1 cursor-pointer place-items-center rounded-sm border-[1.5px] font-extrabold ${
              ligado ? 'border-sapo-borda bg-sapo text-ink-sobre-acao shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)]' : 'border-line text-muted'
            }`}
          >
            {letraDoDia(dia)}
          </button>
        );
      })}
    </div>
  );
}
