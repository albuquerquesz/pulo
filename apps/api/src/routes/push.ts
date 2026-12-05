import { pushEndpointQuerySchema, pushSubscribeBodySchema } from '@pulo/core/api/push';
import { idParamSchema } from '@pulo/core/api/schemas';
import { PUSH } from '@pulo/core/config/push';
import { Prisma } from '@pulo/db';
import { Hono } from 'hono';
import { ApiError, type AppEnv, type RouteDeps, jsonBody, pathParams, queryParams, requireSession } from '../http';

const deviceSelect = { id: true, userAgent: true, createdAt: true, lastSeenAt: true } as const;
type DeviceRow = { id: string; userAgent: string | null; createdAt: Date; lastSeenAt: Date };
const toDevice = (row: DeviceRow) => ({
  id: row.id,
  userAgent: row.userAgent,
  createdAt: row.createdAt.getTime(),
  lastSeenAt: row.lastSeenAt.getTime(),
});

const naoConfigurado = () => new ApiError(503, 'push_nao_configurado', 'Os avisos ainda não estão ligados neste servidor.');

/**
 * Avisos por push: `/api/push`. O app pede a chave pública, inscreve o aparelho e pode listar e remover os seus.
 * O endereço e as chaves da inscrição nunca saem da API (a lista mostra só um rótulo do aparelho).
 */
export function pushRoutes({ auth, db, now, push }: RouteDeps) {
  return new Hono<AppEnv>()
    .use(requireSession(auth))
    .get('/config', (c) => {
      if (!push) throw naoConfigurado();
      return c.json({ publicKey: push.publicKey });
    })
    .get('/subscriptions', async (c) => {
      const rows = await db.pushSubscription.findMany({
        where: { userId: c.var.user.id, status: 'ativa' },
        select: deviceSelect,
        orderBy: { lastSeenAt: 'desc' },
      });
      return c.json({ devices: rows.map(toDevice) });
    })
    .post('/subscriptions', jsonBody(pushSubscribeBodySchema), async (c) => {
      if (!push) throw naoConfigurado();
      const userId = c.var.user.id;
      const { endpoint, keys } = c.req.valid('json');
      const userAgent = (c.req.header('user-agent') ?? '').slice(0, PUSH.userAgentMaxChars) || null;
      const at = new Date(now());
      const row = await db.$transaction(
        async (tx) => {
          // O mesmo aparelho voltando não gasta vaga; um aparelho novo, sim.
          const existente = await tx.pushSubscription.findUnique({ where: { endpoint }, select: { userId: true, status: true } });
          const jaContava = existente?.userId === userId && existente.status === 'ativa';
          if (!jaContava && (await tx.pushSubscription.count({ where: { userId, status: 'ativa' } })) >= PUSH.maxDevices) {
            throw new ApiError(409, 'limite_de_dispositivos', `Dá para ligar os avisos em até ${PUSH.maxDevices} aparelhos.`);
          }
          // O endereço é único: se a inscrição era de outra conta (aparelho compartilhado), passa a ser desta.
          const dados = { userId, p256dh: keys.p256dh, auth: keys.auth, userAgent, status: 'ativa' as const, failureCount: 0, lastSeenAt: at };
          const saved = await tx.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...dados, createdAt: at }, update: dados, select: deviceSelect });
          await tx.pushPreference.upsert({ where: { userId }, create: { userId }, update: {} });
          return saved;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return c.json({ device: toDevice(row) });
    })
    .delete('/subscriptions', queryParams(pushEndpointQuerySchema), async (c) => {
      const { count } = await db.pushSubscription.deleteMany({ where: { userId: c.var.user.id, endpoint: c.req.valid('query').endpoint } });
      return c.json({ deleted: count });
    })
    .delete('/subscriptions/:id', pathParams(idParamSchema), async (c) => {
      const { count } = await db.pushSubscription.deleteMany({ where: { userId: c.var.user.id, id: c.req.valid('param').id } });
      return c.json({ deleted: count });
    });
}
