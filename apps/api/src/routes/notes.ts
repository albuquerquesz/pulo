import { dateParamSchema, diaryNoteSchema, freeNoteSchema, idParamSchema, noteQuerySchema } from '@pulo/core/api/schemas';
import { dateKeyOf } from '@pulo/core/domain/day';
import { dateKeyToDate, noteMapper } from '@pulo/db';
import { Hono } from 'hono';
import { ApiError, type AppEnv, CLOCK_SKEW_MS, type Client, type RouteDeps, assertNotInFuture, jsonBody, pathParams, queryParams, requireMatch, requireSession } from '../http';
import { noteSelect } from '../selects';

const semNota = () => new ApiError(404, 'nao_encontrado', 'Essa nota não existe.');

/** Uma escrita de nota por pessoa de cada vez: dois primeiros `PUT` do mesmo dia não criam duas páginas. */
const travarNotas = (client: Client, userId: string) =>
  client.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`notas:${userId}`}, 0))`;

/** Notas livres e diário: `/api/notes`. */
export function noteRoutes({ auth, db, now }: RouteDeps) {
  return new Hono<AppEnv>()
    .use(requireSession(auth))
    .get('/', queryParams(noteQuerySchema), async (c) => {
      const { kind, from, to } = c.req.valid('query');
      const date = {
        ...(from === undefined ? {} : { gte: dateKeyToDate(from) }),
        ...(to === undefined ? {} : { lte: dateKeyToDate(to) }),
      };
      const notes = await db.note.findMany({
        where: { userId: c.var.user.id, kind, ...(from === undefined && to === undefined ? {} : { date }) },
        select: noteSelect,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      return c.json({ notes: notes.map(noteMapper.toDomain) });
    })
    .put('/diario/:date', pathParams(dateParamSchema), jsonBody(diaryNoteSchema), async (c) => {
      const note = c.req.valid('json');
      const { date } = c.req.valid('param');
      requireMatch(date, note.date, 'id_divergente');
      const serverNow = now();
      assertNotInFuture(note.createdAt, serverNow, 'createdAt');
      assertNotInFuture(note.updatedAt, serverNow, 'updatedAt');
      const { id: userId, metadata } = c.var.user;
      if (date > dateKeyOf(serverNow + CLOCK_SKEW_MS, metadata.timezone)) {
        throw new ApiError(400, 'horario_no_futuro', 'date está no futuro.');
      }

      const saved = await db.$transaction(async (tx) => {
        await travarNotas(tx, userId);
        const where = { userId_date: { userId, date: dateKeyToDate(date) } };
        const { title, body, pinned, updatedAt } = noteMapper.fromDomain(userId, note);
        // O `id` e o instante da criação são os da primeira gravação.
        return tx.note.upsert({ where, create: noteMapper.fromDomain(userId, note), update: { title, body, pinned, updatedAt }, select: noteSelect });
      });
      return c.json({ note: noteMapper.toDomain(saved) });
    })
    .put('/:id', pathParams(idParamSchema), jsonBody(freeNoteSchema), async (c) => {
      const note = c.req.valid('json');
      requireMatch(c.req.valid('param').id, note.id, 'id_divergente');
      const serverNow = now();
      assertNotInFuture(note.createdAt, serverNow, 'createdAt');
      assertNotInFuture(note.updatedAt, serverNow, 'updatedAt');
      const userId = c.var.user.id;

      const saved = await db.$transaction(async (tx) => {
        await travarNotas(tx, userId);
        // Pela chave só: nota de outra pessoa responde 404 e nada é gravado.
        const row = await tx.note.findUnique({ where: { id: note.id }, select: { userId: true, kind: true } });
        if (row && row.userId !== userId) throw semNota();
        if (row && row.kind !== 'nota') throw new ApiError(409, 'conflito_de_id', 'Esse identificador é de uma página do diário.');
        const data = noteMapper.fromDomain(userId, note);
        if (!row) return tx.note.create({ data, select: noteSelect });
        const { title, body, pinned, updatedAt } = data;
        return tx.note.update({ where: { id: note.id, userId }, data: { title, body, pinned, updatedAt }, select: noteSelect });
      });
      return c.json({ note: noteMapper.toDomain(saved) });
    })
    .delete('/:id', pathParams(idParamSchema), async (c) => {
      const { count } = await db.note.deleteMany({ where: { id: c.req.valid('param').id, userId: c.var.user.id } });
      return c.json({ deleted: count });
    });
}
