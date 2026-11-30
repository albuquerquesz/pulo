import type { EstadoDaGravacao } from './useAutoGravacao';

const TEXTOS: Record<EstadoDaGravacao, string> = { parado: '', gravando: 'Salvando…', gravado: 'Salvo', falhou: 'Não salvou' };

export function AvisoDeGravacao({ estado }: { estado: EstadoDaGravacao }) {
  return (
    <p role="status" className="min-h-5 text-right text-[13px] text-muted">
      {TEXTOS[estado]}
    </p>
  );
}

export function IconeDeTraco({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5 shrink-0">
      <path d={d} />
    </svg>
  );
}
