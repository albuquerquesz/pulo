import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { RemoteError } from '@pulo/client';
import { DEFAULT_PUSH_PREFERENCES } from '@pulo/core/api/push';

import { chaveDaInscricao, estadoDoAparelho, inscricaoParaApi, inscricaoUsaAChave, useAvisos, type AmbienteDePush } from './avisos';

const repoAtual = vi.hoisted(() => ({ valor: null as unknown }));
vi.mock('../app', () => ({ useApp: () => ({ repo: repoAtual.valor }) }));

// 65 bytes: o formato de uma chave pública P-256 (o conteúdo não importa nestes testes).
const CHAVE_DO_SERVIDOR = Buffer.from(new Uint8Array(65).fill(4)).toString('base64url');
const AMBIENTE_OK: AmbienteDePush = { temServiceWorker: true, temPushManager: true, temNotification: true, ios: false, abertoComoApp: false };

describe('estadoDoAparelho', () => {
  test('sem suporte do navegador não há o que mostrar', () => {
    expect(estadoDoAparelho({ ...AMBIENTE_OK, temPushManager: false }, 'default', false)).toBe('indisponivel');
    expect(estadoDoAparelho({ ...AMBIENTE_OK, temServiceWorker: false }, 'default', false)).toBe('indisponivel');
    expect(estadoDoAparelho({ ...AMBIENTE_OK, temNotification: false }, 'default', false)).toBe('indisponivel');
  });
  test('iPhone no Safari (sem PushManager) pede para instalar; instalado e sem suporte, nada', () => {
    const ios = { ...AMBIENTE_OK, ios: true, temPushManager: false };
    expect(estadoDoAparelho(ios, 'default', false)).toBe('ios_instalar');
    expect(estadoDoAparelho({ ...ios, abertoComoApp: true }, 'default', false)).toBe('indisponivel');
  });
  test('permissão recusada vence; ativo só com permissão e inscrição', () => {
    expect(estadoDoAparelho(AMBIENTE_OK, 'denied', true)).toBe('negado');
    expect(estadoDoAparelho(AMBIENTE_OK, 'granted', true)).toBe('ativo');
    expect(estadoDoAparelho(AMBIENTE_OK, 'granted', false)).toBe('pode_pedir');
    expect(estadoDoAparelho(AMBIENTE_OK, 'default', false)).toBe('pode_pedir');
    expect(estadoDoAparelho(AMBIENTE_OK, 'default', true)).toBe('pode_pedir');
  });
});

describe('conversões da inscrição', () => {
  test('a chave pública vira bytes sem perder nada (base64url, com e sem enchimento)', () => {
    expect(Array.from(chaveDaInscricao('AQID'))).toEqual([1, 2, 3]);
    expect(Array.from(chaveDaInscricao('-_8'))).toEqual([251, 255]);
    expect(chaveDaInscricao(CHAVE_DO_SERVIDOR)).toHaveLength(65);
  });
  test('inscricaoParaApi pega endereço e chaves, e recusa inscrição incompleta', () => {
    expect(inscricaoParaApi({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'a', auth: 'b' } }) })).toEqual({
      endpoint: 'https://fcm.googleapis.com/x',
      keys: { p256dh: 'a', auth: 'b' },
    });
    expect(inscricaoParaApi({ toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x' }) })).toBeNull();
    expect(inscricaoParaApi({ toJSON: () => ({ keys: { p256dh: 'a', auth: 'b' } }) })).toBeNull();
  });
  test('inscricaoUsaAChave compara a chave com a do servidor', () => {
    const com = (bytes: Uint8Array | null) => ({ options: { applicationServerKey: bytes ? bytes.buffer : null } }) as unknown as PushSubscription;
    expect(inscricaoUsaAChave(com(new Uint8Array(65).fill(4)), CHAVE_DO_SERVIDOR)).toBe(true);
    expect(inscricaoUsaAChave(com(new Uint8Array(65).fill(5)), CHAVE_DO_SERVIDOR)).toBe(false);
    expect(inscricaoUsaAChave(com(null), CHAVE_DO_SERVIDOR)).toBe(true);
  });
});

// ---------- O hook, com um navegador e um servidor de mentira ----------

function inscricaoFalsa(chave = new Uint8Array(65).fill(4)) {
  return {
    endpoint: 'https://fcm.googleapis.com/fcm/send/este-aparelho',
    toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/este-aparelho', keys: { p256dh: 'p256', auth: 'autent' } }),
    options: { applicationServerKey: chave.buffer },
    unsubscribe: vi.fn(async () => true),
  };
}

function repoFalso(extra: Record<string, unknown> = {}) {
  return {
    getPushConfig: vi.fn(async () => CHAVE_DO_SERVIDOR),
    listPushDevices: vi.fn(async () => [{ id: 'd1', userAgent: null, createdAt: 1, lastSeenAt: 2 }]),
    subscribePush: vi.fn(async () => ({ id: 'd1', userAgent: null, createdAt: 1, lastSeenAt: 2 })),
    unsubscribePush: vi.fn(async () => undefined),
    removePushDevice: vi.fn(async () => undefined),
    sendPushTest: vi.fn(async () => ({ enviados: 1, expiradas: 0, falhas: 0 })),
    getPushPreferences: vi.fn(async () => DEFAULT_PUSH_PREFERENCES),
    savePushPreferences: vi.fn(async (patch: object) => ({ ...DEFAULT_PUSH_PREFERENCES, ...patch })),
    ...extra,
  };
}

function navegadorFalso(opcoes: { inscricao?: ReturnType<typeof inscricaoFalsa> | null; permissao?: NotificationPermission; subscribe?: () => Promise<unknown>; semRegistro?: boolean } = {}) {
  const pushManager = {
    getSubscription: vi.fn(async () => opcoes.inscricao ?? null),
    subscribe: vi.fn(opcoes.subscribe ?? (async () => inscricaoFalsa())),
  };
  const registro = { pushManager, active: { postMessage: vi.fn() } };
  Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => (opcoes.semRegistro ? undefined : registro) }, configurable: true });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: opcoes.permissao ?? 'default' });
  return { pushManager, registro };
}

beforeEach(() => {
  repoAtual.valor = repoFalso();
});
afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error volta ao jsdom, que não tem service worker
  delete navigator.serviceWorker;
});

const montar = () => renderHook(() => useAvisos());

describe('useAvisos: estado inicial', () => {
  test('jsdom sem service worker: indisponível', async () => {
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('indisponivel'));
  });

  test('sem registro do service worker (desenvolvimento): indisponível', async () => {
    navegadorFalso({ semRegistro: true });
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('indisponivel'));
  });

  test('servidor sem chaves VAPID: indisponível', async () => {
    navegadorFalso();
    repoAtual.valor = repoFalso({ getPushConfig: vi.fn(async () => { throw new RemoteError({ kind: 'api', code: 'push_nao_configurado', mensagem: 'x', status: 503 }); }) });
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('indisponivel'));
  });

  test('repositório sem avisos (modo local): indisponível', async () => {
    navegadorFalso();
    repoAtual.valor = {};
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('indisponivel'));
  });

  test('suporte e nada decidido ainda: pode pedir', async () => {
    navegadorFalso();
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('pode_pedir'));
  });

  test('permissão já recusada: negado, sem pedir de novo', async () => {
    const { pushManager } = navegadorFalso({ permissao: 'denied' });
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('negado'));
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  test('já inscrito: ativo, renova no servidor e carrega preferências e aparelhos', async () => {
    navegadorFalso({ inscricao: inscricaoFalsa(), permissao: 'granted' });
    const repo = repoFalso({ getPushPreferences: vi.fn(async () => ({ ...DEFAULT_PUSH_PREFERENCES, noite: true })) });
    repoAtual.valor = repo;
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('ativo'));
    expect(repo.subscribePush).toHaveBeenCalledWith({ endpoint: 'https://fcm.googleapis.com/fcm/send/este-aparelho', keys: { p256dh: 'p256', auth: 'autent' } });
    expect(result.current.preferencias.noite).toBe(true);
    expect(result.current.aparelhos).toHaveLength(1);
  });

  test('o servidor trocou de chave: cancela a inscrição antiga e volta a pedir', async () => {
    const velha = inscricaoFalsa(new Uint8Array(65).fill(9));
    navegadorFalso({ inscricao: velha, permissao: 'granted' });
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('pode_pedir'));
    expect(velha.unsubscribe).toHaveBeenCalled();
  });
});

describe('useAvisos: ligar e desligar', () => {
  test('ligar chama subscribe de imediato (dentro do gesto), com a chave do servidor, e guarda no servidor', async () => {
    const { pushManager } = navegadorFalso();
    const repo = repoFalso();
    repoAtual.valor = repo;
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('pode_pedir'));

    act(() => result.current.ligar());
    // Síncrono: antes de qualquer await do hook.
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    const [opcoes] = pushManager.subscribe.mock.calls[0] as unknown as [{ userVisibleOnly: boolean; applicationServerKey: Uint8Array }];
    expect(opcoes.userVisibleOnly).toBe(true);
    expect(opcoes.applicationServerKey).toHaveLength(65);
    await waitFor(() => expect(result.current.estado).toBe('ativo'));
    expect(repo.subscribePush).toHaveBeenCalledWith({ endpoint: 'https://fcm.googleapis.com/fcm/send/este-aparelho', keys: { p256dh: 'p256', auth: 'autent' } });
  });

  test('recusar o pedido do navegador vira "negado" sem erro na tela', async () => {
    navegadorFalso({ subscribe: async () => { throw new DOMException('recusado', 'NotAllowedError'); } });
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('pode_pedir'));
    act(() => result.current.ligar());
    await waitFor(() => expect(result.current.estado).toBe('negado'));
    expect(result.current.erro).toBeNull();
  });

  test('falha do servidor ao guardar: mostra o erro e continua podendo pedir', async () => {
    navegadorFalso();
    repoAtual.valor = repoFalso({
      subscribePush: vi.fn(async () => { throw new RemoteError({ kind: 'api', code: 'limite_de_dispositivos', mensagem: 'Aparelhos demais.', status: 409 }); }),
    });
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('pode_pedir'));
    act(() => result.current.ligar());
    await waitFor(() => expect(result.current.erro).toBe('Aparelhos demais.'));
    expect(result.current.estado).toBe('pode_pedir');
  });

  test('desligar tira o aparelho do servidor e do navegador', async () => {
    const inscricao = inscricaoFalsa();
    navegadorFalso({ inscricao, permissao: 'granted' });
    const repo = repoFalso();
    repoAtual.valor = repo;
    const { result } = montar();
    await waitFor(() => expect(result.current.estado).toBe('ativo'));
    await act(async () => void (await result.current.desligar()));
    expect(repo.unsubscribePush).toHaveBeenCalledWith('https://fcm.googleapis.com/fcm/send/este-aparelho');
    expect(inscricao.unsubscribe).toHaveBeenCalled();
    expect(result.current.estado).toBe('pode_pedir');
  });
});

describe('useAvisos: preferências, teste e aparelhos', () => {
  async function ativo() {
    navegadorFalso({ inscricao: inscricaoFalsa(), permissao: 'granted' });
    const hook = montar();
    await waitFor(() => expect(hook.result.current.estado).toBe('ativo'));
    return hook;
  }

  test('mudar mostra a escolha na hora e grava no servidor', async () => {
    const { result } = await ativo();
    await act(async () => void (await result.current.mudar({ noite: true })));
    expect(result.current.preferencias.noite).toBe(true);
    expect((repoAtual.valor as ReturnType<typeof repoFalso>).savePushPreferences).toHaveBeenCalledWith({ noite: true });
  });

  test('se o servidor recusar, volta ao que era e mostra o erro', async () => {
    const hook = await ativo();
    (repoAtual.valor as ReturnType<typeof repoFalso>).savePushPreferences.mockRejectedValueOnce(
      new RemoteError({ kind: 'api', code: 'corpo_invalido', mensagem: 'Confira os campos.', status: 400 }),
    );
    await act(async () => void (await hook.result.current.mudar({ habitos: true })));
    expect(hook.result.current.preferencias.habitos).toBe(false);
    expect(hook.result.current.erro).toBe('Confira os campos.');
  });

  test('o horário de silêncio entra e sai', async () => {
    const { result } = await ativo();
    await act(async () => void (await result.current.mudar({ silencio: { inicio: 1320, fim: 420 } })));
    expect(result.current.preferencias.silencio).toEqual({ inicio: 1320, fim: 420 });
    await act(async () => void (await result.current.mudar({ silencio: null })));
    expect(result.current.preferencias.silencio).toBeNull();
  });

  test('testar traduz as respostas do servidor', async () => {
    const hook = await ativo();
    const repo = repoAtual.valor as ReturnType<typeof repoFalso>;
    let r: string | undefined;
    await act(async () => void (r = await hook.result.current.testar()));
    expect(r).toBe('enviado');
    repo.sendPushTest.mockRejectedValueOnce(new RemoteError({ kind: 'api', code: 'muitos_testes', mensagem: 'x', status: 429 }));
    await act(async () => void (r = await hook.result.current.testar()));
    expect(r).toBe('muitos');
    repo.sendPushTest.mockRejectedValueOnce(new RemoteError({ kind: 'api', code: 'nao_encontrado', mensagem: 'x', status: 404 }));
    await act(async () => void (r = await hook.result.current.testar()));
    expect(r).toBe('sem_aparelho');
    repo.sendPushTest.mockResolvedValueOnce({ enviados: 0, expiradas: 1, falhas: 0 });
    await act(async () => void (r = await hook.result.current.testar()));
    expect(r).toBe('falhou');
  });

  test('remover um aparelho da lista chama o servidor e recarrega', async () => {
    const hook = await ativo();
    const repo = repoAtual.valor as ReturnType<typeof repoFalso>;
    await act(async () => void (await hook.result.current.removerAparelho('d1')));
    expect(repo.removePushDevice).toHaveBeenCalledWith('d1');
    expect(repo.listPushDevices.mock.calls.length).toBeGreaterThan(1);
  });
});
