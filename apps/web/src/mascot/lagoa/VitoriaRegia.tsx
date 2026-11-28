import type { CSSProperties } from 'react';

type VitoriaRegiaProps = {
  /** Cor da folha (aceita `var(...)`). */
  folha: string;
  /** Cor das nervuras. */
  nervura: string;
  contorno?: string;
  /** Contorno tracejado: a folha que ainda falta. */
  tracejada?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** A vitória-régia do Pulo: folha redonda com o cortezinho e as nervuras saindo do centro. Usada na trilha do onboarding e na lagoa do Hoje. */
export function VitoriaRegia({ folha, nervura, contorno = 'var(--pulo-contorno)', tracejada = false, className = '', style }: VitoriaRegiaProps) {
  return (
    <svg viewBox="0 0 40 26" preserveAspectRatio="none" aria-hidden="true" className={`overflow-visible ${className}`} style={style}>
      <path
        d="M20 13 L37.4 10.2 A18 11 0 1 1 31.6 4.6 Z"
        fill={folha}
        stroke={contorno}
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeDasharray={tracejada ? '4 3' : undefined}
        vectorEffect="non-scaling-stroke"
        className="transition-[fill] duration-300"
      />
      <path d="M20 13 L7 9 M20 13 L9 19 M20 13 L22 22 M20 13 L32 19" stroke={nervura} strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
