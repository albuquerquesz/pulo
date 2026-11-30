import { lugarDoAviso, type TelaDoAviso } from './lugarDoAviso';

const CELULAR: TelaDoAviso = {
  janela: { largura: 390, altura: 844 },
  largo: false,
  menu: { left: 0, top: 780, width: 390, height: 64 },
  botoes: [],
};
const COMPUTADOR: TelaDoAviso = {
  janela: { largura: 1280, altura: 720 },
  largo: true,
  barraLateral: { left: 0, top: 0, width: 312, height: 720 },
  botoes: [],
};

describe('lugar do aviso', () => {
  test('no celular, logo acima do menu', () => {
    expect(lugarDoAviso(CELULAR, 56)).toEqual({ left: 16, width: 358, bottom: 76 });
  });

  test('no celular com painel aberto, logo acima dele', () => {
    const painel = { left: 0, top: 400, width: 390, height: 380 };
    expect(lugarDoAviso({ ...CELULAR, painel }, 56).bottom).toBe(456);
  });

  test('no computador, no meio do espaço à direita da barra', () => {
    expect(lugarDoAviso(COMPUTADOR, 56)).toEqual({ left: 508, width: 576, bottom: 24 });
  });

  test('com painel à direita, não cobre nem a barra nem o painel', () => {
    const painel = { left: 860, top: 32, width: 380, height: 640 };
    const { left, width } = lugarDoAviso({ ...COMPUTADOR, painel }, 56);
    expect(left).toBe(328);
    expect(left + width).toBe(844);
  });

  test('sobe acima do botão no caminho', () => {
    const botao = { left: 300, top: 670, width: 80, height: 90 };
    expect(lugarDoAviso({ ...CELULAR, botoes: [botao] }, 56).bottom).toBe(844 - 658);
  });

  test('botão fora do caminho não mexe no aviso', () => {
    const botao = { left: 1140, top: 600, width: 80, height: 90 };
    expect(lugarDoAviso({ ...COMPUTADOR, botoes: [botao] }, 56).bottom).toBe(24);
  });
});
