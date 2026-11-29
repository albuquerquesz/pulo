import { useEffect, useState } from 'react';

import { movimentoReduzido } from '../compra';
import { Faiscas } from './Faiscas';

const DURACAO_DO_ESTALO_MS = 600;
const VIBRACAO_MS = 12;

/** O ✓ desenhado, que se traça sozinho no estalo. */
export function Visto() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" data-testid="visto" className="visto size-[70%]">
      <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type MarcaDeFeitoProps = {
  feito: boolean;
  /** Forma, tamanho e cores de cada lista. */
  className: string;
};

/**
 * A marca de um check. Quando passa a feita com a tela aberta, estala: pula, traça o ✓, solta faíscas e vibra.
 * Já aberta feita, ou desmarcando, não comemora.
 */
export function MarcaDeFeito({ feito, className }: MarcaDeFeitoProps) {
  const [anterior, setAnterior] = useState(feito);
  const [estalo, setEstalo] = useState(false);
  if (feito !== anterior) {
    setAnterior(feito);
    setEstalo(feito && !movimentoReduzido());
  }

  useEffect(() => {
    if (!estalo) return;
    if ('vibrate' in navigator) navigator.vibrate(VIBRACAO_MS);
    const id = setTimeout(() => setEstalo(false), DURACAO_DO_ESTALO_MS);
    return () => clearTimeout(id);
  }, [estalo]);

  return (
    <span aria-hidden="true" className={`marca grid place-items-center ${className} ${estalo ? 'estalo' : ''}`}>
      {feito ? <Visto /> : null}
      {estalo ? <Faiscas /> : null}
    </span>
  );
}
