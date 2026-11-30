import { createMemoryRepository } from '../data/memory-repository';
import { type Note, NOTES, alterarNota, criarNota, firstLine, gravarDiario, providesNotes, searchNotes, sortNotes } from './notes';

const repository = () => {
  const repo = createMemoryRepository();
  if (!providesNotes(repo)) throw new Error('sem notas');
  return repo;
};
const note = (id: string, extra: Partial<Note> = {}): Note => ({ id, kind: 'nota', title: '', body: '', pinned: false, createdAt: 1, updatedAt: 1, ...extra });

describe('notas', () => {
  test('fixadas primeiro, depois as mais recentes', () => {
    const list = [note('a', { updatedAt: 5 }), note('b', { pinned: true }), note('c', { updatedAt: 9 })];
    expect(sortNotes(list).map((n) => n.id)).toEqual(['b', 'c', 'a']);
  });

  test('busca no título e no corpo, sem acento', () => {
    const list = [note('a', { title: 'Revisão' }), note('b', { body: 'lista de COMPRAS' })];
    expect(searchNotes(list, 'revisao').map((n) => n.id)).toEqual(['a']);
    expect(searchNotes(list, 'compras').map((n) => n.id)).toEqual(['b']);
    expect(searchNotes(list, '  ')).toHaveLength(2);
    expect(firstLine('\n  \n oi \nfim')).toBe('oi');
  });

  test('o diário só existe com texto, um por dia', async () => {
    const repo = repository();
    await gravarDiario(repo, '2026-11-29', '  ', 1);
    expect(await repo.listNotes()).toEqual([]);
    await gravarDiario(repo, '2026-11-29', 'o', 2);
    await gravarDiario(repo, '2026-11-29', 'oi', 3);
    expect(await repo.listNotes()).toMatchObject([{ body: 'oi', createdAt: 2, updatedAt: 3 }]);
    await gravarDiario(repo, '2026-11-29', '', 4);
    expect(await repo.listNotes()).toEqual([]);
  });

  test('alterar respeita limites, não recria e fixar não muda o updatedAt', async () => {
    const repo = repository();
    const created = await criarNota(repo, 1);
    expect(await alterarNota(repo, created.id, { title: 'x'.repeat(NOTES.titleMaxChars + 1) }, 2)).toMatchObject({ ok: false });
    expect(await alterarNota(repo, created.id, { pinned: true }, 3)).toMatchObject({ value: { pinned: true, updatedAt: 1 } });
    await repo.deleteNote(created.id);
    expect(await alterarNota(repo, created.id, { body: 'x' }, 4)).toMatchObject({ ok: false });
    expect(await repo.listNotes()).toEqual([]);
  });
});
