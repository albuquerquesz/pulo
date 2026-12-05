/** Chave privada VAPID no formato JWK (curva P-256), como a biblioteca de envio pede. */
export type VapidPrivateJwk = { kty: 'EC'; crv: 'P-256'; x: string; y: string; d: string };

/** Tudo o que o envio de push precisa. `null` quando o ambiente não configurou: os avisos ficam desligados, o resto da API segue. */
export type PushSettings = {
  /** Chave pública (base64url, 65 bytes): é o `applicationServerKey` que o navegador usa. Não é segredo. */
  publicKey: string;
  /** Chave privada: secret do Worker, nunca vai ao app, ao log nem ao repositório. */
  privateJwk: VapidPrivateJwk;
  /** Contato que o serviço de push vê (`mailto:` ou URL https). */
  subject: string;
};

/** Variáveis de ambiente do push. A privada é secret (`wrangler secret put VAPID_PRIVATE_KEY`); as outras duas são `vars`. */
export type PushEnv = {
  VAPID_PUBLIC_KEY?: string | undefined;
  VAPID_PRIVATE_KEY?: string | undefined;
  VAPID_SUBJECT?: string | undefined;
};

const BASE64URL = /^[A-Za-z0-9_-]+$/;

function lerJwk(texto: string): VapidPrivateJwk | null {
  try {
    const jwk: unknown = JSON.parse(texto);
    if (typeof jwk !== 'object' || jwk === null) return null;
    const { kty, crv, x, y, d } = jwk as Record<string, unknown>;
    const ok = (v: unknown): v is string => typeof v === 'string' && BASE64URL.test(v);
    if (kty !== 'EC' || crv !== 'P-256' || !ok(x) || !ok(y) || !ok(d)) return null;
    return { kty, crv, x, y, d };
  } catch {
    return null;
  }
}

/** Lê as variáveis. Qualquer uma ausente ou malformada desliga o push (nunca derruba a API). */
export function pushFromEnv(env: PushEnv): PushSettings | null {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privada, VAPID_SUBJECT: subject } = env;
  if (!publicKey || !privada || !subject) return null;
  if (!BASE64URL.test(publicKey) || publicKey.length !== 87) return null;
  if (!/^(mailto:[^@\s]+@[^@\s]+|https:\/\/\S+)$/.test(subject)) return null;
  const privateJwk = lerJwk(privada);
  return privateJwk ? { publicKey, privateJwk, subject } : null;
}
