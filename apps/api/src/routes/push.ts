import { DEFAULT_PUSH_PREFERENCES, type PushPreferences, pushEndpointQuerySchema, pushPreferencesPatchSchema, pushSubscribeBodySchema } from '@pulo/core/api/push';
import { idParamSchema } from '@pulo/core/api/schemas';
import { PUSH } from '@pulo/core/config/push';
import { Prisma } from '@pulo/db';
import { Hono } from 'hono';
import { ApiError, type AppEnv, type RouteDeps, jsonBody, pathParams, queryParams, requireSession } from '../http';
import { avisoDeTeste, enviarParaPessoa, type Fetcher } from '../push/enviar';

const deviceSelect = { id: true, userAgent: true, createdAt: true, lastSeenAt: true } as const;
type DeviceRow = { id: string; userAgent: string | null; createdAt: Date; lastSeenAt: Date };
const toDevice = (row: DeviceRow) => ({
  id: row.id,
  userAgent: row.userAgent,
  createdAt: row.createdAt.getTime(),
  lastSeenAt: row.lastSeenAt.getTime(),
});

type PreferenceRow = { habitos: boolean; noite: boolean; proposta: boolean; silencioInicio: number | null; silencioFim: number | null };
const preferenceSelect = { habitos: true, noite: true, proposta: true, silencioInicio: true, silencioFim: true } as const;
const toPreferences = (row: PreferenceRow): PushPreferences => ({
  habitos: row.habitos,
  noite: row.noite,
  proposta: row.proposta,
  silencio: row.silencioInicio !== null && row.silencioFim !== null ? { inicio: row.silencioInicio, fim: row.silencioFim } : null,
});

const naoConfigurado = () => new ApiError(503, 'push_nao_configurado', 'Os avisos ainda não estão ligados neste servidor.');

/**
 * Avisos por push: `/api/push`. O app pede a chave pública, inscreve o aparelho e pode listar e remover os seus.
 * O endereço e as chaves da inscrição nunca saem da API (a lista mostra só um rótulo do aparelho).
 */
export function pushRoutes({ auth, db, now, push }: RouteDeps, fetcher?: Fetcher) {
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
    // Canal por tipo de aviso e horário de silêncio. Valem mesmo sem VAPID no ambiente (são só preferências).
    .get('/preferences', async (c) => {
      const row = await db.pushPreference.findUnique({ where: { userId: c.var.user.id }, select: preferenceSelect });
      return c.json({ preferences: row ? toPreferences(row) : DEFAULT_PUSH_PREFERENCES });
    })
    .patch('/preferences', jsonBody(pushPreferencesPatchSchema), async (c) => {
      const userId = c.var.user.id;
      const patch = c.req.valid('json');
      const data = {
        ...(patch.habitos !== undefined ? { habitos: patch.habitos } : {}),
        ...(patch.noite !== undefined ? { noite: patch.noite } : {}),
        ...(patch.proposta !== undefined ? { proposta: patch.proposta } : {}),
        ...(patch.silencio !== undefined ? { silencioInicio: patch.silencio?.inicio ?? null, silencioFim: patch.silencio?.fim ?? null } : {}),
      };
      const row = await db.pushPreference.upsert({ where: { userId }, create: { userId, ...data }, update: data, select: preferenceSelect });
      return c.json({ preferences: toPreferences(row) });
    })
    // Aviso de teste para os aparelhos da própria pessoa (nunca para outra), no máximo um a cada `PUSH.testIntervalSeconds`.
    .post('/test', async (c) => {
      if (!push) throw naoConfigurado();
      const userId = c.var.user.id;
      const agora = now();
      const intervalo = PUSH.testIntervalSeconds * 1000;
      // Reserva o horário do teste de uma vez só (o `where` é a trava): dois cliques juntos não passam os dois.
      const reservado = await db.pushPreference.updateMany({
        where: { userId, OR: [{ lastTestAt: null }, { lastTestAt: { lt: new Date(agora - intervalo) } }] },
        data: { lastTestAt: new Date(agora) },
      });
      if (reservado.count === 0) {
        const existe = await db.pushPreference.findUnique({ where: { userId }, select: { userId: true } });
        if (existe) throw new ApiError(429, 'muitos_testes', 'Espere um pouquinho antes de pedir outro aviso de teste.');
        // Sem aparelho inscrito não há linha de canal: nada para testar.
        throw new ApiError(404, 'nao_encontrado', 'Nenhum aparelho com avisos ligados.');
      }
      const resumo = await enviarParaPessoa({ db, push, now, fetcher }, userId, avisoDeTeste());
      if (resumo.enviados + resumo.expiradas + resumo.falhas === 0) throw new ApiError(404, 'nao_encontrado', 'Nenhum aparelho com avisos ligados.');
      return c.json(resumo);
    })
    .delete('/subscriptions/:id', pathParams(idParamSchema), async (c) => {
      const { count } = await db.pushSubscription.deleteMany({ where: { userId: c.var.user.id, id: c.req.valid('param').id } });
      return c.json({ deleted: count });
    });
}
