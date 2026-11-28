import { useId, useState, type KeyboardEvent } from 'react';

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
 * A grade abre dentro do formulário (empurra o resto), sem ficar cortada pela rolagem do modal.
 */
export function SeletorDeIcone({ icone, onEscolher }: SeletorDeIconeProps) {
  const [aberto, setAberto] = useState(false);
  const idDaGrade = useId();

  const escolher = (emoji: string) => {
    onEscolher(emoji);
    setAberto(false);
  };

  // Esc fecha só a grade, não o diálogo em volta.
  const teclar = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || !aberto) return;
    e.preventDefault();
    e.stopPropagation();
    setAberto(false);
  };

  return (
    <div className="flex flex-col gap-1" onKeyDown={teclar}>
      <span className="font-extrabold">Ícone</span>
      <button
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
        <span className="flex-1 font-bold">{aberto ? 'Escolha um ícone' : 'Trocar ícone'}</span>
        <span aria-hidden="true" className={`text-sm transition-transform ${aberto ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </button>
      {aberto ? (
        <div id={idDaGrade} className="flex max-h-64 flex-col gap-3 overflow-y-auto rounded-sm border-2 border-contorno bg-white p-3">
          {GRUPOS_DE_ICONES.map((grupo) => (
            <div key={grupo.titulo} role="group" aria-label={grupo.titulo}>
              <p className="mb-1.5 text-[11px] font-extrabold tracking-[0.06em] text-contorno/60 uppercase">{grupo.titulo}</p>
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                {grupo.emojis.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={emoji}
                    aria-pressed={emoji === icone}
                    onClick={() => escolher(emoji)}
                    className={`grid aspect-square cursor-pointer place-items-center rounded-xl text-2xl transition-transform hover:scale-110 hover:bg-sapo/20 active:scale-95 ${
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
