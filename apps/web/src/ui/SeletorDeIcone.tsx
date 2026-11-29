import { useEffect, useId, useRef, useState, type KeyboardEvent as TeclaDoReact } from 'react';

/** Emojis prontos para hábitos e metas, por tema. */
export const GRUPOS_DE_ICONES = [
  { titulo: 'Saúde', emojis: ['💧', '🍎', '🥗', '🏃', '🧘', '💪', '🚴', '🏊', '😴', '🦷', '💊', '🚶'] },
  { titulo: 'Mente', emojis: ['📚', '✍️', '🧠', '🎧', '🗣️', '🌍', '🎓', '📝', '🧩', '🙏', '📵', '☕'] },
  { titulo: 'Rotina', emojis: ['🏠', '🧹', '🛏️', '🧺', '🍳', '🛒', '💰', '📅', '⏰', '🌱', '🐶', '🌞'] },
  { titulo: 'Projetos', emojis: ['💼', '💻', '🎯', '🚀', '📈', '🎨', '🎸', '📷', '🎮', '✈️', '🏆', '⭐'] },
] as const;

const EMOJIS: readonly string[] = GRUPOS_DE_ICONES.flatMap((g) => g.emojis);

/** As linhas da grade como estão na tela: cada grupo quebra em quantas couberem. */
function linhasDaGrade(grade: Element): HTMLButtonElement[][] {
  return [...grade.querySelectorAll('[role="group"]')].flatMap((grupo) => {
    const linhas = new Map<number, HTMLButtonElement[]>();
    for (const botao of grupo.querySelectorAll('button')) linhas.set(botao.offsetTop, [...(linhas.get(botao.offsetTop) ?? []), botao]);
    return [...linhas.values()];
  });
}

/** Para onde a tecla leva dentro da grade; `undefined` se ela não anda. */
function destinoNaGrade(grade: Element, atual: Element, tecla: string): HTMLButtonElement | undefined {
  const linhas = linhasDaGrade(grade);
  const todos = linhas.flat();
  const indice = todos.findIndex((botao) => botao === atual);
  if (indice < 0) return undefined;
  if (tecla === 'Home') return todos[0];
  if (tecla === 'End') return todos.at(-1);
  if (tecla === 'ArrowRight') return todos[indice + 1];
  if (tecla === 'ArrowLeft') return todos[indice - 1];
  if (tecla !== 'ArrowDown' && tecla !== 'ArrowUp') return undefined;
  const linha = linhas.findIndex((l) => l.some((botao) => botao === atual));
  const coluna = linhas[linha]?.findIndex((botao) => botao === atual) ?? 0;
  const vizinha = linhas[linha + (tecla === 'ArrowDown' ? 1 : -1)];
  return vizinha?.[Math.min(coluna, vizinha.length - 1)];
}

export type SeletorDeIconeProps = { icone: string; onEscolher: (icone: string) => void };

/**
 * O ícone de hábitos e metas: um botão com o emoji atual que abre uma grade para escolher outro.
 * A grade abre por cima do formulário, como a lista do Período: nada embaixo muda de lugar.
 */
export function SeletorDeIcone({ icone, onEscolher }: SeletorDeIconeProps) {
  const [aberto, setAberto] = useState(false);
  /** O único emoji da grade que o Tab alcança. */
  const [ativo, setAtivo] = useState(icone);
  const noTab = EMOJIS.includes(ativo) ? ativo : EMOJIS[0];
  const idDaGrade = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  // Tocar fora da grade fecha, como nas outras listas. Esc fecha só a grade, não o diálogo em volta,
  // mesmo com o foco fora dela (um toque num vão deixa o foco no diálogo).
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (e.target instanceof Node && !caixa.current?.contains(e.target)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setAberto(false);
      botao.current?.focus();
    };
    document.addEventListener('pointerdown', fora);
    // Na captura, antes de o diálogo em volta ouvir a tecla.
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', fora);
      window.removeEventListener('keydown', esc, true);
    };
  }, [aberto]);

  const fechar = () => {
    setAberto(false);
    botao.current?.focus();
  };

  const escolher = (emoji: string) => {
    onEscolher(emoji);
    fechar();
  };

  const andar = (e: TeclaDoReact<HTMLDivElement>) => {
    if (!(e.target instanceof Element)) return;
    const destino = destinoNaGrade(e.currentTarget, e.target, e.key);
    if (!destino && !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    destino?.focus();
  };

  return (
    <div ref={caixa} className="relative flex flex-col gap-1">
      <span className="font-extrabold">Ícone</span>
      <button
        ref={botao}
        type="button"
        aria-expanded={aberto}
        aria-controls={idDaGrade}
        aria-label={`Ícone escolhido: ${icone}. ${aberto ? 'Fechar a lista' : 'Trocar o ícone'}`}
        onClick={() => {
          setAtivo(icone);
          setAberto((a) => !a);
        }}
        className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-sm border-2 border-contorno bg-white px-2 text-left text-base text-contorno"
      >
        <span aria-hidden="true" className="grid size-9 place-items-center rounded-lg bg-sapo/25 text-[22px]">
          {icone}
        </span>
        <svg viewBox="0 0 20 20" aria-hidden="true" className={`ml-auto size-4 shrink-0 text-muted transition-transform duration-200 ${aberto ? 'rotate-180' : ''}`}>
          <path d="M5 7.5 L10 12.5 L15 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {aberto ? (
        <div
          id={idDaGrade}
          onKeyDown={andar}
          className="absolute inset-x-0 top-full z-30 mt-1 flex max-h-64 flex-col gap-3 overflow-y-auto rounded-sm border-2 border-contorno bg-white p-3 shadow-[0_10px_28px_rgba(31,42,36,0.18)]"
        >
          {GRUPOS_DE_ICONES.map((grupo) => (
            <div key={grupo.titulo} role="group" aria-label={grupo.titulo}>
              <p className="mb-1.5 text-[11px] font-extrabold tracking-[0.06em] text-contorno/60 uppercase">{grupo.titulo}</p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5">
                {grupo.emojis.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={emoji}
                    aria-pressed={emoji === icone}
                    tabIndex={emoji === noTab ? 0 : -1}
                    onFocus={() => setAtivo(emoji)}
                    onClick={() => escolher(emoji)}
                    className={`grid aspect-square min-h-11 cursor-pointer place-items-center rounded-xl text-2xl transition-transform hover:scale-110 hover:bg-sapo/20 active:scale-95 ${
                      emoji === icone ? 'bg-sapo/40 ring-2 ring-contorno' : ''
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
