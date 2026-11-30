import { clone, createRepository, emptyDatabase, type Database } from './repository-core';
import type { FreezeStore } from '../domain/gelo-store';
import type { NoteStore } from '../domain/notes';
import type { Clock, Repository } from '../domain/types';

/** Repositório em memória (testes e fallback). `initial` é copiado. */
export function createMemoryRepository(initial?: Partial<Database>, clock?: Clock): Repository & FreezeStore & NoteStore {
  let db: Database = { ...emptyDatabase(), ...clone(initial ?? {}) };
  return createRepository(
    {
      load: async () => db,
      commit: async (next) => {
        db = next;
      },
    },
    clock,
  );
}
