/**
 * Decisões do aviso por push (Web Push). Fica fora de `decisions.ts` (contrato somente leitura); se o Victor preferir,
 * os valores migram para lá. Valores marcados "proposta" ainda não foram confirmados.
 */
export const PUSH = {
  /** Aparelhos ativos por pessoa. Proposta. */
  maxDevices: 10,
  /** Falhas seguidas no envio até a inscrição virar `expirada`. Proposta. */
  maxFailures: 5,
  /** Tamanho máximo do endereço da inscrição (o navegador escolhe; o do Chrome tem cerca de 200). */
  endpointMaxChars: 2048,
  userAgentMaxChars: 255,
  /**
   * Serviços de push conhecidos (sufixo do host). O servidor envia a mensagem para o endereço que o navegador entregou,
   * então só aceitamos endereços destes serviços: sem isso, a API poderia ser usada para chamar qualquer site.
   * Chrome, Edge e Samsung (FCM), Firefox (autopush), Safari (APNs) e o Edge antigo (WNS).
   */
  allowedHostSuffixes: ['fcm.googleapis.com', 'push.services.mozilla.com', 'web.push.apple.com', 'notify.windows.com'],
  /** Espera mínima entre dois avisos de teste da mesma pessoa, em segundos. Proposta. */
  testIntervalSeconds: 30,
  /** Vida de um aviso no serviço de push, em segundos. Lembrete atrasado perde o sentido. Proposta. */
  ttlSeconds: 6 * 60 * 60,
} as const;

/** O endereço é HTTPS e de um serviço de push conhecido? */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH.allowedHostSuffixes.some((sufixo) => host === sufixo || host.endsWith(`.${sufixo}`));
}
