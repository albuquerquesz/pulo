import { Link } from '@tanstack/react-router';

import { MarcaDeFeito } from '@/ui/comemoracao';

import { ID_DOS_HABITOS } from './ancoras';
import { CARTAO, LEGENDA, TITULO } from './estilos';
import type { HabitoDeHoje } from './logic';
import { BOTAO_DO_VAZIO, Vazio } from './Vazio';

type HabitosDeHojeProps = {
  habitos: HabitoDeHoje[];
  /** `marca`: o círculo tocado, de onde sai a joia ganha. */
  onAlternar: (habito: HabitoDeHoje, marca: Element) => void;
};

/** Os hábitos do dia: um toque marca e risca. */
export function HabitosDeHoje({ habitos, onAlternar }: HabitosDeHojeProps) {
  return (
    <section id={ID_DOS_HABITOS} tabIndex={-1} aria-label="Hábitos de hoje" className="flex scroll-mt-6 flex-col gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sapo-borda">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={TITULO}>Hábitos de hoje</h2>
        {habitos.length > 0 ? (
          <span className={`${LEGENDA} tabular-nums`}>
            {habitos.filter((h) => h.feito).length} de {habitos.length}
          </span>
        ) : null}
      </div>
      {habitos.length === 0 ? (
        <div className={`${CARTAO} px-5`}>
          <Vazio icone="🌱" titulo="Nenhum hábito para hoje" texto="Um hábito do dia aparece aqui, pronto para marcar.">
            <Link to="/habitos" search={{ novo: true }} className={BOTAO_DO_VAZIO}>
              Criar hábito
            </Link>
          </Vazio>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {habitos.map((h) => (
            <button
              key={h.id}
              type="button"
              role="checkbox"
              aria-checked={h.feito}
              aria-label={h.titulo}
              onClick={(e) => onAlternar(h, e.currentTarget.firstElementChild ?? e.currentTarget)}
              className={`${CARTAO} flex cursor-pointer items-center gap-3 px-4 py-3.5 text-left`}
            >
              <MarcaDeFeito
                feito={h.feito}
                className={`size-[26px] shrink-0 rounded-full border-[2.5px] ${h.feito ? 'border-sapo-borda bg-sapo text-ink-sobre-acao' : 'border-muted'}`}
              />
              <span className="flex min-w-0 flex-col">
                <b className={`min-w-0 break-words ${h.feito ? 'text-muted line-through' : ''}`}>{h.titulo}</b>
                <span className={LEGENDA}>{h.quando}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
