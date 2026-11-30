import { firstLine, type Note } from '@pulo/core/domain/notes';
import type { DateKey, EntityId } from '@pulo/core/domain/types';

import { CARTAO } from '../hoje/estilos';
import { dataRelativa } from './logic';
import { IconeDeTraco } from './Pecas';

type ListaDeNotasProps = {
  /** Já filtradas e na ordem de mostrar. */
  notas: readonly Note[];
  aberta: EntityId | null;
  hoje: DateKey;
  fuso: string;
  onAbrir: (id: EntityId) => void;
};

export function ListaDeNotas({ notas, aberta, hoje, fuso, onAbrir }: ListaDeNotasProps) {
  if (notas.length === 0) return <p className="px-1 text-muted">Nada encontrado.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {notas.map((nota) => {
        const sel = nota.id === aberta;
        return (
          <li key={nota.id}>
            <button
              type="button"
              aria-pressed={sel}
              onClick={() => onAbrir(nota.id)}
              className={`${CARTAO} flex min-h-16 w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left ${sel ? 'border-sapo' : 'hover:border-sapo/50'}`}
            >
              <span className="flex w-full items-center gap-2">
                <b className="min-w-0 flex-1 truncate">{nota.title.trim() || 'Sem título'}</b>
                {nota.pinned ? (
                  <span role="img" aria-label="Fixada" className="text-muted">
                    <IconeDeTraco d="M9 3h6l-1 6 4 4H6l4-4-1-6M12 13v8" />
                  </span>
                ) : null}
              </span>
              <span className="w-full truncate text-sm text-muted">{firstLine(nota.body)}</span>
              <span className="text-[13px] text-muted">{dataRelativa(nota.updatedAt, hoje, fuso)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
