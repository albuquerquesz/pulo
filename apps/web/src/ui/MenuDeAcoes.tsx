import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react';

export type AcaoDoMenu = { rotulo: string; icone: ReactNode; onEscolher: () => void };

export type MenuDeAcoesProps = { rotulo: string; acoes: readonly AcaoDoMenu[] };

/**
 * O botão de três pontos que abre as ações de um item, cada uma com o ícone à esquerda.
 * Fecha ao escolher, ao tocar fora, quando o foco sai ou no Esc (sem fechar o diálogo em volta). As setas andam entre as opções.
 */
export function MenuDeAcoes({ rotulo, acoes }: MenuDeAcoesProps) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    caixa.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const fora = (e: PointerEvent) => {
      if (e.target instanceof Node && !caixa.current?.contains(e.target)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  const fechar = () => {
    setAberto(false);
    botao.current?.focus();
  };

  // Sem destino, não fecha: no Safari o toque numa opção tira o foco sem levar a lugar nenhum.
  const sair = (e: FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setAberto(false);
  };

  const teclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!aberto) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      fechar();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const itens = [...(caixa.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const atual = itens.findIndex((item) => item === document.activeElement);
    const proximo = e.key === 'ArrowDown' ? (atual + 1) % itens.length : (atual - 1 + itens.length) % itens.length;
    itens[proximo]?.focus();
  };

  return (
    <div ref={caixa} className="relative" onKeyDown={teclar} onBlur={sair}>
      <button
        ref={botao}
        type="button"
        aria-label={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((a) => !a)}
        className="grid size-[44px] cursor-pointer place-items-center rounded-md border-[1.5px] border-line bg-surface text-ink hover:border-muted/50"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="currentColor">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {aberto ? (
        <div
          id={id}
          role="menu"
          aria-label={rotulo}
          className="absolute top-full right-0 z-30 mt-1.5 flex min-w-48 flex-col rounded-md border border-line bg-surface p-1.5 shadow-[0_10px_28px_rgba(31,42,36,0.16)]"
        >
          {acoes.map((acao) => (
            <button
              key={acao.rotulo}
              type="button"
              role="menuitem"
              onClick={() => {
                // O foco volta antes da ação: um diálogo que ela abra devolve o foco para cá.
                fechar();
                acao.onEscolher();
              }}
              className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2 text-left font-extrabold whitespace-nowrap text-ink outline-none hover:bg-bg focus-visible:bg-bg"
            >
              <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center text-muted">
                {acao.icone}
              </span>
              {acao.rotulo}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
