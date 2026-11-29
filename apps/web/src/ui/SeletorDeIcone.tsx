import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

/** Emojis prontos para hábitos e metas, por tema. */
export const GRUPOS_DE_ICONES = [
  { titulo: 'Saúde', emojis: ['💧', '🍎', '🥗', '🏃', '🧘', '💪', '🚴', '🏊', '😴', '🦷', '💊', '🚶'] },
  { titulo: 'Mente', emojis: ['📚', '✍️', '🧠', '🎧', '🗣️', '🌍', '🎓', '📝', '🧩', '🙏', '📵', '☕'] },
  { titulo: 'Rotina', emojis: ['🏠', '🧹', '🛏️', '🧺', '🍳', '🛒', '💰', '📅', '⏰', '🌱', '🐶', '🌞'] },
  { titulo: 'Projetos', emojis: ['💼', '💻', '🎯', '🚀', '📈', '🎨', '🎸', '📷', '🎮', '✈️', '🏆', '⭐'] },
] as const;

export type SeletorDeIconeProps = { icone: string; onEscolher: (icone: string) => void };

/**
 * O ícone de hábitos e metas: um botão com o emoji atual que abre uma grade para escolher outro.
 * A grade abre por cima do formulário, como a lista do Período: nada embaixo muda de lugar.
 */
export function SeletorDeIcone({ icone, onEscolher }: SeletorDeIconeProps) {
  const [aberto, setAberto] = useState(false);
  const idDaGrade = useId();
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);

  // Tocar fora da grade fecha, como nas outras listas.
  useEffect(() => {
    if (!aberto) return;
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

  const escolher = (emoji: string) => {
    onEscolher(emoji);
    fechar();
  };

  // Esc fecha só a grade, não o diálogo em volta.
  const teclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !aberto) return;
    e.preventDefault();
    e.stopPropagation();
    fechar();
  };

  return (
    <div ref={caixa} className="relative flex flex-col gap-1" onKeyDown={teclar}>
      <span className="font-extrabold">Ícone</span>
      <button
        ref={botao}
        type="button"
        aria-expanded={aberto}
        aria-controls={idDaGrade}
        aria-label={`Ícone escolhido: ${icone}. ${aberto ? 'Fechar a lista' : 'Trocar o ícone'}`}
        onClick={() => setAberto((a) => !a)}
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
