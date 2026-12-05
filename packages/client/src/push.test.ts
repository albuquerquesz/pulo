// A API de verdade (com o Postgres de teste) e um serviço de push falso que confere VAPID e decifra a mensagem.
import { createHarness, TEST_ORIGIN, type TestUser } from '@pulo/api/src/testing';
import { criarAparelhoFalso, criarServicoFalso, gerarChavesVapid } from '@pulo/api/src/push/servico-falso';
import type { PushSettings } from '@pulo/api/src/push/config';
import { type TestDatabase, createTestDatabase } from '@pulo/db/testing';
import { type FetchLike, RemoteError, createRemoteRepository } from './index';

let database: TestDatabase;
let h: ReturnType<typeof createHarness>;
let semPush: ReturnType<typeof createHarness>;
let servico: ReturnType<typeof criarServicoFalso>;
const aparelhos: Awaited<ReturnType<typeof criarAparelhoFalso>>[] = [];

beforeAll(async () => {
  database = await createTestDatabase();
  const vapid: PushSettings = { ...(await gerarChavesVapid()), subject: 'mailto:avisos@example.com' };
  servico = criarServicoFalso({ publicKey: vapid.publicKey, aparelhos });
  h = createHarness(database, { push: vapid, pushFetcher: (url, init) => servico.fetcher(url, init) });
  semPush = createHarness(database, { push: null });
});
afterAll(async () => {
  await database.close();
});

function asBrowser(me: TestUser, app: ReturnType<typeof createHarness>['app']): FetchLike {
  return (request) => {
    const headers = new Headers(request.headers);
    headers.set('cookie', me.cookie);
    headers.set('origin', TEST_ORIGIN);
    return app.fetch(new Request(request, { headers }));
  };
}
const abrir = (me: TestUser, harness = h) =>
  createRemoteRepository({ baseUrl: 'http://api.test', fetch: asBrowser(me, harness.app), clock: { now: () => h.now() }, retries: 0 });

async function novoAparelho() {
  const aparelho = await criarAparelhoFalso(`https://fcm.googleapis.com/fcm/send/cliente-${aparelhos.length}-${crypto.randomUUID()}`);
  aparelhos.push(aparelho);
  return aparelho;
}

describe('RemoteRepository: avisos por push', () => {
  it('lê a chave pública, inscreve, lista, testa e remove, de ponta a ponta', async () => {
    const me = await h.newUser();
    const repo = await abrir(me);
    const publicKey = await repo.getPushConfig();
    expect(publicKey).toHaveLength(87);

    const aparelho = await novoAparelho();
    const device = await repo.subscribePush(aparelho.inscricao);
    expect(await repo.listPushDevices()).toEqual([device]);

    const antes = servico.recebidos.length;
    expect(await repo.sendPushTest()).toEqual({ enviados: 1, expiradas: 0, falhas: 0 });
    expect(JSON.stringify(servico.recebidos[antes]?.mensagem)).toContain('Teste de aviso');

    await repo.unsubscribePush(aparelho.endpoint);
    expect(await repo.listPushDevices()).toEqual([]);
    const outro = await repo.subscribePush((await novoAparelho()).inscricao);
    await repo.removePushDevice(outro.id);
    expect(await repo.listPushDevices()).toEqual([]);
  });

  it('o segundo teste seguido volta com o erro de intervalo, em português', async () => {
    const me = await h.newUser();
    const repo = await abrir(me);
    await repo.subscribePush((await novoAparelho()).inscricao);
    await repo.sendPushTest();
    const erro = await repo.sendPushTest().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(RemoteError);
    expect((erro as RemoteError).code).toBe('muitos_testes');
    expect((erro as RemoteError).message).toContain('Espere um pouquinho');
  });

  it('lê e grava as preferências', async () => {
    const me = await h.newUser();
    const repo = await abrir(me);
    expect(await repo.getPushPreferences()).toEqual({ habitos: false, noite: false, proposta: false, silencio: null });
    expect(await repo.savePushPreferences({ noite: true, silencio: { inicio: 1320, fim: 420 } })).toEqual({
      habitos: false,
      noite: true,
      proposta: false,
      silencio: { inicio: 1320, fim: 420 },
    });
    expect((await (await abrir(me)).getPushPreferences()).noite).toBe(true);
  });

  it('sem chaves VAPID no servidor, getPushConfig falha com push_nao_configurado', async () => {
    const me = await semPush.newUser();
    const repo = await abrir(me, semPush);
    const erro = await repo.getPushConfig().catch((e: unknown) => e);
    expect((erro as RemoteError).code).toBe('push_nao_configurado');
  });

  it('endereço de serviço desconhecido é recusado pelo servidor', async () => {
    const me = await h.newUser();
    const repo = await abrir(me);
    const aparelho = await novoAparelho();
    const erro = await repo.subscribePush({ ...aparelho.inscricao, endpoint: 'https://golpe.example.com/x' }).catch((e: unknown) => e);
    expect((erro as RemoteError).code).toBe('corpo_invalido');
  });
});
