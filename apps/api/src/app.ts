import { newId } from '@pulo/core/domain/ids';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Db } from '@pulo/db';
import { type AuthEnv, createAuth } from './auth';
import { originGuard } from './csrf';
import { type RouteDeps, handleError, handleNotFound } from './http';
import { meRoutes } from './me';
import { resolveMcpConfig } from './mcp-config';
import { lerPessoa, mcpRoutes } from './mcp/rotas';
import { accountRoutes } from './routes/account';
import { achievementRoutes } from './routes/achievements';
import { blockRoutes } from './routes/blocks';
import { connectionRoutes } from './routes/connections';
import { dataRoutes } from './routes/data';
import { freezeRoutes } from './routes/gelo';
import { goalRoutes } from './routes/goals';
import { habitLogRoutes } from './routes/habit-logs';
import { habitRoutes } from './routes/habits';
import { houseRoutes, roomRoutes } from './routes/house';
import { islandRoutes } from './routes/island';
import { mascotRoutes } from './routes/mascot';
import { pushRoutes } from './routes/push';
import { type PushEnv, type PushSettings, pushFromEnv } from './push/config';
import type { Fetcher } from './push/enviar';
import { profileRoutes } from './routes/profile';
import { proposalRoutes } from './routes/proposals';
import { restDayRoutes } from './routes/rest-days';
import { sessionRoutes } from './routes/sessions';
import { statsRoutes } from './routes/stats';
import { streakRoutes } from './routes/streak';
import { syncRoutes } from './routes/sync';
import { taskRoutes } from './routes/tasks';
import { weekSummaryRoutes } from './routes/week-summary';
import { resolveWebConfig } from './web-config';
import { type AiEnv, type ProviderAdapter, aiClientFromEnv, dentroDoLimite, handleWeeklyAi, providerAsClient, providerFromEnvOrNull } from './weekly-ai';

export type ApiEnv = AiEnv &
  AuthEnv &
  PushEnv & {
    PULO_CORS_ORIGIN?: string;
  };

/** Ajustes que só os testes e quem monta a API precisam. */
export interface AppOptions {
  /** Provedor de IA (padrão: o do ambiente, falso sem configuração). Passar um provedor liga a IA nas propostas. */
  provider?: ProviderAdapter;
  /** Espera máxima pela IA nas propostas (padrão `WEEKLY_AI.timeoutMs`). */
  aiTimeoutMs?: number;
  /** Chaves do push (padrão: as do ambiente). `null` desliga o push. */
  push?: PushSettings | null;
  /** `fetch` usado para falar com o serviço de push (nos testes, um serviço falso). */
  pushFetcher?: Fetcher;
}

/**
 * Monta a API. O ambiente e o cliente do banco são injetados: o Worker cria um `Db` por requisição
 * (e o fecha depois), os testes passam o do Postgres de teste.
 */
export function createApp(env: ApiEnv, db: Db, now = Date.now, options: AppOptions = {}) {
  const provider = options.provider ?? providerFromEnvOrNull(env);
  const web = resolveWebConfig(env);
  const auth = createAuth(env, web, db);
  const deps: RouteDeps = {
    auth,
    db,
    now,
    ai: { client: options.provider ? providerAsClient(options.provider) : aiClientFromEnv(env, provider), timeoutMs: options.aiTimeoutMs },
    newId: (at) => newId(at, 'proposta'),
    push: options.push !== undefined ? options.push : pushFromEnv(env),
  };

  const webCors = cors({
    origin: web.origins,
    credentials: true,
    allowHeaders: ['Content-Type', 'Authorization'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  const mcp = mcpRoutes({
    auth,
    db,
    now,
    config: resolveMcpConfig(env),
    // A própria API, como a pessoa do token: mesmas rotas, validações e transações do app.
    chamarComo: async (userId, request, somenteLeitura) =>
      app.fetch(request, {
        usuarioInterno: async () => {
          const pessoa = await lerPessoa(db, userId);
          return pessoa && { ...pessoa, somenteLeitura };
        },
      }),
  });

  const app = new Hono()
    // O CORS com cookie vale para o app web; o MCP e a descoberta do OAuth têm o deles (qualquer origem, sem cookie).
    .use('*', (c, next) => (isPublicPath(c.req.path) ? next() : webCors(c, next)))
    .use('*', originGuard(web.origins))
    .get('/health', (c) => c.json({ ok: true }))
    .on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))
    .route('/api/me', meRoutes(auth, db, now))
    .route('/api/blocks', blockRoutes(deps))
    .route('/api/habits', habitRoutes(deps))
    .route('/api/habit-logs', habitLogRoutes(deps))
    .route('/api/sessions', sessionRoutes(deps))
    .route('/api/rest-days', restDayRoutes(deps))
    .route('/api/proposals', proposalRoutes(deps))
    .route('/api/gelo', freezeRoutes(deps))
    .route('/api/profile', profileRoutes(deps))
    .route('/api/goals', goalRoutes(deps))
    .route('/api/tasks', taskRoutes(deps))
    .route('/api/island', islandRoutes(deps))
    .route('/api/house', houseRoutes(deps))
    .route('/api/room', roomRoutes(deps))
    .route('/api/mascot', mascotRoutes(deps))
    .route('/api/week-summary', weekSummaryRoutes(deps))
    .route('/api/streak', streakRoutes(deps))
    .route('/api/achievements', achievementRoutes(deps))
    .route('/api/sync', syncRoutes(deps))
    .route('/api/data', dataRoutes(deps))
    .route('/api/stats', statsRoutes(deps))
    .route('/api/account', accountRoutes(deps))
    .route('/api/push', pushRoutes(deps, options.pushFetcher))
    .route('/api/mcp/connections', connectionRoutes(deps))
    .route('/', mcp)
    .post('/weekly-ai', async (c) => {
      if (!dentroDoLimite(c.req.header('cf-connecting-ip') ?? 'desconhecido', now())) {
        return c.json({ error: 'limite' }, 429);
      }
      const body = await c.req.json().catch(() => null);
      const response = await handleWeeklyAi({ method: 'POST', body }, { provider });
      return Response.json(response.body, { status: response.status });
    })
    .onError(handleError)
    .notFound(handleNotFound);
  return app;
}

const isPublicPath = (path: string) => path === '/mcp' || path.startsWith('/.well-known/') || path.startsWith('/api/auth/.well-known/');

/** Tipo da API para o cliente tipado do app: `hc<AppType>(url)`. */
export type AppType = ReturnType<typeof createApp>;
