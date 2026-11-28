import { SapoRosto, VitoriaRegia } from '@/mascot';

type TrilhaProps = { ids: readonly string[]; atual: number };

/** As vitórias-régias do progresso, com o sapinho na folha do passo atual. */
export function Trilha({ ids, atual }: TrilhaProps) {
  const fracao = ids.length > 1 ? atual / (ids.length - 1) : 0;
  return (
    <div role="progressbar" aria-label="Passos" aria-valuemin={1} aria-valuemax={ids.length} aria-valuenow={atual + 1} className="onboarding-trilha relative flex h-[34px] flex-1 items-center justify-between">
      {ids.map((id, i) => (
        <VitoriaRegia
          key={id}
          folha={i <= atual ? '#79c94a' : '#c9d8b8'}
          nervura={i <= atual ? '#5fae36' : '#a9bd96'}
          className={`relative h-[17px] w-[26px] transition-[scale] duration-300 ${i === atual ? 'scale-125' : ''}`}
        />
      ))}
      {/* A folha tem 26 px: o sapinho (32 px) anda no mesmo intervalo, 3 px antes dela. */}
      <span aria-hidden="true" className="onboarding-sapinho pointer-events-none absolute -top-[15px] w-8" style={{ left: `calc((100% - 26px) * ${fracao} - 3px)` }}>
        <SapoRosto className="block w-full" />
      </span>
    </div>
  );
}
