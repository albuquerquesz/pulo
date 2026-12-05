/** O que o registro do service worker precisa saber do navegador (injetável nos testes). */
export type AmbienteDoNavegador = {
  serviceWorker?: Pick<ServiceWorkerContainer, 'register'>;
  protocolo: string;
  hostname: string;
  /** `import.meta.env.PROD`: em desenvolvimento o service worker fica desligado para não atrapalhar o HMR. */
  producao: boolean;
};

const CAMINHO = '/sw.js';

/** Service worker só funciona em HTTPS ou em localhost, e só registramos no build de produção. */
export function podeRegistrar(ambiente: AmbienteDoNavegador): boolean {
  if (!ambiente.producao || !ambiente.serviceWorker) return false;
  return ambiente.protocolo === 'https:' || ambiente.hostname === 'localhost' || ambiente.hostname === '127.0.0.1';
}

/** Registra `/sw.js` no escopo da raiz. Devolve `null` quando não dá ou quando o registro falha (o app segue normal sem ele). */
export async function registrarServiceWorker(ambiente: AmbienteDoNavegador): Promise<ServiceWorkerRegistration | null> {
  if (!podeRegistrar(ambiente) || !ambiente.serviceWorker) return null;
  try {
    return await ambiente.serviceWorker.register(CAMINHO, { scope: '/' });
  } catch {
    return null;
  }
}

/** O ambiente real do navegador. Só chame dentro de `useEffect` (no servidor não há `window`). */
export function ambienteAtual(): AmbienteDoNavegador {
  return {
    serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
    protocolo: window.location.protocol,
    hostname: window.location.hostname,
    producao: import.meta.env.PROD,
  };
}
