import { describe, expect, test, vi } from 'vitest';

import { podeRegistrar, registrarServiceWorker, type AmbienteDoNavegador } from './registrar';

const registro = { scope: '/' } as ServiceWorkerRegistration;
const ambiente = (extra: Partial<AmbienteDoNavegador> = {}): AmbienteDoNavegador => ({
  serviceWorker: { register: vi.fn(async () => registro) },
  protocolo: 'https:',
  hostname: 'pulo.exemplo',
  producao: true,
  ...extra,
});

describe('registrarServiceWorker', () => {
  test('registra /sw.js na raiz em HTTPS, no build de produção', async () => {
    const a = ambiente();
    await expect(registrarServiceWorker(a)).resolves.toBe(registro);
    expect(a.serviceWorker?.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  test('aceita localhost sem HTTPS (teste local do build)', () => {
    expect(podeRegistrar(ambiente({ protocolo: 'http:', hostname: 'localhost' }))).toBe(true);
    expect(podeRegistrar(ambiente({ protocolo: 'http:', hostname: '127.0.0.1' }))).toBe(true);
  });

  test('não registra em HTTP de outro host, em desenvolvimento nem sem suporte', async () => {
    expect(podeRegistrar(ambiente({ protocolo: 'http:', hostname: 'pulo.exemplo' }))).toBe(false);
    expect(podeRegistrar(ambiente({ producao: false }))).toBe(false);
    expect(podeRegistrar(ambiente({ serviceWorker: undefined }))).toBe(false);
    await expect(registrarServiceWorker(ambiente({ serviceWorker: undefined }))).resolves.toBeNull();
  });

  test('se o registro falhar, o app segue sem service worker', async () => {
    const a = ambiente({ serviceWorker: { register: vi.fn(async () => { throw new Error('bloqueado'); }) } });
    await expect(registrarServiceWorker(a)).resolves.toBeNull();
  });
});
