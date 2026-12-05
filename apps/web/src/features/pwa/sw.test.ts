import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

import { describe, expect, test, vi } from 'vitest';

const CODIGO = readFileSync(resolve(__dirname, '../../../public/sw.js'), 'utf8');
const ORIGEM = 'https://pulo.exemplo';

type Resposta = { status: number; type: string; id: string; clone: () => Resposta };
type Ouvinte = (evento: Record<string, unknown>) => void;

const resposta = (id: string, status = 200, type = 'basic'): Resposta => ({ id, status, type, clone() { return this; } });

/** Carrega o `sw.js` num contexto isolado, com o `self`, o `caches` e o `fetch` simulados. */
function carregar(opcoes: { rede?: (url: string) => Promise<Resposta> } = {}) {
  const ouvintes = new Map<string, Ouvinte>();
  const armazens = new Map<string, Map<string, Resposta>>();
  const abrir = (nome: string) => {
    if (!armazens.has(nome)) armazens.set(nome, new Map());
    const mapa = armazens.get(nome)!;
    return {
      addAll: async (urls: string[]) => urls.forEach((u) => mapa.set(new URL(u, ORIGEM).href, resposta(`pre:${u}`))),
      put: async (pedido: { url: string }, r: Resposta) => void mapa.set(pedido.url, r),
    };
  };
  const caches = {
    open: async (nome: string) => abrir(nome),
    keys: async () => [...armazens.keys()],
    delete: async (nome: string) => armazens.delete(nome),
    match: async (pedido: string | { url: string }) => {
      const chave = typeof pedido === 'string' ? new URL(pedido, ORIGEM).href : pedido.url;
      for (const mapa of armazens.values()) if (mapa.has(chave)) return mapa.get(chave);
      return undefined;
    },
  };
  const rede = vi.fn(opcoes.rede ?? (async (url: string) => resposta(`rede:${url}`)));
  const clientes = {
    claim: vi.fn(async () => undefined),
    matchAll: vi.fn(async (): Promise<unknown[]> => []),
    openWindow: vi.fn(async () => undefined),
  };
  const registro = { showNotification: vi.fn(async () => undefined) };
  const sw = {
    location: { origin: ORIGEM },
    addEventListener: (tipo: string, fn: Ouvinte) => void ouvintes.set(tipo, fn),
    clients: clientes,
    registration: registro,
    skipWaiting: vi.fn(),
  };
  runInNewContext(CODIGO, { self: sw, caches, fetch: (pedido: { url: string }) => rede(pedido.url), URL, Promise, console });

  const disparar = (tipo: string, evento: Record<string, unknown> = {}) => {
    const esperas: Promise<unknown>[] = [];
    const completo = { ...evento, waitUntil: (p: Promise<unknown>) => void esperas.push(p) };
    ouvintes.get(tipo)?.(completo);
    return Promise.all(esperas);
  };
  const buscar = async (url: string, extra: Record<string, unknown> = {}) => {
    const respondWith = vi.fn();
    ouvintes.get('fetch')?.({ request: { method: 'GET', url, mode: 'cors', ...extra }, respondWith });
    return { interceptou: respondWith.mock.calls.length > 0, resposta: respondWith.mock.calls.length ? await respondWith.mock.calls[0]![0] : undefined };
  };
  return { armazens, caches, rede, clientes, registro, sw, disparar, buscar };
}

describe('sw.js: instalação e atualização', () => {
  test('pré cache da página offline e dos ícones', async () => {
    const { disparar, armazens } = carregar();
    await disparar('install');
    expect([...armazens.get('pulo-v1')!.keys()].map((u) => new URL(u).pathname).sort()).toEqual(['/favicon.png', '/icon-192.png', '/icon-512.png', '/offline.html']);
  });

  test('ao ativar, apaga cache de outra versão, guarda o atual e assume as abas', async () => {
    const { disparar, armazens, clientes } = carregar();
    await disparar('install');
    armazens.set('pulo-v0', new Map());
    await disparar('activate');
    expect([...armazens.keys()]).toEqual(['pulo-v1']);
    expect(clientes.claim).toHaveBeenCalledTimes(1);
  });

  test('só pula a espera quando o app pede', async () => {
    const { disparar, sw } = carregar();
    await disparar('message', { data: 'qualquer coisa' });
    expect(sw.skipWaiting).not.toHaveBeenCalled();
    await disparar('message', { data: 'pular-espera' });
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);
  });

  test('"limpar-cache" apaga o que foi guardado em execução e refaz o pré cache', async () => {
    const { disparar, buscar, armazens } = carregar();
    await disparar('install');
    await buscar(`${ORIGEM}/assets/app-1.js`);
    expect(armazens.get('pulo-v1')!.size).toBe(5);
    await disparar('message', { data: 'limpar-cache' });
    expect(armazens.get('pulo-v1')!.size).toBe(4);
  });
});

describe('sw.js: o que nunca passa pelo cache', () => {
  test('a API, em outra origem ou em /api, segue direto para a rede', async () => {
    const { buscar, rede } = carregar();
    expect((await buscar('https://pulo-api.exemplo/api/sync')).interceptou).toBe(false);
    expect((await buscar(`${ORIGEM}/api/sync`)).interceptou).toBe(false);
    expect(rede).not.toHaveBeenCalled();
  });

  test('escritas (POST, PUT, DELETE) nunca são interceptadas', async () => {
    const { buscar } = carregar();
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect((await buscar(`${ORIGEM}/assets/app-1.js`, { method })).interceptou).toBe(false);
    }
  });

  test('outros arquivos do mesmo site (manifest, imagens) vão para a rede sem guardar', async () => {
    const { buscar, armazens } = carregar();
    expect((await buscar(`${ORIGEM}/manifest.webmanifest`)).interceptou).toBe(false);
    expect(armazens.size).toBe(0);
  });

  test('o HTML nunca é guardado: navegação usa a rede e, sem rede, a página offline', async () => {
    const online = carregar();
    await online.disparar('install');
    const ok = await online.buscar(`${ORIGEM}/habitos`, { mode: 'navigate' });
    expect(ok.interceptou).toBe(true);
    expect((ok.resposta as Resposta).id).toBe(`rede:${ORIGEM}/habitos`);
    expect(online.armazens.get('pulo-v1')!.size).toBe(4);

    const semRede = carregar({ rede: async () => { throw new TypeError('sem rede'); } });
    await semRede.disparar('install');
    const offline = await semRede.buscar(`${ORIGEM}/habitos`, { mode: 'navigate' });
    expect((offline.resposta as Resposta).id).toBe('pre:/offline.html');
  });
});

describe('sw.js: arquivos do build (/assets)', () => {
  test('busca na rede uma vez, guarda e depois serve do cache', async () => {
    const { buscar, rede } = carregar();
    const url = `${ORIGEM}/assets/app-abc.js`;
    const primeira = await buscar(url);
    expect((primeira.resposta as Resposta).id).toBe(`rede:${url}`);
    const segunda = await buscar(url);
    expect((segunda.resposta as Resposta).id).toBe(`rede:${url}`);
    expect(rede).toHaveBeenCalledTimes(1);
  });

  test('não guarda erro nem resposta opaca', async () => {
    const respostas: Record<string, Resposta> = {
      [`${ORIGEM}/assets/falta.js`]: resposta('404', 404),
      [`${ORIGEM}/assets/opaca.js`]: resposta('opaca', 200, 'opaque'),
    };
    const { buscar, rede, armazens } = carregar({ rede: async (url) => respostas[url]! });
    await buscar(`${ORIGEM}/assets/falta.js`);
    await buscar(`${ORIGEM}/assets/opaca.js`);
    await buscar(`${ORIGEM}/assets/falta.js`);
    expect(rede).toHaveBeenCalledTimes(3);
    expect(armazens.get('pulo-v1')?.size ?? 0).toBe(0);
  });
});

describe('sw.js: notificações', () => {
  const push = (carga?: unknown, bruto?: string) => ({
    data: { json: () => { if (bruto !== undefined) return JSON.parse(bruto); return carga; } },
  });

  test('mostra título, texto, tipo e destino do aviso', async () => {
    const { disparar, registro } = carregar();
    await disparar('push', push({ type: 'noite', title: 'Hora de fechar o dia', body: 'Falta pouco.', url: '/habitos?de=push' }));
    expect(registro.showNotification).toHaveBeenCalledWith('Hora de fechar o dia', {
      body: 'Falta pouco.',
      icon: '/icon-192.png',
      tag: 'noite',
      data: { url: '/habitos?de=push' },
    });
  });

  test('sempre mostra algo, mesmo sem corpo ou com corpo inválido (regra do Safari)', async () => {
    const semCorpo = carregar();
    await semCorpo.disparar('push', {});
    expect(semCorpo.registro.showNotification).toHaveBeenCalledWith('Pulo', expect.objectContaining({ data: { url: '/' } }));
    const invalido = carregar();
    await invalido.disparar('push', push(undefined, '{não é json'));
    expect(invalido.registro.showNotification).toHaveBeenCalledWith('Pulo', expect.objectContaining({ data: { url: '/' } }));
  });

  test('ignora campos que não são texto e destinos de outro site', async () => {
    const { disparar, registro } = carregar();
    await disparar('push', push({ title: 42, body: { x: 1 }, type: ['a'], url: 'https://golpe.exemplo/entrar' }));
    expect(registro.showNotification).toHaveBeenCalledWith('Pulo', { body: undefined, icon: '/icon-192.png', tag: undefined, data: { url: '/' } });
  });

  test('o clique fecha o aviso e abre o app quando não há janela', async () => {
    const { disparar, clientes } = carregar();
    const close = vi.fn();
    await disparar('notificationclick', { notification: { close, data: { url: '/metas' } } });
    expect(close).toHaveBeenCalled();
    expect(clientes.openWindow).toHaveBeenCalledWith('/metas');
  });

  test('o clique foca a janela aberta e leva ao destino', async () => {
    const { disparar, clientes } = carregar();
    const navigate = vi.fn(async () => undefined);
    const focus = vi.fn(async () => ({ navigate }));
    clientes.matchAll.mockResolvedValueOnce([{ url: `${ORIGEM}/habitos`, focus }]);
    await disparar('notificationclick', { notification: { close: vi.fn(), data: { url: '/tarefas' } } });
    expect(focus).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/tarefas');
    expect(clientes.openWindow).not.toHaveBeenCalled();
  });

  test('o clique com destino de outro site abre só a raiz', async () => {
    const { disparar, clientes } = carregar();
    await disparar('notificationclick', { notification: { close: vi.fn(), data: { url: 'https://golpe.exemplo/' } } });
    expect(clientes.openWindow).toHaveBeenCalledWith('/');
  });
});
