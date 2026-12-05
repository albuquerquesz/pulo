/*
 * Service worker do Pulo (feito à mão, sem biblioteca). Escopo: a raiz do site.
 *
 * Regras de segurança, todas cobertas por apps/web/src/features/pwa/sw.test.ts:
 * - A API nunca passa por aqui: outra origem ou /api/* seguem direto para a rede, sem cache.
 * - O HTML (renderizado pelo Worker) nunca é guardado. Sem rede, a navegação mostra /offline.html.
 * - Só se guarda resposta 200 e do mesmo site, e só de /assets/* (arquivos do build com hash no nome).
 * - Toda notificação recebida é mostrada: o Safari revoga a permissão de quem recebe push e não mostra nada.
 */

const VERSAO = 'pulo-v1';
const PAGINA_OFFLINE = '/offline.html';
const PRE_CACHE = [PAGINA_OFFLINE, '/icon-192.png', '/icon-512.png', '/favicon.png'];
const ARQUIVOS_DO_BUILD = /^\/assets\//;
const TITULO_PADRAO = 'Pulo';
const ICONE = '/icon-192.png';

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSAO).then((cache) => cache.addAll(PRE_CACHE)));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((nome) => nome !== VERSAO).map((nome) => caches.delete(nome))))
      .then(() => self.clients.claim()),
  );
});

// O app avisa "Atualizar" quando há uma versão nova esperando; só então ela assume.
self.addEventListener('message', (evento) => {
  if (evento.data === 'pular-espera') self.skipWaiting();
  if (evento.data === 'limpar-cache') evento.waitUntil(caches.delete(VERSAO).then(() => caches.open(VERSAO)).then((cache) => cache.addAll(PRE_CACHE)));
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  // Outra origem (a API fica em outro domínio) e /api/*: nunca interceptar.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (pedido.mode === 'navigate') {
    evento.respondWith(fetch(pedido).catch(() => caches.match(PAGINA_OFFLINE)));
    return;
  }
  if (ARQUIVOS_DO_BUILD.test(url.pathname)) {
    evento.respondWith(doCacheOuDaRede(pedido));
  }
});

async function doCacheOuDaRede(pedido) {
  const guardado = await caches.match(pedido);
  if (guardado) return guardado;
  const resposta = await fetch(pedido);
  if (resposta.status === 200 && resposta.type === 'basic') {
    const copia = resposta.clone();
    const cache = await caches.open(VERSAO);
    await cache.put(pedido, copia);
  }
  return resposta;
}

/** Só aceita caminho do próprio site; qualquer outra coisa abre a raiz. */
function destinoSeguro(valor) {
  if (typeof valor !== 'string') return '/';
  try {
    const url = new URL(valor, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : '/';
  } catch {
    return '/';
  }
}

self.addEventListener('push', (evento) => {
  let dados = {};
  try {
    dados = evento.data ? evento.data.json() : {};
  } catch {
    dados = {};
  }
  const texto = (valor) => (typeof valor === 'string' ? valor : undefined);
  const titulo = texto(dados.title) || TITULO_PADRAO;
  const opcoes = {
    body: texto(dados.body),
    icon: ICONE,
    tag: texto(dados.type),
    data: { url: destinoSeguro(dados.url) },
  };
  // Sempre mostra algo (regra do Safari), mesmo com o corpo inválido.
  evento.waitUntil(self.registration.showNotification(titulo, opcoes));
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = destinoSeguro(evento.notification.data && evento.notification.data.url);
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      const aberta = janelas.find((janela) => new URL(janela.url).origin === self.location.origin);
      if (!aberta) return self.clients.openWindow(destino);
      return aberta.focus().then((foco) => (foco && foco.navigate ? foco.navigate(destino) : undefined));
    }),
  );
});
