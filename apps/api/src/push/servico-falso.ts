// Apoio só para os testes: um "serviço de push" e um "aparelho" falsos, para provar o envio de ponta a ponta sem rede.
// O aparelho tem as chaves de uma inscrição de verdade (P-256 e segredo de autenticação); o serviço confere a assinatura
// VAPID (RFC 8292) e decifra a mensagem como o navegador faria (RFC 8291, aes128gcm, RFC 8188).
import type { Fetcher } from './enviar';

type Bytes = Uint8Array<ArrayBuffer>;

const b64u = {
  de: (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url'),
  para: (texto: string): Bytes => new Uint8Array(Buffer.from(texto, 'base64url')),
};
const texto = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const bytesDe = (valor: string): Bytes => new TextEncoder().encode(valor);
const juntar = (...partes: Uint8Array[]): Bytes => {
  const saida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let ponta = 0;
  for (const p of partes) {
    saida.set(p, ponta);
    ponta += p.length;
  }
  return saida;
};

/** Um par de chaves P-256 novo: a chave pública crua (65 bytes) e a privada em JWK. */
export async function gerarChavesP256() {
  const par = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publica = new Uint8Array(await crypto.subtle.exportKey('raw', par.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', par.privateKey);
  return { publica, jwk, privada: par.privateKey };
}

/** O que a configuração VAPID do servidor precisa: chave pública (65 bytes) e privada (32 bytes), as duas em base64url. */
export async function gerarChavesVapid() {
  const { publica, jwk } = await gerarChavesP256();
  if (!jwk.d) throw new Error('JWK sem a chave privada');
  return { publicKey: b64u.de(publica), privateKey: jwk.d };
}

export type AparelhoFalso = Awaited<ReturnType<typeof criarAparelhoFalso>>;

/** O navegador de mentira: guarda as chaves da inscrição e sabe decifrar o que chega. */
export async function criarAparelhoFalso(endpoint: string) {
  const chaves = await gerarChavesP256();
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    endpoint,
    inscricao: { endpoint, keys: { p256dh: b64u.de(chaves.publica), auth: b64u.de(auth) } },
    /** Decifra o corpo `aes128gcm` (RFC 8291) como o navegador faria. Lança se a mensagem não for para este aparelho. */
    async decifrar(corpo: Bytes): Promise<string> {
      const sal = corpo.slice(0, 16);
      const tamanhoDoId = corpo[20] ?? 0;
      const chaveDoServidor = corpo.slice(21, 21 + tamanhoDoId);
      const cifrado = corpo.slice(21 + tamanhoDoId);
      const publicaDoServidor = await crypto.subtle.importKey('raw', chaveDoServidor, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: publicaDoServidor }, chaves.privada, 256));
      const hkdf = async (chave: Bytes, salt: Bytes, info: Bytes, bits: number) =>
        new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', chave, 'HKDF', false, ['deriveBits']), bits));
      const material = await hkdf(segredo, auth, juntar(bytesDe('WebPush: info\0'), chaves.publica, chaveDoServidor), 256);
      const cek = await hkdf(material, sal, bytesDe('Content-Encoding: aes128gcm\0'), 128);
      const nonce = await hkdf(material, sal, bytesDe('Content-Encoding: nonce\0'), 96);
      const chaveAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
      const aberto = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, chaveAes, cifrado));
      // Registro final: dados, delimitador 0x02 e zeros de enchimento.
      let fim = aberto.length;
      while (fim > 0 && aberto[fim - 1] === 0) fim -= 1;
      if (aberto[fim - 1] !== 2) throw new Error('registro final sem delimitador');
      return texto(aberto.slice(0, fim - 1));
    },
  };
}

export type PedidoRecebido = { endpoint: string; ttl: string | null; codificacao: string | null; urgency: string | null; topic: string | null; mensagem: unknown; vapid: { aud: unknown; sub: unknown; exp: unknown } };

/**
 * O serviço de push de mentira: confere a assinatura VAPID com a chave pública, decifra o corpo para o aparelho e
 * responde com o status combinado. Devolve o `Fetcher` que o envio usa e o que cada pedido trouxe.
 */
export function criarServicoFalso(opcoes: { publicKey: string; aparelhos: AparelhoFalso[]; status?: (endpoint: string, n: number) => number | Error }) {
  const recebidos: PedidoRecebido[] = [];
  const iniciosDePedidos: RequestInit[] = [];
  const contagem = new Map<string, number>();
  const fetcher: Fetcher = async (url, init) => {
    iniciosDePedidos.push(init);
    const aparelho = opcoes.aparelhos.find((a) => a.endpoint === url);
    if (!aparelho) return new Response(null, { status: 404 });
    const n = (contagem.get(url) ?? 0) + 1;
    contagem.set(url, n);
    const combinado = opcoes.status?.(url, n);
    if (combinado instanceof Error) throw combinado;
    if (combinado !== undefined && combinado >= 400) return new Response(null, { status: combinado });

    const cabecalhos = new Headers(init.headers);
    const autorizacao = cabecalhos.get('authorization') ?? '';
    // RFC 8292: `vapid t=<jwt>, k=<chave pública>`. O esquema antigo `WebPush <jwt>` a Apple não aceita.
    const jwt = /^vapid t=([\w-]+\.[\w-]+\.[\w-]+), k=([\w-]+)$/.exec(autorizacao);
    const chave = jwt?.[2];
    if (!jwt?.[1] || chave !== opcoes.publicKey) return new Response('sem VAPID', { status: 401 });
    // O corpo precisa ser o formato aes128gcm (RFC 8291).
    if (cabecalhos.get('content-encoding') !== 'aes128gcm') return new Response('codificação não aceita', { status: 400 });
    const [cabeca, carga, assinatura] = jwt[1].split('.') as [string, string, string];
    const chavePublica = await crypto.subtle.importKey('raw', b64u.para(opcoes.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const valida = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, chavePublica, b64u.para(assinatura), bytesDe(`${cabeca}.${carga}`));
    if (!valida) return new Response('assinatura VAPID inválida', { status: 403 });
    const claims = JSON.parse(texto(b64u.para(carga))) as { aud: unknown; sub: unknown; exp: unknown };

    const corpo = new Uint8Array(init.body as Uint8Array);
    const mensagem = JSON.parse(await aparelho.decifrar(corpo)) as unknown;
    recebidos.push({
      endpoint: url,
      ttl: cabecalhos.get('ttl'),
      codificacao: cabecalhos.get('content-encoding'),
      urgency: cabecalhos.get('urgency'),
      topic: cabecalhos.get('topic'),
      mensagem,
      vapid: claims,
    });
    return new Response(null, { status: 201 });
  };
  return { fetcher, recebidos, iniciosDePedidos };
}
