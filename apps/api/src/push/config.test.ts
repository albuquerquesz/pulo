import { pushFromEnv } from './config';

const PUBLICA = 'B'.repeat(87);
const PRIVADA = JSON.stringify({ kty: 'EC', crv: 'P-256', x: 'abc_-', y: 'def_-', d: 'ghi_-' });
const base = { VAPID_PUBLIC_KEY: PUBLICA, VAPID_PRIVATE_KEY: PRIVADA, VAPID_SUBJECT: 'mailto:avisos@example.com' };

describe('pushFromEnv', () => {
  it('lê as três variáveis', () => {
    expect(pushFromEnv(base)).toEqual({
      publicKey: PUBLICA,
      privateJwk: { kty: 'EC', crv: 'P-256', x: 'abc_-', y: 'def_-', d: 'ghi_-' },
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
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: 'não é json' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: JSON.stringify({ kty: 'RSA', n: 'x' }) })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: JSON.stringify({ kty: 'EC', crv: 'P-256', x: 'a', y: 'b' }) })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_PRIVATE_KEY: 'null' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_SUBJECT: 'avisos@example.com' })).toBeNull();
    expect(pushFromEnv({ ...base, VAPID_SUBJECT: 'http://inseguro.example' })).toBeNull();
  });
});
