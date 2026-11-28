import { DEFAULT_GUIA } from '@pulo/core/domain/user-metadata';

import { dicaDaTela, guiaValeParaConta, GUIA_VALE_DESDE, passoAtual, progressoDoGuia } from './logic';

const usuario = (createdAt: number) => ({ id: 'u', frogName: 'Pulo', timezone: 'America/Sao_Paulo', dayStartMinutes: 420, dayEndMinutes: 1320, theme: 'sistema' as const, reduceMotion: false, createdAt });

describe('primeiros pulos', () => {
  test('cada passo se risca pelo que a pessoa fez, e o atual é o primeiro por fazer', () => {
    const nada = progressoDoGuia({ habito: false, foco: false, loja: false });
    expect(nada.feitos).toBe(0);
    expect(passoAtual(nada)).toBe('habito');
    const doisFeitos = progressoDoGuia({ habito: true, foco: false, loja: true });
    expect(doisFeitos.feitos).toBe(2);
    expect(doisFeitos.completo).toBe(false);
    expect(passoAtual(doisFeitos)).toBe('foco');
    const tudo = progressoDoGuia({ habito: true, foco: true, loja: true });
    expect(tudo.completo).toBe(true);
    expect(passoAtual(tudo)).toBeNull();
  });

  test('só vale para contas criadas depois do lançamento do guia', () => {
    expect(guiaValeParaConta(usuario(GUIA_VALE_DESDE))).toBe(true);
    expect(guiaValeParaConta(usuario(GUIA_VALE_DESDE - 1))).toBe(false);
  });

  test('a dica de cada tela aparece uma vez e some com o guia dispensado', () => {
    expect(dicaDaTela('/casa', DEFAULT_GUIA)).toBe('casa');
    expect(dicaDaTela('/casa', { ...DEFAULT_GUIA, dicas: ['casa'] })).toBeNull();
    expect(dicaDaTela('/', DEFAULT_GUIA)).toBeNull();
    expect(dicaDaTela('/metas', { ...DEFAULT_GUIA, estado: 'dispensado' })).toBeNull();
  });
});
