import { PUSH, isAllowedPushEndpoint } from './push';

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
    'https://FCM.GOOGLEAPIS.COM/x',
  ])('aceita %s', (url) => expect(isAllowedPushEndpoint(url)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/x',
    'https://example.com/x',
    'https://fcm.googleapis.com.golpe.example/x',
    'https://notfcm.googleapis.com.example/x',
    'https://xfcm.googleapis.com/x',
    'https://u:p@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:444/x',
    'https://127.0.0.1/x',
    'ftp://fcm.googleapis.com/x',
    '',
    'não é endereço',
  ])('recusa %s', (url) => expect(isAllowedPushEndpoint(url)).toBe(false));

  it('só lista serviços de push, em minúsculas e sem barra', () => {
    for (const sufixo of PUSH.allowedHostSuffixes) expect(sufixo).toMatch(/^[a-z0-9.-]+$/);
  });
});
