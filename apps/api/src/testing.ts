// Apoio só para os testes da API: ambiente fictício e login sem passar pelo Google.
// O banco é o Postgres de teste do @pulo/db (createTestDatabase), um banco novo por arquivo.
import { randomUUID } from 'node:crypto';
import { GOALS } from '@pulo/core/config/decisions';
import { DEFAULT_USER_METADATA, type UserMetadata } from '@pulo/core/domain/user-metadata';
import type { TestDatabase } from '@pulo/db/testing';
import { serializeSignedCookie } from 'better-call';
import { type ApiEnv, type AppOptions, createApp } from './app';
import { type Auth, createAuth } from './auth';
import { resolveWebConfig } from './web-config';

export const testEnv: ApiEnv = {
  DATABASE_URL: 'postgresql://nao-usado-nos-testes',
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-00',
  BETTER_AUTH_URL: 'http://localhost:8787',
  GOOGLE_CLIENT_ID: 'google-client-id',
  GOOGLE_CLIENT_SECRET: 'google-client-secret',
};

/** Cria um usuário com sessão e devolve o cookie assinado, como o navegador mandaria. */
export async function signIn(auth: Auth, email: string) {
  const context = await auth.$context;
  const user = await context.internalAdapter.createUser({ email, name: 'Pessoa Teste', emailVerified: true }, { method: 'admin' });
  const session = await context.internalAdapter.createSession(user.id, false);
  const cookie = await serializeSignedCookie(context.authCookies.sessionToken.name, session.token, context.secret);
  return { user, cookie: cookie.split(';')[0] };
}

// ---------- Harness das rotas de domínio ----------

export const TEST_NOW = 1_795_000_000_000;
/** Quando as contas do harness foram criadas. */
export const CONTA_CRIADA_EM = Date.UTC(2024, 0, 1);
export const TEST_ORIGIN = 'http://localhost:3000';

export type TestApp = ReturnType<typeof createApp>;

/** Uma pessoa logada: faz chamadas JSON na API com o cookie da sessão. */
export interface TestUser {
  id: string;
  cookie: string;
  call(method: 'GET' | 'PUT' | 'POST' | 'DELETE' | 'PATCH', path: string, body?: unknown): Promise<Response>;
}

/** App + banco de teste + criação de pessoas logadas, com `now` fixo (ou ajustável por `setNow`). */
export function createHarness(database: TestDatabase, options: AppOptions = {}) {
  let now = TEST_NOW;
  const auth = createAuth(testEnv, resolveWebConfig(testEnv), database.db);
  const app = createApp(testEnv, database.db, () => now, options);
  let counter = 0;

  async function newUser(metadata?: Partial<UserMetadata>): Promise<TestUser> {
    counter += 1;
    const { user, cookie } = await signIn(auth, `pessoa${counter}-${randomUUID()}@example.com`);
    // A conta existe há tempo: os testes registram focos de dias anteriores a `TEST_NOW`.
    await database.db.user.update({ where: { id: user.id }, data: { createdAt: new Date(CONTA_CRIADA_EM) } });
    if (metadata) {
      const context = await auth.$context;
      await context.internalAdapter.updateUser(user.id, { metadata: { ...DEFAULT_USER_METADATA, ...metadata } });
    }
    return {
      id: user.id,
      cookie,
      call: async (method, path, body) =>
        app.request(path, {
          method,
          headers: { cookie, origin: TEST_ORIGIN, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
    };
  }

  return { app, auth, newUser, setNow: (value: number) => void (now = value), now: () => now };
}

/** Faz o hábito já existir há tempo: pela API ele nasce agora, e não dá para marcar dias anteriores. */
export async function envelhecerHabito(database: TestDatabase, id: string): Promise<void> {
  await database.db.habit.update({ where: { id }, data: { createdAt: new Date('2025-01-01T12:00:00Z') } });
}

/** Dá à meta idade para o baú (pela API ela nasce agora). */
export async function envelhecerMeta(database: TestDatabase, id: string): Promise<void> {
  await database.db.goal.update({ where: { id }, data: { createdAt: new Date(TEST_NOW - GOALS.bau.idadeMinimaDias * 24 * 60 * 60_000) } });
}

/** Quantas queries SQL uma chamada faz (inclui as 2 da sessão do Better Auth). Falha mostrando o SQL se a resposta não for a esperada. */
export async function queriesOf(
  database: TestDatabase,
  user: TestUser,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE' | 'PATCH',
  path: string,
  body?: unknown,
  expectedStatus = 200,
): Promise<number> {
  const { result, count, queries } = await database.countQueries(() => user.call(method, path, body));
  if (result.status !== expectedStatus) {
    throw new Error(`${method} ${path} respondeu ${result.status}: ${await result.text()}\n${queries.join('\n')}`);
  }
  if (process.env.PULO_PRINT_QUERIES) console.info(`QUERIES ${method} ${path.replace(/[0-9a-f-]{36}/g, ':id')} = ${count}\n${queries.join('\n')}`);
  return count;
}
