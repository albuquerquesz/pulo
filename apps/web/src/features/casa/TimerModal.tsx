import { useState, type CSSProperties } from 'react';

import { FOCUS } from '@pulo/core/config/decisions';
import { SapoRosto } from '@/mascot';
import { Botao, Modal } from '@/ui';

import { ajustarMinutos, PASSO_DOS_MINUTOS, preenchimento, type OpcaoDeVinculo } from './logic';

const BOTAO_REDONDO =
  'grid size-12 shrink-0 cursor-pointer place-items-center rounded-full border-[3px] border-contorno bg-white text-2xl leading-none font-black text-contorno shadow-[inset_0_-4px_0_var(--pulo-line)] active:translate-y-0.5';

/** O quanto do controle fica preenchido vai numa variável CSS. */
type EstiloDoControle = CSSProperties & Record<'--p', string>;

export type TimerModalProps = {
  minutosIniciais: number;
  /** Para que é o foco: o vínculo que veio de fora ou Livre. */
  opcao: OpcaoDeVinculo;
  onVoltar: () => void;
  onComecar: (minutos: number, opcao: OpcaoDeVinculo) => void;
};

/** O timer no modal padrão do app, sobre o quarto: o sapo, os minutos e Começar. */
export function TimerModal({ minutosIniciais, opcao, onVoltar, onComecar }: TimerModalProps) {
  const [minutos, setMinutos] = useState(() => ajustarMinutos(minutosIniciais));
  const mudar = (valor: number) => setMinutos(ajustarMinutos(valor));
  const estilo: EstiloDoControle = { '--p': `${preenchimento(minutos)}%` };

  return (
    <Modal aberto contido onFechar={onVoltar} rotulo="Timer de foco">
      <span aria-hidden="true" className="block w-28">
        <SapoRosto className="block w-full" />
      </span>
      <h2 className="text-xl font-black">Quanto tempo de foco?</h2>
      <p aria-live="polite" aria-label={`${minutos} minutos`} className="flex items-baseline gap-2">
        <span data-testid="minutos" className="text-6xl leading-none font-black tabular-nums">
          {String(minutos).padStart(2, '0')}
        </span>
        <span aria-hidden="true" className="text-lg font-extrabold">
          min
        </span>
      </p>
      <div className="flex w-full max-w-[420px] items-center justify-center gap-2 md:gap-3.5">
        <button type="button" className={BOTAO_REDONDO} aria-label={`Menos ${PASSO_DOS_MINUTOS} minutos`} onClick={() => mudar(minutos - PASSO_DOS_MINUTOS)}>
          <span aria-hidden="true">−</span>
        </button>
        <input
          type="range"
          min={FOCUS.minMinutes}
          max={FOCUS.maxMinutes}
          step={PASSO_DOS_MINUTOS}
          value={minutos}
          aria-label="Minutos de foco"
          onChange={(e) => mudar(Number(e.target.value))}
          className="controle-do-timer w-full max-w-[300px] min-w-0 flex-1"
          style={estilo}
        />
        <button type="button" className={BOTAO_REDONDO} aria-label={`Mais ${PASSO_DOS_MINUTOS} minutos`} onClick={() => mudar(minutos + PASSO_DOS_MINUTOS)}>
          <span aria-hidden="true">+</span>
        </button>
      </div>
      <Botao titulo="Começar" variante="foco" onPress={() => onComecar(minutos, opcao)} className="max-w-xs" />
    </Modal>
  );
}
