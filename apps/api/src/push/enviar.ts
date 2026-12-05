import { buildPushPayload } from '@block65/webcrypto-web-push';
import { PUSH } from '@pulo/core/config/push';
import type { Db } from '@pulo/db';
import type { PushSettings } from './config';

/** O que o service worker recebe e mostra (veja apps/web/public/sw.js). Curto e sem dado sensível: a tela de bloqueio mostra o texto. */
export type AvisoPush = {
  /** Tipo do aviso: vira a `tag` da notificação (um aviso novo do mesmo tipo substitui o antigo) e o `Topic` no serviço de push. */
  type: string;
  title: string;
  body: string;
  /** Caminho dentro do app que o toque abre. */
  url: string;
};

/** A inscrição como o envio precisa dela. */
export type InscricaoParaEnvio = { endpoint: string; p256dh: string; auth: string };

export type ResultadoDoEnvio =
  /** O serviço de push aceitou (2xx). */
  | { tipo: 'enviado'; status: number }
  /** 404 ou 410: o navegador descartou a inscrição; ela nunca mais vai funcionar. */
  | { tipo: 'expirada'; status: number }
  /** Qualquer outra recusa ou falha de rede (`status` 0): tenta de novo no próximo ciclo. */
  | { tipo: 'falhou'; status: number };

/** O `fetch` do Workers (ou um falso nos testes). */
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const TEMPO_LIMITE_MS = 10_000;

/** Cifra o aviso para o aparelho, assina com a chave VAPID e entrega ao serviço de push. Nunca lança: erro vira `falhou`. */
export async function enviarAviso(
  push: PushSettings,
  inscricao: InscricaoParaEnvio,
  aviso: AvisoPush,
  fetcher: Fetcher = fetch,
): Promise<ResultadoDoEnvio> {
  try {
    // RFC 8291 (aes128gcm) e RFC 8292 (vapid): o formato que todos os serviços aceitam, inclusive o da Apple.
    const pedido = await buildPushPayload(
      { data: aviso, options: { ttl: PUSH.ttlSeconds, urgency: 'normal', topic: topicoDe(aviso.type) } },
      { endpoint: inscricao.endpoint, expirationTime: null, keys: { p256dh: inscricao.p256dh, auth: inscricao.auth } },
      { subject: push.subject, publicKey: push.publicKey, privateKey: push.privateKey },
    );
    // Sem seguir redirecionamento: um serviço de push de verdade responde direto.
    const resposta = await fetcher(inscricao.endpoint, { ...pedido, redirect: 'manual', signal: AbortSignal.timeout(TEMPO_LIMITE_MS) });
    // O corpo da resposta não é usado; solta a conexão.
    void resposta.body?.cancel().catch(() => undefined);
    if (resposta.status >= 200 && resposta.status < 300) return { tipo: 'enviado', status: resposta.status };
    if (resposta.status === 404 || resposta.status === 410) return { tipo: 'expirada', status: resposta.status };
    return { tipo: 'falhou', status: resposta.status };
  } catch (erro) {
    // Só o tipo do erro vai ao log: a mensagem pode trazer o endereço da inscrição.
    console.error('push: erro ao enviar', erro instanceof Error ? erro.name : 'desconhecido');
    return { tipo: 'falhou', status: 0 };
  }
}

/** `Topic` (RFC 8030): até 32 caracteres do alfabeto base64url. */
function topicoDe(tipo: string): string {
  return tipo.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || 'aviso';
}

export type ResumoDoEnvio = { enviados: number; expiradas: number; falhas: number };

/**
 * Envia o aviso a todos os aparelhos ativos da pessoa e atualiza o estado de cada um: sucesso zera as falhas;
 * 404 e 410 expiram na hora; outra falha conta e, depois de `PUSH.maxFailures` seguidas, expira.
 */
export async function enviarParaPessoa(
  { db, push, now, fetcher }: { db: Db; push: PushSettings; now: () => number; fetcher?: Fetcher },
  userId: string,
  aviso: AvisoPush,
): Promise<ResumoDoEnvio> {
  const aparelhos = await db.pushSubscription.findMany({
    where: { userId, status: 'ativa' },
    select: { id: true, endpoint: true, p256dh: true, auth: true, failureCount: true },
    orderBy: { createdAt: 'asc' },
  });
  const resumo: ResumoDoEnvio = { enviados: 0, expiradas: 0, falhas: 0 };
  await Promise.all(
    aparelhos.map(async (aparelho) => {
      const resultado = await enviarAviso(push, aparelho, aviso, fetcher);
      const quando = new Date(now());
      if (resultado.tipo === 'enviado') {
        resumo.enviados += 1;
        await db.pushSubscription.update({ where: { id: aparelho.id }, data: { failureCount: 0, lastSuccessAt: quando }, select: { id: true } });
        return;
      }
      if (resultado.tipo === 'expirada') {
        resumo.expiradas += 1;
        await db.pushSubscription.update({ where: { id: aparelho.id }, data: { status: 'expirada', lastFailureAt: quando }, select: { id: true } });
        return;
      }
      resumo.falhas += 1;
      const falhas = aparelho.failureCount + 1;
      await db.pushSubscription.update({
        where: { id: aparelho.id },
        data: { failureCount: falhas, lastFailureAt: quando, ...(falhas >= PUSH.maxFailures ? { status: 'expirada' as const } : {}) },
        select: { id: true },
      });
    }),
  );
  return resumo;
}

/** Aviso do botão "Enviar teste" do Perfil. */
export const avisoDeTeste = (): AvisoPush => ({
  type: 'teste',
  title: 'Pulo',
  body: 'Teste de aviso: tudo certo por aqui.',
  url: '/perfil',
});
