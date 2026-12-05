import { PUSH } from '@pulo/core/config/push';
import { type TestDatabase, createTestDatabase } from '@pulo/db/testing';
import { TEST_NOW, createHarness, queriesOf } from '../testing';
import { avisoDeTeste, enviarAviso, enviarParaPessoa } from './enviar';
import type { PushSettings } from './config';
import { type AparelhoFalso, criarAparelhoFalso, criarServicoFalso, gerarChavesVapid } from './servico-falso';

let database: TestDatabase;
let h: ReturnType<typeof createHarness>;
let vapid: PushSettings;
let servico: ReturnType<typeof criarServicoFalso>;
let aparelhos: AparelhoFalso[];
let statusCombinado: (endpoint: string, n: number) => number | Error;

const SUBJECT = 'mailto:avisos@example.com';
const AVISO = { type: 'noite', title: 'Hora de fechar o dia', body: 'Falta pouco para o dia de hoje.', url: '/habitos' };

beforeAll(async () => {
  database = await createTestDatabase();
  const chaves = await gerarChavesVapid();
  vapid = { ...chaves, subject: SUBJECT };
  statusCombinado = () => 201;
  aparelhos = [];
  servico = criarServicoFalso({ publicKey: vapid.publicKey, aparelhos: [], status: (e, n) => statusCombinado(e, n) });
  h = createHarness(database, { push: vapid, pushFetcher: (url, init) => servico.fetcher(url, init) });
});
afterAll(async () => {
  await database.close();
});

let contador = 0;
/** Um aparelho falso inscrito de verdade pela API (as chaves reais da inscrição vão para o banco). */
async function inscrever(me: { call: (m: 'POST', p: string, b: unknown) => Promise<Response> }) {
  contador += 1;
  const aparelho = await criarAparelhoFalso(`https://fcm.googleapis.com/fcm/send/e2e-${contador}-${Math.random().toString(36).slice(2)}`);
  aparelhos.push(aparelho);
  // O serviço falso enxerga os aparelhos que a lista tiver na hora da chamada.
  servico = criarServicoFalso({ publicKey: vapid.publicKey, aparelhos, status: (e, n) => statusCombinado(e, n) });
  expect((await me.call('POST', '/api/push/subscriptions', aparelho.inscricao)).status).toBe(200);
  return aparelho;
}

describe('enviarAviso: de ponta a ponta com chaves de verdade', () => {
  it('cifra para o aparelho, assina com a chave VAPID e o aparelho lê o aviso original', async () => {
    const aparelho = await criarAparelhoFalso('https://fcm.googleapis.com/fcm/send/direto');
    const falso = criarServicoFalso({ publicKey: vapid.publicKey, aparelhos: [aparelho] });
    const resultado = await enviarAviso(vapid, { endpoint: aparelho.endpoint, p256dh: aparelho.inscricao.keys.p256dh, auth: aparelho.inscricao.keys.auth }, AVISO, falso.fetcher);
    expect(resultado).toEqual({ tipo: 'enviado', status: 201 });
    expect(falso.recebidos).toHaveLength(1);
    const [recebido] = falso.recebidos;
    expect(recebido?.mensagem).toEqual(AVISO);
    expect(recebido?.vapid.aud).toBe('https://fcm.googleapis.com');
    expect(recebido?.vapid.sub).toBe(SUBJECT);
    expect(Number(recebido?.vapid.exp)).toBeGreaterThan(Date.now() / 1000);
    expect(Number(recebido?.vapid.exp)).toBeLessThanOrEqual(Date.now() / 1000 + 24 * 60 * 60);
    expect(recebido?.codificacao).toBe('aes128gcm');
    expect(recebido?.ttl).toBe(String(PUSH.ttlSeconds));
    expect(recebido?.urgency).toBe('normal');
    expect(recebido?.topic).toBe('noite');
    // Não segue redirecionamento e tem limite de tempo.
    expect(falso.iniciosDePedidos[0]).toMatchObject({ method: 'post', redirect: 'manual' });
    expect(falso.iniciosDePedidos[0]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('um aparelho que não é o destinatário não consegue ler a mensagem', async () => {
    const certo = await criarAparelhoFalso('https://fcm.googleapis.com/fcm/send/certo');
    const intruso = await criarAparelhoFalso('https://fcm.googleapis.com/fcm/send/intruso');
    let corpo: Uint8Array<ArrayBuffer> | null = null;
    await enviarAviso(vapid, { endpoint: certo.endpoint, p256dh: certo.inscricao.keys.p256dh, auth: certo.inscricao.keys.auth }, AVISO, async (_url, init) => {
      corpo = new Uint8Array(init.body as Uint8Array);
      return new Response(null, { status: 201 });
    });
    await expect(intruso.decifrar(corpo!)).rejects.toThrow();
    expect(await certo.decifrar(corpo!)).toContain('Hora de fechar o dia');
  });

  it.each([
    [201, 'enviado'],
    [202, 'enviado'],
    [404, 'expirada'],
    [410, 'expirada'],
    [413, 'falhou'],
    [429, 'falhou'],
    [500, 'falhou'],
  ] as const)('status %i vira %s', async (status, tipo) => {
    const aparelho = await criarAparelhoFalso('https://fcm.googleapis.com/fcm/send/status');
    const resultado = await enviarAviso(vapid, { endpoint: aparelho.endpoint, p256dh: aparelho.inscricao.keys.p256dh, auth: aparelho.inscricao.keys.auth }, AVISO, async () => new Response(null, { status }));
    expect(resultado).toEqual({ tipo, status });
  });

  it('erro de rede e inscrição malformada viram "falhou" (status 0), sem lançar', async () => {
    const aparelho = await criarAparelhoFalso('https://fcm.googleapis.com/fcm/send/rede');
    const dados = { endpoint: aparelho.endpoint, p256dh: aparelho.inscricao.keys.p256dh, auth: aparelho.inscricao.keys.auth };
    expect(await enviarAviso(vapid, dados, AVISO, async () => { throw new TypeError('sem rede'); })).toEqual({ tipo: 'falhou', status: 0 });
    expect(await enviarAviso(vapid, { ...dados, p256dh: 'lixo', auth: 'lixo' }, AVISO, async () => new Response(null, { status: 201 }))).toEqual({ tipo: 'falhou', status: 0 });
  });
});

describe('enviarParaPessoa: estado de cada aparelho', () => {
  const contexto = () => ({ db: database.db, push: vapid, now: () => TEST_NOW });

  it('entrega em todos os aparelhos ativos da pessoa e zera as falhas', async () => {
    const me = await h.newUser();
    const a = await inscrever(me);
    const b = await inscrever(me);
    await database.db.pushSubscription.update({ where: { endpoint: a.endpoint }, data: { failureCount: 2 } });
    const resumo = await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO);
    expect(resumo).toEqual({ enviados: 2, expiradas: 0, falhas: 0 });
    for (const aparelho of [a, b]) {
      const linha = await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: aparelho.endpoint } });
      expect(linha).toMatchObject({ status: 'ativa', failureCount: 0 });
      expect(linha.lastSuccessAt?.getTime()).toBe(TEST_NOW);
    }
    expect(servico.recebidos.filter((r) => [a.endpoint, b.endpoint].includes(r.endpoint))).toHaveLength(2);
  });

  it('não envia para aparelho expirado nem para aparelho de outra pessoa', async () => {
    const me = await h.newUser();
    const outra = await h.newUser();
    const meu = await inscrever(me);
    const morto = await inscrever(me);
    const dela = await inscrever(outra);
    await database.db.pushSubscription.update({ where: { endpoint: morto.endpoint }, data: { status: 'expirada' } });
    const antes = servico.recebidos.length;
    await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO);
    const destinos = servico.recebidos.slice(antes).map((r) => r.endpoint);
    expect(destinos).toEqual([meu.endpoint]);
    expect(destinos).not.toContain(dela.endpoint);
  });

  it('404 e 410 expiram a inscrição na hora e ela sai dos próximos envios', async () => {
    const me = await h.newUser();
    const viva = await inscrever(me);
    const gone = await inscrever(me);
    statusCombinado = (endpoint) => (endpoint === gone.endpoint ? 410 : 201);
    try {
      const resumo = await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO);
      expect(resumo).toEqual({ enviados: 1, expiradas: 1, falhas: 0 });
      expect((await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: gone.endpoint } })).status).toBe('expirada');
      expect((await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: viva.endpoint } })).status).toBe('ativa');
      statusCombinado = () => 201;
      const depois = await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO);
      expect(depois.enviados).toBe(1);
    } finally {
      statusCombinado = () => 201;
    }
  });

  it('falha de rede conta; depois de PUSH.maxFailures seguidas a inscrição expira; um sucesso no meio zera', async () => {
    const me = await h.newUser();
    const aparelho = await inscrever(me);
    statusCombinado = (endpoint) => (endpoint === aparelho.endpoint ? 503 : 201);
    try {
      for (let i = 1; i < PUSH.maxFailures; i++) {
        expect(await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO)).toEqual({ enviados: 0, expiradas: 0, falhas: 1 });
        expect(await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: aparelho.endpoint } })).toMatchObject({ status: 'ativa', failureCount: i });
      }
      statusCombinado = () => 201;
      await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO);
      expect((await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: aparelho.endpoint } })).failureCount).toBe(0);

      statusCombinado = () => new TypeError('sem rede');
      for (let i = 0; i < PUSH.maxFailures; i++) await enviarParaPessoa({ ...contexto(), fetcher: servico.fetcher }, me.id, AVISO);
      const linha = await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: aparelho.endpoint } });
      expect(linha).toMatchObject({ status: 'expirada', failureCount: PUSH.maxFailures });
      expect(linha.lastFailureAt?.getTime()).toBe(TEST_NOW);
    } finally {
      statusCombinado = () => 201;
    }
  });
});

describe('POST /api/push/test', () => {
  it('manda o aviso de teste para os aparelhos da pessoa e o aparelho lê o texto', async () => {
    const me = await h.newUser();
    const aparelho = await inscrever(me);
    const antes = servico.recebidos.length;
    const resposta = await me.call('POST', '/api/push/test');
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ enviados: 1, expiradas: 0, falhas: 0 });
    const recebido = servico.recebidos.slice(antes).find((r) => r.endpoint === aparelho.endpoint);
    expect(recebido?.mensagem).toEqual(avisoDeTeste());
  });

  it('pede um intervalo entre testes (429) e libera depois', async () => {
    const me = await h.newUser();
    await inscrever(me);
    expect((await me.call('POST', '/api/push/test')).status).toBe(200);
    const segundo = await me.call('POST', '/api/push/test');
    expect(segundo.status).toBe(429);
    expect((await segundo.json()).error).toBe('muitos_testes');
    h.setNow(h.now() + PUSH.testIntervalSeconds * 1000 + 1);
    expect((await me.call('POST', '/api/push/test')).status).toBe(200);
  });

  it('sem aparelho ativo responde 404, sem push no ambiente 503 e sem sessão 401', async () => {
    const me = await h.newUser();
    expect((await me.call('POST', '/api/push/test')).status).toBe(404);
    const sem = createHarness(database, { push: null });
    expect((await (await sem.newUser()).call('POST', '/api/push/test')).status).toBe(503);
    expect((await h.app.request('/api/push/test', { method: 'POST', headers: { origin: 'http://localhost:3000' } })).status).toBe(401);
  });

  it('um aparelho que o serviço diz estar morto expira e o teste conta isso', async () => {
    const me = await h.newUser();
    const aparelho = await inscrever(me);
    statusCombinado = (endpoint) => (endpoint === aparelho.endpoint ? 410 : 201);
    try {
      const resposta = await me.call('POST', '/api/push/test');
      expect(await resposta.json()).toEqual({ enviados: 0, expiradas: 1, falhas: 0 });
      expect(await database.db.pushSubscription.count({ where: { endpoint: aparelho.endpoint, status: 'ativa' } })).toBe(0);
    } finally {
      statusCombinado = () => 201;
    }
  });

  it('só testa os aparelhos de quem pediu', async () => {
    const ana = await h.newUser();
    const beto = await h.newUser();
    await inscrever(ana);
    const dele = await inscrever(beto);
    h.setNow(h.now() + 1000);
    const antes = servico.recebidos.length;
    await ana.call('POST', '/api/push/test');
    expect(servico.recebidos.slice(antes).map((r) => r.endpoint)).not.toContain(dele.endpoint);
  });

  it('número de queries fixo: o mesmo com 1 ou com 3 aparelhos mais as atualizações de cada um', async () => {
    const me = await h.newUser();
    await inscrever(me);
    const com1 = await queriesOf(database, me, 'POST', '/api/push/test');
    h.setNow(h.now() + PUSH.testIntervalSeconds * 1000 + 1);
    await inscrever(me);
    await inscrever(me);
    const com3 = await queriesOf(database, me, 'POST', '/api/push/test');
    // Uma atualização por aparelho: o aparelho a mais custa uma query, não várias.
    expect(com3 - com1).toBe(2);
    expect(com1).toBe(5);
  });
});
