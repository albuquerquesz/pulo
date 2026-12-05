// Gera um par de chaves VAPID (P-256) para o Web Push e imprime no terminal. NÃO grava nada em arquivo.
//   node apps/api/scripts/gerar-chaves-vapid.mjs
// Guarde a chave privada só como secret do Worker (`npx wrangler secret put VAPID_PRIVATE_KEY`, dentro de apps/api)
// ou em apps/api/.dev.vars (ignorado pelo git). A pública não é segredo (vai em `vars`). Nunca coloque a privada no repositório.
import { webcrypto } from 'node:crypto';

const { subtle } = webcrypto;
const par = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const publica = Buffer.from(await subtle.exportKey('raw', par.publicKey)).toString('base64url');
const { d } = await subtle.exportKey('jwk', par.privateKey);

console.log('Chaves VAPID novas (mostradas só aqui, uma vez):\n');
console.log(`VAPID_PUBLIC_KEY=${publica}`);
console.log(`VAPID_PRIVATE_KEY=${d}`);
console.log('\nVAPID_SUBJECT: um contato do projeto, como mailto:avisos@seudominio.com ou https://seudominio.com/contato');
