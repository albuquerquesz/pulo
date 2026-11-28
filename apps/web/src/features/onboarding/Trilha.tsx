import { SapoRosto } from '@/mascot';

type TrilhaProps = { ids: readonly string[]; atual: number };

/** As vitórias-régias do progresso, com o sapinho na folha do passo atual. */
export function Trilha({ ids, atual }: TrilhaProps) {
  const fracao = ids.length > 1 ? atual / (ids.length - 1) : 0;
  return (
    <div role="progressbar" aria-label="Passos" aria-valuemin={1} aria-valuemax={ids.length} aria-valuenow={atual + 1} className="onboarding-trilha relative flex h-[34px] flex-1 items-center justify-between">
      {ids.map((id, i) => (
        <svg
          key={id}
          viewBox="0 0 40 26"
          aria-hidden="true"
          className={`relative h-[17px] w-[26px] overflow-visible transition-[scale] duration-300 ${i === atual ? 'scale-125' : ''}`}
        >
          {/* Vitória-régia: a folha redonda com o cortezinho e as nervuras. */}
          <path
            d="M20 13 L37.4 10.2 A18 11 0 1 1 31.6 4.6 Z"
            fill={i <= atual ? '#79c94a' : '#c9d8b8'}
            stroke="var(--pulo-contorno)"
            strokeWidth="3.4"
            strokeLinejoin="round"
            className="transition-[fill] duration-300"
          />
          <path d="M20 13 L7 9 M20 13 L9 19 M20 13 L22 22 M20 13 L32 19" stroke={i <= atual ? '#5fae36' : '#a9bd96'} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      ))}
      {/* A folha tem 26 px: o sapinho (32 px) anda no mesmo intervalo, 3 px antes dela. */}
      <span aria-hidden="true" className="onboarding-sapinho pointer-events-none absolute -top-[15px] w-8" style={{ left: `calc((100% - 26px) * ${fracao} - 3px)` }}>
        <SapoRosto className="block w-full" />
      </span>
    </div>
  );
}
