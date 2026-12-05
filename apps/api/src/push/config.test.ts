import { pushFromEnv } from './config';

const PUBLICA = 'B'.repeat(87);
const PRIVADA = 'p'.repeat(43);
const base = { VAPID_PUBLIC_KEY: PUBLICA, VAPID_PRIVATE_KEY: PRIVADA, VAPID_SUBJECT: 'mailto:avisos@example.com' };

describe('pushFromEnv', () => {
  it('lê as três variáveis', () => {
    expect(pushFromEnv(base)).toEqual({
      publicKey: PUBLICA,
      privateKey: PRIVADA,
      subject: 'mailto:avisos@example.com',
    });
  });

  it('aceita contato em https', () => {
    expect(pushFromEnv({ ...base, VAPID_SUBJECT: 'https://pulo.example/contato' })).not.toBeNull();
  });

  it('desliga o push (null) se faltar qualquer variável', () => {
    expect(pushFromEnv({})).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PUBLIC_KEY: undefined })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: '' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_SUBJECT: undefined })).toBeNull();
  });

  it('desliga o push se algo estiver malformado, sem lançar erro e sem repetir o valor', () => {
    expect(pushFromEnv({ ...base, VAPID_PUBLIC_KEY: 'curta' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PUBLIC_KEY: `${'B'.repeat(86)}!` })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: 'curta' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: `${'p'.repeat(42)}!` })).toBeNull();
    // O formato antigo da chave privada (JSON) não vale mais.
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: JSON.stringify({ kty: 'EC', crv: 'P-256', x: 'a', y: 'b', d: 'c' }) })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_SUBJECT: 'avisos@example.com' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_SUBJECT: 'http://inseguro.example' })).toBeNull();
  });
});
