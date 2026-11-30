import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { SapoRosto } from '@/mascot';
import { useConsultaDeMidia } from '@/theme';

import { movimentoReduzido } from '@/ui/compra';

import { useApp } from '../app';
import { ID_DOS_HABITOS } from '../hoje/ancoras';

import { cartaoNaTela, type Missao } from './logic';
import { usePrimeirosPulos } from './usePrimeirosPulos';

/** Flutua acima do app e abaixo dos modais; no celular fica logo acima do menu de baixo. */
const CANTO = 'fixed z-[25] bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:right-6 md:bottom-6';
/** Entra subindo, sem animação para quem pediu menos movimento. */
const ENTRADA =
  'transition-[opacity,translate] duration-300 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-none [:root[data-reduzir-movimento=true]_&]:transition-none';
/** A moldura de madeira dos modais, com a sombra dura: se separa dos cartões do app. */
const MOLDURA = 'rounded-[26px] border-4 border-contorno bg-madeira-clara p-2 shadow-[0_12px_0_rgba(59,42,47,0.3)]';
/** A folha de dentro, igual à dos modais. */
const FOLHA = 'rounded-2xl border-4 border-contorno bg-folha text-contorno folha-clara';
const FOCO_VISIVEL = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-contorno';

type ComFilhos = { children: ReactNode };

function Icone({ children }: ComFilhos) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-5 shrink-0">
      {children}
    </svg>
  );
}

type BotaoDoTopoProps = ComFilhos & { rotulo: string; onClick: () => void };

function BotaoDoTopo({ rotulo, onClick, children }: BotaoDoTopoProps) {
  return (
    <button type="button" aria-label={rotulo} onClick={onClick} className={`grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-contorno/10 ${FOCO_VISIVEL}`}>
      <Icone>{children}</Icone>
    </button>
  );
}

type LinhaDaMissaoProps = { missao: Missao; onEscolher?: () => void };

function LinhaDaMissao({ missao, onEscolher }: LinhaDaMissaoProps) {
  const { titulo, para, feita } = missao;
  return (
    <li>
      <Link to={para} onClick={onEscolher} resetScroll={!onEscolher} className={`flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 text-[15px] font-extrabold hover:bg-contorno/5 ${FOCO_VISIVEL}`}>
        <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${feita ? 'border-sapo-borda bg-sapo text-ink-sobre-acao' : 'border-contorno/40'}`}>
          {feita ? (
            <Icone>
              <path d="m6 12 4 4 8-8" />
            </Icone>
          ) : null}
        </span>
        <span className={`min-w-0 flex-1 ${feita ? 'line-through opacity-70' : ''}`}>
          {titulo}
          <span className="sr-only">{feita ? ', feito' : ', por fazer'}</span>
        </span>
        <Icone>
          <path d="m9 6 6 6-6 6" />
        </Icone>
      </Link>
    </li>
  );
}

/** A variável que a casca soma ao fim da rolagem, para nada ficar escondido sob o cartão ou a pílula. */
export const FOLGA_DOS_PULOS = '--folga-dos-pulos';
/** A sombra dura mais a distância até a borda de baixo. */
const SOBRA_DA_FOLGA = 24;
/** A partir daqui o cartão pode nascer aberto sem cobrir a tela. */
const CONSULTA_DO_LARGO = '(min-width: 48rem)';

/** Reserva no documento a altura do que está flutuando; devolve a ref a pôr nele. */
function useFolga() {
  const [elemento, setElemento] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!elemento) return;
    const raiz = document.documentElement.style;
    const medir = () => raiz.setProperty(FOLGA_DOS_PULOS, `${elemento.offsetHeight + SOBRA_DA_FOLGA}px`);
    medir();
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    observador?.observe(elemento);
    return () => {
      observador?.disconnect();
      raiz.removeProperty(FOLGA_DOS_PULOS);
    };
  }, [elemento]);
  return setElemento;
}

/** Quando pedido, espera a seção dos hábitos aparecer no Hoje, rola até ela e põe o foco lá. */
function useIdaAosHabitos(caminho: string) {
  const [indo, setIndo] = useState(false);
  useEffect(() => {
    if (!indo || caminho !== '/') return;
    const chegar = () => {
      const secao = document.getElementById(ID_DOS_HABITOS);
      if (!secao) return false;
      secao.scrollIntoView?.({ block: 'start', behavior: movimentoReduzido() ? 'auto' : 'smooth' });
      secao.focus({ preventScroll: true });
      setIndo(false);
      return true;
    };
    if (chegar()) return;
    const observador = new MutationObserver(() => {
      if (chegar()) observador.disconnect();
    });
    observador.observe(document.body, { childList: true, subtree: true });
    return () => observador.disconnect();
  }, [indo, caminho]);
  return () => setIndo(true);
}

type PrimeirosPulosProps = { caminho: string };

/** O título da tela, que passa a aceitar foco; sem título, o próprio conteúdo. */
function tituloDoConteudo(): HTMLElement | null {
  const alvo = document.querySelector<HTMLElement>('main h1') ?? document.querySelector<HTMLElement>('main');
  if (alvo && !alvo.hasAttribute('tabindex')) alvo.tabIndex = -1;
  return alvo;
}

/** "Primeiros pulos": o cartão flutuante que apresenta o app a quem acabou de chegar. */
export function PrimeirosPulos({ caminho }: PrimeirosPulosProps) {
  const { dados, mudar } = usePrimeirosPulos(caminho);
  const { aviso, evento } = useApp();
  const largo = useConsultaDeMidia(CONSULTA_DO_LARGO);
  /** No celular o cartão só abre pelo toque na pílula, e fecha ao trocar de tela. */
  const [abertoEm, setAbertoEm] = useState<string | null>(null);
  const folga = useFolga();
  const irAosHabitos = useIdaAosHabitos(caminho);
  const pilula = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  /** Para onde levar o foco quando o botão tocado sair da tela. */
  const focoPedido = useRef<'pilula' | 'titulo' | 'conteudo' | null>(null);

  useEffect(() => {
    const pedido = focoPedido.current;
    if (!pedido) return;
    const alvo = pedido === 'conteudo' ? tituloDoConteudo() : pedido === 'pilula' ? pilula.current : titulo.current;
    if (!alvo) return;
    focoPedido.current = null;
    alvo.focus();
  });

  if (abertoEm !== null && abertoEm !== caminho) setAbertoEm(null);

  if (!dados || dados.estado === 'dispensado' || !cartaoNaTela(caminho)) return null;

  const total = dados.missoes.length;
  const feitas = dados.missoes.filter((m) => m.feita).length;

  // Enquanto um aviso ou o sapo da comemoração está na tela, o cartão sai da frente sem perder o espaço.
  const escondido = aviso !== null || evento === 'comemorando' || evento === 'construindo';
  // A faixa do dia completo ocupa o mesmo canto.
  const visibilidade = `[:root:has(.dia-faixa)_&]:[visibility:hidden] ${escondido ? 'invisible' : ''}`;

  const abrir = () => {
    focoPedido.current = 'titulo';
    setAbertoEm(caminho);
    if (dados.estado === 'recolhido') mudar({ estado: 'aberto' });
  };
  const recolher = () => {
    focoPedido.current = 'pilula';
    setAbertoEm(null);
    mudar({ estado: 'recolhido' });
  };

  const marcarHabito = () => {
    setAbertoEm(null);
    mudar({ estado: 'recolhido' });
    irAosHabitos();
  };

  if (dados.estado === 'recolhido' || (!largo && abertoEm !== caminho)) {
    return (
      <section ref={folga} data-pulos aria-label="Primeiros pulos" className={`${CANTO} ${ENTRADA} ${visibilidade} right-4`}>
        <div className="rounded-full border-4 border-contorno bg-madeira-clara p-1 shadow-[0_8px_0_rgba(59,42,47,0.3)]">
          <button
            ref={pilula}
            type="button"
            onClick={abrir}
            className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[3px] border-contorno bg-folha px-4 text-sm font-black text-contorno folha-clara ${FOCO_VISIVEL}`}
          >
            <span aria-hidden="true" className="contents">
              <SapoRosto className="w-7 shrink-0" />
            </span>
            Primeiros pulos · {feitas}/{total}
          </button>
        </div>
      </section>
    );
  }

  const dispensar = () => {
    focoPedido.current = 'conteudo';
    mudar({ estado: 'dispensado' });
  };
  return (
    <section
      ref={folga}
      data-pulos
      aria-label="Primeiros pulos"
      className={`${CANTO} ${ENTRADA} ${MOLDURA} ${visibilidade} inset-x-4 md:left-auto md:w-[400px]`}
    >
      <div className={`${FOLHA} max-h-[calc(100dvh-9rem)] overflow-y-auto p-4 max-[359px]:p-3`}>
      <div className="flex items-center gap-2 max-[359px]:gap-1">
        <span aria-hidden="true" className="contents">
          <SapoRosto className="w-11 shrink-0 max-[359px]:hidden" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 ref={titulo} tabIndex={-1} className={`truncate rounded-sm text-base font-black ${FOCO_VISIVEL}`}>Primeiros pulos</h2>
          <p className="text-xs font-bold text-muted">
            {feitas} de {total}
          </p>
        </div>
        <BotaoDoTopo rotulo="Recolher os primeiros pulos" onClick={recolher}>
          <path d="m6 9 6 6 6-6" />
        </BotaoDoTopo>
        <BotaoDoTopo rotulo="Fechar os primeiros pulos de vez" onClick={dispensar}>
          <path d="M6 6l12 12M18 6 6 18" />
        </BotaoDoTopo>
      </div>
      <div role="progressbar" aria-label="Missões feitas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitas} className="mt-3 h-2.5 overflow-hidden rounded-full border-2 border-contorno bg-line">
        <div className="h-full rounded-full bg-sapo transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(feitas / total) * 100}%` }} />
      </div>
      <ul className="mt-3 grid gap-1">
        {dados.missoes.map((m) => (
          <LinhaDaMissao key={m.id} missao={m} onEscolher={m.id === 'habito' ? marcarHabito : undefined} />
        ))}
      </ul>
      {feitas === total ? (
        <div className="mt-2 flex flex-col items-center gap-2 text-center">
          <p className="text-sm font-black">Você já conhece a lagoa toda!</p>
          <button type="button" onClick={dispensar} className={`min-h-11 cursor-pointer rounded-xl border-2 border-sapo-borda bg-sapo px-6 text-sm font-black text-ink-sobre-acao shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)] ${FOCO_VISIVEL}`}>
            Fechar
          </button>
        </div>
      ) : null}
      </div>
    </section>
  );
}
