import { PUSH } from '@pulo/core/config/push';
import { type TestDatabase, createTestDatabase } from '@pulo/db/testing';
import { type TestUser, createHarness, queriesOf } from '../testing';
import type { PushSettings } from '../push/config';

let database: TestDatabase;
let h: ReturnType<typeof createHarness>;
let semPush: ReturnType<typeof createHarness>;

// Chave de mentira: o formato é o que importa nestes testes (o envio de verdade é testado em push-envio.test.ts).
const CONFIG: PushSettings = {
  publicKey: 'B'.repeat(87),
  privateKey: 'p'.repeat(43),
  subject: 'mailto:avisos@example.com',
};

beforeAll(async () => {
  database = await createTestDatabase();
  h = createHarness(database, { push: CONFIG });
  semPush = createHarness(database, { push: null });
});
afterAll(async () => {
  await database.close();
});

let contador = 0;
/** Uma inscrição de mentira com o formato que o Chrome entrega (chaves em base64url). */
function inscricao(extra: Partial<{ endpoint: string; p256dh: string; auth: string }> = {}) {
  contador += 1;
  return {
    endpoint: extra.endpoint ?? `https://fcm.googleapis.com/fcm/send/aparelho-${contador}`,
    keys: { p256dh: extra.p256dh ?? `BP${'a'.repeat(85)}`, auth: extra.auth ?? 'b'.repeat(22) },
  };
}
const json = async (response: Response | Promise<Response>) => (await response).json();
const inscrever = (me: TestUser, corpo = inscricao()) => me.call('POST', '/api/push/subscriptions', corpo);

describe('/api/push: sessão e configuração', () => {
  it('exige sessão em todas as rotas', async () => {
    for (const [method, path] of [
      ['GET', '/api/push/config'],
      ['GET', '/api/push/subscriptions'],
      ['POST', '/api/push/subscriptions'],
      ['DELETE', '/api/push/subscriptions?endpoint=https://fcm.googleapis.com/x'],
      ['DELETE', '/api/push/subscriptions/abc'],
    ] as const) {
      expect((await h.app.request(path, { method, headers: { origin: 'http://localhost:3000' } })).status, `${method} ${path}`).toBe(401);
    }
  });

  it('devolve a chave pública configurada e nada além dela', async () => {
    const me = await h.newUser();
    expect(await json(me.call('GET', '/api/push/config'))).toEqual({ publicKey: CONFIG.publicKey });
  });

  it('sem VAPID no ambiente, config e inscrição respondem 503 push_nao_configurado e o resto da API segue', async () => {
    const me = await semPush.newUser();
    const config = await me.call('GET', '/api/push/config');
    expect(config.status).toBe(503);
    expect((await config.json()).error).toBe('push_nao_configurado');
    const inscrita = await inscrever(me);
    expect(inscrita.status).toBe(503);
    expect((await me.call('GET', '/api/gelo')).status).toBe(200);
    expect(await json(me.call('GET', '/api/push/subscriptions'))).toEqual({ devices: [] });
  });
});

describe('POST /api/push/subscriptions', () => {
  it('guarda o aparelho, cria o canal desligado e nunca devolve endereço nem chaves', async () => {
    const me = await h.newUser();
    const corpo = inscricao();
    const resposta = await me.call('POST', '/api/push/subscriptions', corpo);
    expect(resposta.status).toBe(200);
    const texto = await resposta.text();
    expect(texto).not.toContain(corpo.endpoint);
    expect(texto).not.toContain(corpo.keys.p256dh);
    expect(texto).not.toContain(corpo.keys.auth);
    const { device } = JSON.parse(texto);
    expect(device).toEqual({ id: expect.any(String), userAgent: null, createdAt: expect.any(Number), lastSeenAt: expect.any(Number) });

    const linha = await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: corpo.endpoint } });
    expect(linha).toMatchObject({ userId: me.id, p256dh: corpo.keys.p256dh, auth: corpo.keys.auth, status: 'ativa', failureCount: 0 });
    expect(await database.db.pushPreference.findUniqueOrThrow({ where: { userId: me.id } })).toMatchObject({ habitos: false, noite: false, proposta: false, silencioInicio: null });
  });

  it('guarda o rótulo do aparelho (user agent, cortado no limite)', async () => {
    const me = await h.newUser();
    const resposta = await h.app.request('/api/push/subscriptions', {
      method: 'POST',
      headers: { cookie: me.cookie, origin: 'http://localhost:3000', 'content-type': 'application/json', 'user-agent': 'U'.repeat(400) },
      body: JSON.stringify(inscricao()),
    });
    expect((await resposta.json()).device.userAgent).toHaveLength(PUSH.userAgentMaxChars);
  });

  it('repetir a mesma inscrição é idempotente: uma linha só, estado renovado', async () => {
    const me = await h.newUser();
    const corpo = inscricao();
    await inscrever(me, corpo);
    await database.db.pushSubscription.update({ where: { endpoint: corpo.endpoint }, data: { failureCount: 3, lastSeenAt: new Date(0) } });
    h.setNow(h.now() + 60_000);
    await inscrever(me, corpo);
    expect(await database.db.pushSubscription.count({ where: { endpoint: corpo.endpoint } })).toBe(1);
    const linha = await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: corpo.endpoint } });
    expect(linha.failureCount).toBe(0);
    expect(linha.lastSeenAt.getTime()).toBe(h.now());
  });

  it('inscrição expirada que volta fica ativa de novo', async () => {
    const me = await h.newUser();
    const corpo = inscricao();
    await inscrever(me, corpo);
    await database.db.pushSubscription.update({ where: { endpoint: corpo.endpoint }, data: { status: 'expirada' } });
    await inscrever(me, corpo);
    expect((await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: corpo.endpoint } })).status).toBe('ativa');
  });

  it('aparelho compartilhado: a inscrição passa para a conta que entrou por último', async () => {
    const ana = await h.newUser();
    const beto = await h.newUser();
    const corpo = inscricao();
    await inscrever(ana, corpo);
    await inscrever(beto, corpo);
    expect((await database.db.pushSubscription.findUniqueOrThrow({ where: { endpoint: corpo.endpoint } })).userId).toBe(beto.id);
    expect((await json(ana.call('GET', '/api/push/subscriptions'))).devices).toEqual([]);
    expect((await json(beto.call('GET', '/api/push/subscriptions'))).devices).toHaveLength(1);
  });

  it.each([
    ['http, sem TLS', { endpoint: 'http://fcm.googleapis.com/fcm/send/x' }],
    ['host que não é serviço de push', { endpoint: 'https://golpe.example.com/fcm/send/x' }],
    ['host que só termina parecido', { endpoint: 'https://naofcm.googleapis.com.golpe.example/x' }],
    ['host interno', { endpoint: 'https://localhost/x' }],
    ['usuário e senha no endereço', { endpoint: 'https://u:p@fcm.googleapis.com/x' }],
    ['porta explícita', { endpoint: 'https://fcm.googleapis.com:8443/x' }],
    ['endereço grande demais', { endpoint: `https://fcm.googleapis.com/${'a'.repeat(PUSH.endpointMaxChars)}` }],
    ['texto que não é endereço', { endpoint: 'isso nao e url' }],
    ['p256dh com caracteres inválidos', { p256dh: `BP${'!'.repeat(85)}` }],
    ['auth curta demais', { auth: 'abc' }],
  ])('recusa %s', async (_nome, extra) => {
    const me = await h.newUser();
    const resposta = await inscrever(me, inscricao(extra));
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).error).toBe('corpo_invalido');
    expect(await database.db.pushSubscription.count({ where: { userId: me.id } })).toBe(0);
  });

  it('aceita os serviços conhecidos (Chrome, Firefox, Safari, Windows)', async () => {
    const me = await h.newUser();
    for (const endpoint of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/abc',
      'https://wns2-par02p.notify.windows.com/w/?token=abc',
    ]) {
      expect((await inscrever(me, inscricao({ endpoint }))).status, endpoint).toBe(200);
    }
  });

  it('recusa campos que o contrato não tem', async () => {
    const me = await h.newUser();
    const resposta = await me.call('POST', '/api/push/subscriptions', { ...inscricao(), userId: 'outra-pessoa' });
    expect(resposta.status).toBe(400);
  });

  it('limita os aparelhos ativos por pessoa; voltar um já inscrito não gasta vaga; remover libera', async () => {
    const me = await h.newUser();
    const primeiro = inscricao();
    await inscrever(me, primeiro);
    for (let i = 1; i < PUSH.maxDevices; i++) expect((await inscrever(me)).status).toBe(200);
    const demais = await inscrever(me);
    expect(demais.status).toBe(409);
    expect((await demais.json()).error).toBe('limite_de_dispositivos');
    expect((await inscrever(me, primeiro)).status).toBe(200);
    expect(await database.db.pushSubscription.count({ where: { userId: me.id } })).toBe(PUSH.maxDevices);
    await me.call('DELETE', `/api/push/subscriptions?endpoint=${encodeURIComponent(primeiro.endpoint)}`);
    expect((await inscrever(me)).status).toBe(200);
  });

  it('o limite conta só aparelhos ativos', async () => {
    const me = await h.newUser();
    for (let i = 0; i < PUSH.maxDevices; i++) await inscrever(me);
    await database.db.pushSubscription.updateMany({ where: { userId: me.id }, data: { status: 'expirada' } });
    expect((await inscrever(me)).status).toBe(200);
  });
});

describe('GET e DELETE /api/push/subscriptions', () => {
  it('lista só os aparelhos ativos da própria pessoa, o mais recente primeiro', async () => {
    const me = await h.newUser();
    const outra = await h.newUser();
    const antigo = inscricao();
    const novo = inscricao();
    const morto = inscricao();
    await inscrever(me, antigo);
    h.setNow(h.now() + 1000);
    await inscrever(me, novo);
    await inscrever(me, morto);
    await database.db.pushSubscription.update({ where: { endpoint: morto.endpoint }, data: { status: 'expirada' } });
    await inscrever(outra);
    const { devices } = await json(me.call('GET', '/api/push/subscriptions'));
    expect(devices).toHaveLength(2);
    expect(devices[0].lastSeenAt).toBeGreaterThanOrEqual(devices[1].lastSeenAt);
    expect(JSON.stringify(devices)).not.toContain('fcm.googleapis.com');
  });

  it('remove pelo endereço e pelo id, é idempotente e não mexe nos aparelhos dos outros', async () => {
    const me = await h.newUser();
    const outra = await h.newUser();
    const a = inscricao();
    const b = inscricao();
    const dela = inscricao();
    await inscrever(me, a);
    const { device } = await json(inscrever(me, b));
    await inscrever(outra, dela);

    expect(await json(me.call('DELETE', `/api/push/subscriptions?endpoint=${encodeURIComponent(a.endpoint)}`))).toEqual({ deleted: 1 });
    expect(await json(me.call('DELETE', `/api/push/subscriptions?endpoint=${encodeURIComponent(a.endpoint)}`))).toEqual({ deleted: 0 });
    expect(await json(me.call('DELETE', `/api/push/subscriptions?endpoint=${encodeURIComponent(dela.endpoint)}`))).toEqual({ deleted: 0 });
    expect(await json(me.call('DELETE', `/api/push/subscriptions/${device.id}`))).toEqual({ deleted: 1 });
    expect(await database.db.pushSubscription.count({ where: { userId: me.id } })).toBe(0);
    expect(await database.db.pushSubscription.count({ where: { userId: outra.id } })).toBe(1);
  });

  it('remover sem informar o endereço é pedido inválido (nunca apaga tudo)', async () => {
    const me = await h.newUser();
    await inscrever(me);
    expect((await me.call('DELETE', '/api/push/subscriptions')).status).toBe(400);
    expect(await database.db.pushSubscription.count({ where: { userId: me.id } })).toBe(1);
  });

  it('número de queries fixo, com 1 ou com vários aparelhos', async () => {
    const me = await h.newUser();
    await inscrever(me);
    const com1 = await queriesOf(database, me, 'GET', '/api/push/subscriptions');
    for (let i = 0; i < 4; i++) await inscrever(me);
    expect(await queriesOf(database, me, 'GET', '/api/push/subscriptions')).toBe(com1);
    expect(com1).toBe(3);
    expect(await queriesOf(database, me, 'GET', '/api/push/config')).toBe(2);
    const nova = await queriesOf(database, me, 'POST', '/api/push/subscriptions', inscricao());
    const repetida = inscricao();
    await inscrever(me, repetida);
    // O aparelho que já estava inscrito não precisa contar as vagas: uma query a menos.
    expect(await queriesOf(database, me, 'POST', '/api/push/subscriptions', repetida)).toBe(nova - 1);
    expect(nova).toBe(8);
  });

  it('excluir a conta leva junto os aparelhos e o canal', async () => {
    const me = await h.newUser();
    await inscrever(me);
    expect((await me.call('DELETE', '/api/account', { confirm: 'EXCLUIR' })).status).toBe(200);
    expect(await database.db.pushSubscription.count({ where: { userId: me.id } })).toBe(0);
    expect(await database.db.pushPreference.count({ where: { userId: me.id } })).toBe(0);
  });
});

describe('restrições do banco', () => {
  it('recusa endereço sem https, silêncio fora do dia e silêncio com um lado só', async () => {
    const me = await h.newUser();
    const base = { userId: me.id, p256dh: 'a', auth: 'b' };
    await expect(database.db.pushSubscription.create({ data: { ...base, endpoint: 'http://fcm.googleapis.com/x' } })).rejects.toThrow();
    await expect(database.db.pushSubscription.create({ data: { ...base, endpoint: 'https://fcm.googleapis.com/y', failureCount: -1 } })).rejects.toThrow();
    await expect(database.db.pushPreference.create({ data: { userId: me.id, silencioInicio: 1440, silencioFim: 10 } })).rejects.toThrow();
    await expect(database.db.pushPreference.create({ data: { userId: me.id, silencioInicio: 60, silencioFim: null } })).rejects.toThrow();
    await expect(database.db.pushPreference.create({ data: { userId: me.id, silencioInicio: 22 * 60, silencioFim: 7 * 60 } })).resolves.toBeTruthy();
  });
});

describe('/api/push/preferences', () => {
  const PADRAO = { habitos: false, noite: false, proposta: false, silencio: null };

  it('exige sessão', async () => {
    expect((await h.app.request('/api/push/preferences', { headers: { origin: 'http://localhost:3000' } })).status).toBe(401);
    expect((await h.app.request('/api/push/preferences', { method: 'PATCH', headers: { origin: 'http://localhost:3000' } })).status).toBe(401);
  });

  it('sem linha ainda, devolve o padrão (tudo desligado) e não cria nada', async () => {
    const me = await h.newUser();
    expect(await json(me.call('GET', '/api/push/preferences'))).toEqual({ preferences: PADRAO });
    expect(await database.db.pushPreference.count({ where: { userId: me.id } })).toBe(0);
  });

  it('muda só o que veio e guarda o resto; ligar um tipo não liga os outros', async () => {
    const me = await h.newUser();
    expect(await json(me.call('PATCH', '/api/push/preferences', { noite: true }))).toEqual({ preferences: { ...PADRAO, noite: true } });
    expect(await json(me.call('PATCH', '/api/push/preferences', { habitos: true }))).toEqual({ preferences: { ...PADRAO, noite: true, habitos: true } });
    expect(await json(me.call('GET', '/api/push/preferences'))).toEqual({ preferences: { ...PADRAO, noite: true, habitos: true } });
    expect(await json(me.call('PATCH', '/api/push/preferences', { noite: false }))).toEqual({ preferences: { ...PADRAO, habitos: true } });
  });

  it('define, atravessando a meia-noite, e limpa o horário de silêncio', async () => {
    const me = await h.newUser();
    const noite = { inicio: 22 * 60, fim: 7 * 60 };
    expect(await json(me.call('PATCH', '/api/push/preferences', { silencio: noite }))).toEqual({ preferences: { ...PADRAO, silencio: noite } });
    // Mudar outro campo não mexe no silêncio.
    expect((await json(me.call('PATCH', '/api/push/preferences', { proposta: true }))).preferences.silencio).toEqual(noite);
    expect(await json(me.call('PATCH', '/api/push/preferences', { silencio: null }))).toEqual({ preferences: { ...PADRAO, proposta: true } });
    expect(await database.db.pushPreference.findUniqueOrThrow({ where: { userId: me.id } })).toMatchObject({ silencioInicio: null, silencioFim: null });
  });

  it.each([
    ['corpo vazio', {}],
    ['silêncio de duração zero', { silencio: { inicio: 600, fim: 600 } }],
    ['minuto fora do dia', { silencio: { inicio: 0, fim: 1440 } }],
    ['minuto negativo', { silencio: { inicio: -1, fim: 60 } }],
    ['minuto quebrado', { silencio: { inicio: 10.5, fim: 60 } }],
    ['silêncio com um lado só', { silencio: { inicio: 60 } }],
    ['tipo que não existe', { semanal: true }],
    ['valor que não é booleano', { noite: 'sim' }],
  ])('recusa %s', async (_nome, corpo) => {
    const me = await h.newUser();
    const resposta = await me.call('PATCH', '/api/push/preferences', corpo);
    expect(resposta.status).toBe(400);
    expect((await resposta.json()).error).toBe('corpo_invalido');
  });

  it('cada pessoa tem as suas, e inscrever um aparelho não apaga o que já foi escolhido', async () => {
    const ana = await h.newUser();
    const beto = await h.newUser();
    await ana.call('PATCH', '/api/push/preferences', { habitos: true });
    await inscrever(ana);
    expect((await json(ana.call('GET', '/api/push/preferences'))).preferences.habitos).toBe(true);
    expect((await json(beto.call('GET', '/api/push/preferences'))).preferences).toEqual(PADRAO);
  });

  it('funciona mesmo sem VAPID no ambiente (são só preferências)', async () => {
    const me = await semPush.newUser();
    expect((await me.call('PATCH', '/api/push/preferences', { noite: true })).status).toBe(200);
  });

  it('número de queries fixo', async () => {
    const me = await h.newUser();
    expect(await queriesOf(database, me, 'GET', '/api/push/preferences')).toBe(3);
    expect(await queriesOf(database, me, 'PATCH', '/api/push/preferences', { noite: true })).toBe(3);
  });
});
