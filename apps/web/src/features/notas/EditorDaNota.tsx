import { useState } from 'react';

import { type Note, type NoteChanges, NOTES } from '@pulo/core/domain/notes';
import { MenuDeAcoes } from '@/ui';

import { CARTAO } from '../hoje/estilos';
import { BOTAO_QUADRADO, TEXTO_LIVRE } from './estilos';
import { AvisoDeGravacao, IconeDeTraco } from './Pecas';
import { useAutoGravacao } from './useAutoGravacao';

type EditorDaNotaProps = {
  nota: Note;
  onVoltar: () => void;
  onGravar: (mudancas: NoteChanges) => Promise<boolean>;
  /** Pede a confirmação; com o "sim", chama `descartar` antes de apagar. */
  onExcluir: (descartar: () => void) => void;
};

/** Título e texto de uma nota livre. No celular cobre a lista; a partir de lg fica ao lado dela. */
export function EditorDaNota({ nota, onVoltar, onGravar, onExcluir }: EditorDaNotaProps) {
  const [texto, setTexto] = useState({ title: nota.title, body: nota.body });
  const { estado, digitar, agora, descartar } = useAutoGravacao(onGravar);
  const mudar = (mudanca: Partial<typeof texto>) => {
    const novo = { ...texto, ...mudanca };
    setTexto(novo);
    digitar(novo);
  };

  return (
    <section
      aria-label="Nota aberta"
      className="flex min-w-0 flex-col gap-3 max-lg:fixed max-lg:inset-0 max-lg:z-30 max-lg:overflow-y-auto max-lg:bg-bg max-lg:px-4 max-lg:pt-[max(1rem,env(safe-area-inset-top))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-label="Voltar para a lista" onClick={onVoltar} className={`${BOTAO_QUADRADO} lg:invisible`}>
          <IconeDeTraco d="m15 6-6 6 6 6" />
        </button>
        <MenuDeAcoes
          rotulo="Ações da nota"
          acoes={[
            {
              rotulo: nota.pinned ? 'Desafixar' : 'Fixar',
              icone: <IconeDeTraco d="M9 3h6l-1 6 4 4H6l4-4-1-6M12 13v8" />,
              onEscolher: () => void onGravar({ pinned: !nota.pinned }),
            },
            {
              rotulo: 'Excluir',
              icone: <IconeDeTraco d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
              onEscolher: () => onExcluir(descartar),
            },
          ]}
        />
      </div>
      <div className={`${CARTAO} flex flex-1 flex-col gap-2 p-4 md:p-6`}>
        <input
          aria-label="Título da nota"
          placeholder="Sem título"
          maxLength={NOTES.titleMaxChars}
          value={texto.title}
          onChange={(e) => mudar({ title: e.target.value })}
          onBlur={agora}
          className={`${TEXTO_LIVRE} min-h-11 text-2xl font-extrabold`}
        />
        <textarea
          aria-label="Texto da nota"
          placeholder="Escreva aqui"
          maxLength={NOTES.bodyMaxChars}
          value={texto.body}
          onChange={(e) => mudar({ body: e.target.value })}
          onBlur={agora}
          className={`${TEXTO_LIVRE} min-h-[50dvh] flex-1`}
        />
        <AvisoDeGravacao estado={estado} />
      </div>
    </section>
  );
}
