import { useRef, useState } from 'react';

import type { HabitInput } from '@pulo/core/domain/habits';
import type { Habit, Weekday } from '@pulo/core/domain/types';

import { CARTAO } from '../hoje/estilos';
import { Dias } from './Dias';
import { alternarDia } from './logic';
import { Periodo } from './Periodo';

const LINHA = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-dashed border-line py-3.5 last:border-b-0';

type AgendaProps = { habito: Habit; onMudar: (mudanca: Partial<HabitInput>) => Promise<unknown> };

/** Dias e período (`.agenda`). */
export function Agenda({ habito, onMudar }: AgendaProps) {
  /** Os dias já tocados e ainda não gravados: o toque seguinte parte deles. */
  const [escolhidos, setEscolhidos] = useState<Weekday[] | null>(null);
  const ultima = useRef(0);
  const dias = escolhidos ?? habito.weekdays;
  const alternar = async (dia: Weekday) => {
    const novos = alternarDia(dias, dia);
    const minha = ++ultima.current;
    setEscolhidos(novos);
    await onMudar({ weekdays: novos });
    if (ultima.current === minha) setEscolhidos(null);
  };
  return (
    <div className={`${CARTAO} flex flex-col px-5 py-1.5`}>
      <div className={LINHA}>
        <b>Dias</b>
        <div className="min-w-0 flex-1 basis-56">
          <Dias dias={dias} onAlternar={(dia) => void alternar(dia)} />
        </div>
      </div>
      <div className={LINHA}>
        <b>Período</b>
        <Periodo semTitulo periodo={habito.period} onEscolher={(period) => void onMudar({ period: period ?? null })} />
      </div>
    </div>
  );
}
