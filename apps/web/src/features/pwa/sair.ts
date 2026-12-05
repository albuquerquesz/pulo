import type { Repository } from '@pulo/core/domain/types';

import { temAvisos } from '../app/conta';

const ESPERA_MAXIMA_MS = 3000;

/**
 * Ao sair da conta: tira este aparelho dos avisos (no servidor e no navegador) e limpa o cache do app.
 * Melhor esforço e com limite de tempo: nunca atrapalha o "Sair".
 */
export async function limparAvisosDoAparelho(repo: Repository): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const trabalho = (async () => {
    const registro = await navigator.serviceWorker.getRegistration('/');
    if (!registro) return;
    const inscricao = await registro.pushManager?.getSubscription();
    if (inscricao) {
      // O servidor primeiro (o cookie ainda vale); o navegador sempre, mesmo se o servidor falhar.
      if (temAvisos(repo)) await repo.unsubscribePush(inscricao.endpoint).catch(() => undefined);
      await inscricao.unsubscribe().catch(() => undefined);
    }
    registro.active?.postMessage('limpar-cache');
  })().catch(() => undefined);
  await Promise.race([trabalho, new Promise<void>((resolver) => setTimeout(resolver, ESPERA_MAXIMA_MS))]);
}
