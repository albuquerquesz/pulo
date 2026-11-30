import { newId } from './ids';
import { type Result, fail, ok } from './result';
import type { DateKey, EntityId, Repository } from './types';

export const NOTES = {
  titleMaxChars: 120,
  bodyMaxChars: 20_000,
  /** Dias na faixa do diário. */
  stripDays: 7,
  /** Pausa na digitação antes de gravar. */
  autosaveMs: 600,
} as const;

export type NoteKind = 'diario' | 'nota';

export interface Note {
  id: EntityId;
  kind: NoteKind;
  /** Só no diário: uma nota por dia. */
  date?: DateKey;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface NoteFilter {
  kind?: NoteKind;
  /** Intervalo de datas (só o diário tem data: com ele, notas livres ficam de fora). */
  from?: DateKey;
  to?: DateKey;
}

/** O que um repositório com notas oferece além do `Repository`. */
export interface NoteStore {
  listNotes(filter?: NoteFilter): Promise<Note[]>;
  /** No diário, a data é a chave: a primeira gravação fixa o `id` e o `createdAt`. */
  saveNote(note: Note): Promise<void>;
  deleteNote(id: EntityId): Promise<void>;
}

export function providesNotes(repo: Repository): repo is Repository & NoteStore {
  return 'listNotes' in repo && typeof repo.listNotes === 'function';
}

export function matchesNoteFilter(note: Note, { kind, from, to }: NoteFilter = {}): boolean {
  if (kind !== undefined && note.kind !== kind) return false;
  if (from !== undefined && (note.date === undefined || note.date < from)) return false;
  return to === undefined || (note.date !== undefined && note.date <= to);
}

/** Fixadas primeiro; depois, a mexida mais recentemente. */
export function sortNotes(notes: readonly Note[]): Note[] {
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt || (a.id < b.id ? -1 : 1));
}

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');

/** Busca no título e no corpo, sem ligar para acentos e maiúsculas. */
export function searchNotes(notes: readonly Note[], query: string): Note[] {
  const wanted = semAcento(query.trim());
  return notes.filter((note) => semAcento(`${note.title}\n${note.body}`).includes(wanted));
}

export function firstLine(body: string): string {
  return body.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
}

// ---------- Casos de uso ----------

export type NoteErrorCode = 'texto_longo' | 'nota_inexistente';

const textoLongo = () =>
  fail<NoteErrorCode>('texto_longo', `Use até ${NOTES.titleMaxChars} letras no título e ${NOTES.bodyMaxChars} no texto.`);

const fits = (title: string, body: string) => title.length <= NOTES.titleMaxChars && body.length <= NOTES.bodyMaxChars;

export async function criarNota(repo: NoteStore, now: number): Promise<Note> {
  const note: Note = { id: newId(now, 'nota'), kind: 'nota', title: '', body: '', pinned: false, createdAt: now, updatedAt: now };
  await repo.saveNote(note);
  return note;
}

export type NoteChanges = Partial<Pick<Note, 'title' | 'body' | 'pinned'>>;

/** Nunca recria uma nota apagada. Fixar não muda o `updatedAt`. */
export async function alterarNota(repo: NoteStore, id: EntityId, changes: NoteChanges, now: number): Promise<Result<Note, NoteErrorCode>> {
  const note = (await repo.listNotes({ kind: 'nota' })).find((item) => item.id === id);
  if (!note) return fail<NoteErrorCode>('nota_inexistente', 'Essa nota não existe mais.');
  const next = { ...note, ...changes };
  if (!fits(next.title, next.body)) return textoLongo();
  if (next.title !== note.title || next.body !== note.body) next.updatedAt = now;
  await repo.saveNote(next);
  return ok(next);
}

/** Grava o diário de um dia. Texto em branco nunca vira linha: apaga a que existir. */
export async function gravarDiario(repo: NoteStore, date: DateKey, body: string, now: number): Promise<Result<Note | null, NoteErrorCode>> {
  if (!fits('', body)) return textoLongo();
  const existing = (await repo.listNotes({ kind: 'diario', from: date, to: date }))[0];
  if (!body.trim()) {
    if (existing) await repo.deleteNote(existing.id);
    return ok(null);
  }
  const note: Note = existing
    ? { ...existing, body, updatedAt: now }
    : { id: newId(now, 'diario'), kind: 'diario', date, title: '', body, pinned: false, createdAt: now, updatedAt: now };
  await repo.saveNote(note);
  return ok(note);
}
