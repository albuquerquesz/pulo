import { NOTES } from '@pulo/core/domain/notes';
import { type TestDatabase, createTestDatabase } from '@pulo/db/testing';
import { type TestUser, TEST_NOW, createHarness } from '../testing';

let database: TestDatabase;
let h: ReturnType<typeof createHarness>;

beforeAll(async () => {
  database = await createTestDatabase();
  h = createHarness(database);
});
afterAll(async () => {
  await database.close();
});

const uuid = () => crypto.randomUUID();
const note = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: 'nota', title: 'Ideias', body: 'uma', pinned: false, createdAt: 10, updatedAt: 10, ...extra });
const diary = (date: string, extra: Record<string, unknown> = {}) => note(uuid(), { kind: 'diario', date, title: '', ...extra });
const list = async (user: TestUser, query = '') => (await (await user.call('GET', `/api/notes${query}`)).json()).notes;

describe('/api/notes', () => {
  it('exige sessão', async () => {
    const id = uuid();
    const calls = [
      ['GET', '/api/notes'],
      ['PUT', `/api/notes/${id}`],
      ['PUT', '/api/notes/diario/2026-11-16'],
      ['DELETE', `/api/notes/${id}`],
    ] as const;
    for (const [method, path] of calls) expect((await h.app.request(path, { method })).status, path).toBe(401);
  });

  it('cria, atualiza mantendo o createdAt, filtra e apaga', async () => {
    const me = await h.newUser();
    const id = uuid();
    expect(await (await me.call('PUT', `/api/notes/${id}`, note(id))).json()).toEqual({ note: note(id) });
    await me.call('PUT', `/api/notes/${id}`, note(id, { body: 'duas', pinned: true, createdAt: 77, updatedAt: 80 }));
    const stored = note(id, { body: 'duas', pinned: true, updatedAt: 80 });
    expect(await list(me)).toEqual([stored]);
    expect((await (await me.call('GET', '/api/sync?from=2026-11-01&to=2026-11-30')).json()).notes).toEqual([stored]);
    expect(await list(me, '?kind=diario')).toEqual([]);
    expect(await (await me.call('DELETE', `/api/notes/${id}`)).json()).toEqual({ deleted: 1 });
    expect(await list(me)).toEqual([]);
  });

  it('um diário por dia: a segunda gravação mantém o id da primeira', async () => {
    const me = await h.newUser();
    const first = diary('2026-11-10', { body: 'a' });
    await me.call('PUT', '/api/notes/diario/2026-11-10', first);
    const res = await me.call('PUT', '/api/notes/diario/2026-11-10', diary('2026-11-10', { body: 'b', createdAt: 50, updatedAt: 60 }));
    const stored = { ...first, body: 'b', updatedAt: 60 };
    expect(await res.json()).toEqual({ note: stored });
    await me.call('PUT', '/api/notes/diario/2026-11-12', diary('2026-11-12'));
    expect(await list(me, '?kind=diario&from=2026-11-09&to=2026-11-11')).toEqual([stored]);
    expect(await list(me)).toHaveLength(2);
    // Pela rota das notas livres, o id do diário é recusado.
    expect((await me.call('PUT', `/api/notes/${first.id}`, note(first.id))).status).toBe(409);
  });

  it('recusa diário vazio, no futuro ou divergente, e textos grandes demais', async () => {
    const me = await h.newUser();
    const id = uuid();
    const bad: [string, unknown][] = [
      ['/api/notes/diario/2026-11-10', diary('2026-11-10', { body: '  \n' })],
      ['/api/notes/diario/2099-01-01', diary('2099-01-01')],
      ['/api/notes/diario/2026-11-11', diary('2026-11-10')],
      [`/api/notes/${id}`, note(uuid())],
      [`/api/notes/${id}`, note(id, { title: 'x'.repeat(NOTES.titleMaxChars + 1) })],
      [`/api/notes/${id}`, note(id, { body: 'x'.repeat(NOTES.bodyMaxChars + 1) })],
      [`/api/notes/${id}`, note(id, { date: '2026-11-10', kind: 'diario' })],
      [`/api/notes/${id}`, note(id, { updatedAt: TEST_NOW + 3_600_000 })],
    ];
    for (const [path, body] of bad) expect((await me.call('PUT', path, body)).status, path).toBe(400);
    expect(await list(me)).toEqual([]);
  });

  it('ninguém lê, muda ou apaga a nota de outra pessoa', async () => {
    const me = await h.newUser();
    const other = await h.newUser();
    const id = uuid();
    await me.call('PUT', `/api/notes/${id}`, note(id));
    const page = diary('2026-11-10');
    await me.call('PUT', '/api/notes/diario/2026-11-10', page);
    expect(await list(other)).toEqual([]);
    expect((await other.call('PUT', `/api/notes/${id}`, note(id, { body: 'x' }))).status).toBe(404);
    expect((await other.call('PUT', '/api/notes/diario/2026-11-10', page)).status).toBe(409);
    expect(await (await other.call('DELETE', `/api/notes/${id}`)).json()).toEqual({ deleted: 0 });
    expect(await list(me)).toEqual(expect.arrayContaining([note(id), page]));
  });
});
