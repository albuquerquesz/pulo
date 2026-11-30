import { useRef, useState, type ReactNode } from 'react';

import type { TaskStatus } from '@pulo/core/domain/types';

import { IconeMais } from '@/ui';
import { useFocoAdiado } from '@/ui/useFocoAdiado';

import { CampoNovo } from './CampoNovo';
import { cartaoAbaixo, type Coluna } from './logic';

const PONTO: Record<TaskStatus, string> = {
  ideias: 'bg-muted',
  afazer: 'bg-sol',
  fazendo: 'bg-agua',
  feito: 'bg-sapo',
};

type ColunaProps = {
  coluna: Coluna;
  onNova: (titulo: string) => Promise<boolean>;
  /** Já abre com o campo de tarefa nova. */
  abrirCampo?: boolean;
  /** Soltaram um cartão aqui, antes de `antesDe` (ou no fim). */
  onSoltar: (antesDe: string | undefined) => void;
  children: ReactNode;
};

export function ColunaDoQuadro({ coluna, onNova, abrirCampo = false, onSoltar, children }: ColunaProps) {
  const [alvo, setAlvo] = useState(false);
  const [escrevendo, setEscrevendo] = useState(abrirCampo);
  const adicionar = useRef<HTMLButtonElement>(null);
  const focarDepois = useFocoAdiado();
  return (
    <section
      aria-label={coluna.nome}
      onDragOver={(e) => {
        e.preventDefault();
        setAlvo(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setAlvo(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setAlvo(false);
        const cartoes = [...e.currentTarget.querySelectorAll('[data-tarefa]')].map((el) => {
          const caixa = el.getBoundingClientRect();
          return { id: el.getAttribute('data-tarefa') ?? '', meio: caixa.top + caixa.height / 2 };
        });
        onSoltar(cartaoAbaixo(cartoes, e.clientY));
      }}
      className={`group @container/coluna flex min-w-0 flex-col gap-2.5 rounded-md border p-3.5 transition-colors duration-150 *:shrink-0 lg:min-h-[300px] lg:max-xl:p-2 md:max-lg:min-h-0 md:max-lg:overflow-y-auto ${
        alvo ? 'border-sapo bg-[color-mix(in_srgb,var(--pulo-sapo)_10%,var(--pulo-surface))]' : 'border-line bg-surface/55'
      }`}
    >
      <div className="flex items-center gap-2 px-1 pt-0.5 pb-1.5 @max-[11.5rem]/coluna:gap-1 @max-[11.5rem]/coluna:px-0">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${PONTO[coluna.status]}`} />
        <h2 className="min-w-0 truncate text-[15px] font-extrabold @max-[11.5rem]/coluna:text-[13px]">{coluna.nome}</h2>
        <span className="shrink-0 rounded-full bg-line/70 px-[9px] py-px text-xs font-extrabold text-muted @max-[11.5rem]/coluna:px-1.5">{coluna.tarefas.length}</span>
        <button
          type="button"
          onClick={() => setEscrevendo(true)}
          aria-label={`Adicionar tarefa em ${coluna.nome}`}
          title="Adicionar tarefa"
          className="-my-2.5 ml-auto grid size-[44px] shrink-0 @max-[11.5rem]/coluna:w-8 cursor-pointer place-items-center rounded-[9px] text-base font-extrabold text-muted transition-opacity duration-150 hover:bg-sapo/16 hover:text-ink focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
        >
          <IconeMais />
        </button>
      </div>
      {children}
      {escrevendo ? (
        <div className="mt-auto">
          <CampoNovo rotulo={`Nova tarefa em ${coluna.nome}`} placeholder="Nome da tarefa e Enter" onSalvar={onNova} onFechar={(peloEsc) => {
              if (peloEsc) focarDepois(() => adicionar.current);
              setEscrevendo(false);
            }}
          />
        </div>
      ) : (
        <button
          ref={adicionar}
          type="button"
          onClick={() => setEscrevendo(true)}
          className="mt-auto flex cursor-pointer items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-dashed border-line p-2.5 font-extrabold text-muted hover:border-sapo hover:text-ink"
        >
          <IconeMais />
          Adicionar
        </button>
      )}
    </section>
  );
}
