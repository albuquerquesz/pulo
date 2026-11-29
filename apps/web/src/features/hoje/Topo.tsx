import { Link } from '@tanstack/react-router';

import type { Period } from '@pulo/core/domain/types';

import { SapoRosto, VitoriaRegia } from '@/mascot';
import { IconeMais } from '@/ui';
import { Faiscas } from '@/ui/comemoracao';
import { movimentoReduzido } from '@/ui/compra';

import { FestaNoTopo } from '../comemoracao/FestaDoDia';
import { useSapoQuePula } from '../comemoracao/useSapoQuePula';

import { CARTAO } from './estilos';
import { fraseDosPulos, type FocoDoTopo, type PulosDoDia } from './logic';

/** Posições fixas das estrelas, em % do cartão (sem sorteio, para o SSR bater com o cliente). */
const ESTRELAS = [
  [8, 18],
  [14, 60],
  [22, 30],
  [31, 12],
  [38, 48],
  [46, 22],
  [55, 62],
  [63, 16],
  [70, 40],
  [78, 24],
  [86, 56],
  [93, 14],
  [60, 34],
  [27, 70],
] as const;

/** No cartão estreito (celular, ou com o trilho ao lado) cabem menos folhas na lagoa. */
const FOLHAS_NO_CELULAR = 5;
/** As colunas da lagoa por quantidade de folhas, escritas por extenso para o Tailwind achar as classes. */
const COLUNAS_NO_CELULAR = ['grid-cols-1', 'grid-cols-1', 'grid-cols-2', 'grid-cols-3', 'grid-cols-4', 'grid-cols-5'];
const COLUNAS_NO_LARGO = ['@min-[40rem]:grid-cols-1', '@min-[40rem]:grid-cols-1', '@min-[40rem]:grid-cols-2', '@min-[40rem]:grid-cols-3', '@min-[40rem]:grid-cols-4', '@min-[40rem]:grid-cols-5', '@min-[40rem]:grid-cols-6', '@min-[40rem]:grid-cols-7', '@min-[40rem]:grid-cols-8'];

const BOTAO =
  'flex min-h-11 shrink-0 items-center justify-center rounded-md bg-foco px-[30px] py-4 text-[17px] font-extrabold text-ink-sobre-acao shadow-[inset_0_-4px_0_var(--pulo-foco-borda)] active:translate-y-[3px]';

/** O céu da hora atrás do topo: gradiente, estrelas de noite, uma nuvem passando e o sol ou a lua. */
function Ceu({ astroNoFluxo = false }: { astroNoFluxo?: boolean }) {
  return (
    <>
      <div aria-hidden="true" className="lagoa-ceu absolute inset-0" />
      <div aria-hidden="true" className="lagoa-estrelas absolute inset-0">
        {ESTRELAS.map(([x, y], i) => (
          <i key={`${x}-${y}`} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.37}s` }} />
        ))}
      </div>
      <div aria-hidden="true" className="lagoa-nuvem" />
      <div aria-hidden="true" className={`lagoa-astro max-md:hidden ${astroNoFluxo ? '@min-[48rem]:hidden' : ''}`} />
    </>
  );
}

/** Colinas do bosque, as mesmas da margem da lagoa. */
function Colinas({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" className={`lagoa-margem ${className}`} viewBox="0 0 1200 64" preserveAspectRatio="none">
      <path d="M0 40 Q200 6 420 30 T860 22 T1200 28 V64 H0Z" />
      <path d="M0 52 Q260 30 560 48 T1200 44 V64 H0Z" />
    </svg>
  );
}

/** Ainda sem hábito: o sapo pede o primeiro num balão, e o botão leva a criar. */
function TopoSemHabitos({ saudacao, periodo }: { saudacao: string; periodo: Period }) {
  return (
    <section aria-label="Primeiro hábito" data-periodo={periodo} className={`${CARTAO} lagoa-topo @container relative flex min-h-[290px] flex-col overflow-hidden`}>
      <Ceu />
      <Colinas className="absolute inset-x-0 bottom-0 h-20 w-full" />
      <div className="relative z-2 my-auto flex flex-col gap-5 p-5 pb-24 md:flex-row md:items-center md:gap-6 md:px-9 md:pb-[72px]">
        <SapoRosto className="w-28 shrink-0 md:w-[150px]" />
        <div className="lagoa-balao min-w-0 flex-1 md:max-w-[560px]">
          <h1 className="text-2xl leading-tight font-extrabold">{saudacao}</h1>
          <p className="mt-1">Bora criar seu primeiro hábito? Cada um vira uma vitória-régia para eu pular.</p>
        </div>
        <Link to="/habitos" search={{ novo: true }} className={`${BOTAO} inline-flex items-center gap-2 md:ml-auto`}>
          <IconeMais />
          Criar hábito
        </Link>
      </div>
    </section>
  );
}

type TopoProps = {
  saudacao: string;
  periodo: Period;
  semHabitos: boolean;
  foco: FocoDoTopo;
  pulos: PulosDoDia;
  /** A última marca feita nesta tela: o sapo pula para a folha dela. */
  pulo?: PuloNaLagoa | null;
  /** O dia acabou de ficar completo. */
  festa?: boolean;
};

export interface PuloNaLagoa {
  chave: string;
  /** Muda a cada marca. */
  vez: number;
}

/** O topo do Hoje: sem hábito, o convite do sapo; com hábito, a lagoa com o céu da hora, os pulos do dia e o botão Começar foco, que abre a Casa já com o próximo foco. */
export function Topo({ saudacao, periodo, semHabitos, foco, pulos, pulo, festa = false }: TopoProps) {
  const sapo = useSapoQuePula(pulo?.vez);
  if (semHabitos) return <TopoSemHabitos saudacao={saudacao} periodo={periodo} />;
  const { folhas, feitos } = pulos;
  // O sapo fica na folha que acabou de ser marcada; sem isso, na última pulada (a da entrada já conta como pulo).
  const marcada = folhas.findIndex((f) => f.chave === pulo?.chave && f.feito);
  const ondeEsta = marcada >= 0 ? marcada : Math.min(feitos, folhas.length) - 1;
  // No celular a lagoa mostra uma janela de folhas que sempre contém a do sapo.
  const primeiraNoCelular = Math.max(0, Math.min(ondeEsta - Math.floor(FOLHAS_NO_CELULAR / 2), folhas.length - FOLHAS_NO_CELULAR));
  const frase = fraseDosPulos(pulos);
  const colunas = `${COLUNAS_NO_CELULAR[Math.min(folhas.length, FOLHAS_NO_CELULAR)]} ${COLUNAS_NO_LARGO[folhas.length]}`;
  return (
    <section aria-label="Próximo foco" data-periodo={periodo} className={`${CARTAO} lagoa-topo @container relative flex min-h-[290px] flex-col overflow-hidden`}>
      <Ceu astroNoFluxo />
      {festa ? <FestaNoTopo /> : null}

      <div className="relative z-2 flex flex-col gap-4 p-5 md:px-9 md:pt-8 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between">
        {/* No cartão estreito o astro fica no canto, e o texto não chega até ele. */}
        <div className="min-w-0 md:pr-16 @min-[48rem]:pr-0">
          <h1 className="truncate text-[clamp(22px,7cqw,32px)] leading-[1.1] font-extrabold">{saudacao}</h1>
          <p className="lagoa-frase mt-1.5">
            <b className="lagoa-destaque font-extrabold">{frase.destaque}</b>
            {frase.resto}
          </p>
        </div>
        {/* No cartão largo o astro ocupa lugar próprio entre o texto e o botão. */}
        <span aria-hidden="true" className="lagoa-astro lagoa-astro-no-fluxo hidden @min-[48rem]:block" />
        <Link to="/casa" search={foco.busca} className={BOTAO}>
          ▶ Começar foco
        </Link>
      </div>

      <div className="relative z-1 mt-auto h-[150px]">
        <Colinas className="absolute inset-x-0 -top-[34px] h-16 w-full" />
        <div aria-hidden="true" className="lagoa-agua absolute inset-x-0 top-[22px] bottom-0" />
        <ol aria-label="Pulos de hoje" className={`absolute inset-0 grid items-center px-2 @min-[48rem]:px-[60px] ${colunas}`}>
          {folhas.map((folha, i) => (
            <li
              key={folha.chave}
              data-feito={folha.feito}
              className={`relative grid min-w-0 place-items-center ${i < primeiraNoCelular || i >= primeiraNoCelular + FOLHAS_NO_CELULAR ? '@max-[40rem]:hidden' : ''}`}
            >
              {i === ondeEsta ? <span aria-hidden="true" className="lagoa-onda" /> : null}
              <VitoriaRegia
                folha={folha.feito ? 'var(--l-folha)' : 'var(--l-folha-aberta)'}
                nervura={folha.feito ? 'var(--l-nervura)' : 'var(--l-nervura-aberta)'}
                contorno={folha.feito ? 'var(--l-contorno)' : 'var(--l-contorno-aberta)'}
                tracejada={!folha.feito}
                className={`lagoa-folha ${i === marcada ? 'lagoa-acesa' : ''}`}
                style={{ animationDelay: `${i * 0.3}s` }}
              />
              {i === ondeEsta ? (
                <span ref={sapo} className="pointer-events-none absolute -top-1.5 z-1 w-[62px]">
                  <SapoRosto className="lagoa-sapinho block w-full" />
                </span>
              ) : null}
              {i === marcada && !movimentoReduzido() ? (
                <span key={pulo?.vez} className="absolute top-[46px] left-1/2">
                  <Faiscas atrasoMs={460} />
                </span>
              ) : null}
              <span className="lagoa-rotulo absolute top-[78px] left-0 line-clamp-2 w-full px-0.5 text-center text-[10px] leading-[1.2] font-black wrap-anywhere @min-[22rem]:text-[11px] @min-[40rem]:text-xs">
                {folha.titulo}
                <span className="sr-only">{folha.feito ? ', feito' : ', por fazer'}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
