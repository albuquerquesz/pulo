export type BarraProps = {
  /** O que a barra mede, para leitores de tela. */
  rotulo: string;
  feito: number;
  total: number;
  /** Texto escrito no meio da barra. Sem ele, a barra é fina (14 px). */
  texto?: string;
  /** A barra alta do detalhe da meta (28 px). */
  grande?: boolean;
  /** Linha de ritmo, em porcentagem da barra: onde a pessoa deveria estar hoje. */
  marca?: number;
  /** `sol`: concluída. */
  cor?: 'sapo' | 'sol';
  className?: string;
};

const COR = { sapo: 'bg-sapo', sol: 'bg-sol' } as const;

/** Barra de progresso do rascunho (`.barra`), com o brilho na parte de cima. */
export function Barra({ rotulo, feito, total, texto, grande = false, marca, cor = 'sapo', className = '' }: BarraProps) {
  const largura = total > 0 ? Math.min(100, (feito / total) * 100) : 0;
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={feito}
      className={`relative overflow-hidden rounded-full bg-line/80 ${grande ? 'h-7' : texto ? 'h-5' : 'h-3.5'} ${className}`}
    >
      <i className={`absolute inset-y-0 left-0 rounded-full shadow-[inset_0_4px_0_rgba(255,255,255,0.35)] ${COR[cor]}`} style={{ width: `${largura}%` }} />
      {marca === undefined ? null : (
        <b
          data-testid="linha-de-ritmo"
          title="onde você deveria estar hoje"
          className="absolute -inset-y-1 w-[3px] rounded-sm bg-ink opacity-55"
          style={{ left: `${marca}%` }}
        />
      )}
      {texto ? (
        // Sobre o preenchimento o texto usa o ink das cores de ação; no trilho, o do tema.
        <span
          className={`relative block bg-clip-text text-center text-transparent ${grande ? 'text-sm leading-7' : 'text-xs leading-5'} font-extrabold`}
          style={{ backgroundImage: `linear-gradient(90deg, var(--pulo-ink-sobre-acao) ${largura}%, var(--pulo-ink) ${largura}%)` }}
        >
          {texto}
        </span>
      ) : null}
    </div>
  );
}
