import { afterEach, describe, expect, test, vi } from 'vitest';

import { limparAvisosDoAparelho } from './sair';

function registroFalso(inscricao: { endpoint: string; unsubscribe: () => Promise<boolean> } | null) {
  return {
    pushManager: { getSubscription: vi.fn(async () => inscricao) },
    active: { postMessage: vi.fn() },
  };
}
function instalar(registro: unknown) {
  Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => registro }, configurable: true });
}
afterEach(() => {
  // @ts-expect-error volta ao jsdom, que não tem service worker
  delete navigator.serviceWorker;
});

describe('limparAvisosDoAparelho', () => {
  test('tira o aparelho do servidor e do navegador e manda limpar o cache', async () => {
    const inscricao = { endpoint: 'https://fcm.googleapis.com/x', unsubscribe: vi.fn(async () => true) };
    const registro = registroFalso(inscricao);
    instalar(registro);
    const repo = { getPushConfig: vi.fn(), subscribePush: vi.fn(), getPushPreferences: vi.fn(), savePushPreferences: vi.fn(), unsubscribePush: vi.fn(async () => undefined) };
    await limparAvisosDoAparelho(repo as never);
    expect(repo.unsubscribePush).toHaveBeenCalledWith('https://fcm.googleapis.com/x');
    expect(inscricao.unsubscribe).toHaveBeenCalled();
    expect(registro.active.postMessage).toHaveBeenCalledWith('limpar-cache');
  });

  test('se o servidor falhar, o navegador cancela do mesmo jeito e nada lança', async () => {
    const inscricao = { endpoint: 'https://fcm.googleapis.com/x', unsubscribe: vi.fn(async () => true) };
    instalar(registroFalso(inscricao));
    const repo = { getPushConfig: vi.fn(), subscribePush: vi.fn(), getPushPreferences: vi.fn(), savePushPreferences: vi.fn(), unsubscribePush: vi.fn(async () => { throw new Error('rede'); }) };
    await expect(limparAvisosDoAparelho(repo as never)).resolves.toBeUndefined();
    expect(inscricao.unsubscribe).toHaveBeenCalled();
  });

  test('sem service worker (ou sem inscrição) não faz nada e não lança', async () => {
    await expect(limparAvisosDoAparelho({} as never)).resolves.toBeUndefined();
    instalar(undefined);
    await expect(limparAvisosDoAparelho({} as never)).resolves.toBeUndefined();
    const registro = registroFalso(null);
    instalar(registro);
    await limparAvisosDoAparelho({} as never);
    expect(registro.active.postMessage).toHaveBeenCalledWith('limpar-cache');
  });

  test('um servidor que não responde não segura o "Sair" por mais de poucos segundos', async () => {
    vi.useFakeTimers();
    try {
      const inscricao = { endpoint: 'https://fcm.googleapis.com/x', unsubscribe: vi.fn(async () => true) };
      instalar(registroFalso(inscricao));
      const repo = { getPushConfig: vi.fn(), subscribePush: vi.fn(), getPushPreferences: vi.fn(), savePushPreferences: vi.fn(), unsubscribePush: vi.fn(() => new Promise<void>(() => undefined)) };
      const fim = limparAvisosDoAparelho(repo as never);
      await vi.advanceTimersByTimeAsync(3100);
      await expect(fim).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
