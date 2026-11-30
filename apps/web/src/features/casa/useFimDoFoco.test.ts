import { cruzam } from '@/ui/retangulos';

import { posicaoDoAviso } from './useFimDoFoco';

const QUADRO = { largura: 320, altura: 500 };
const AVISO = { largura: 200, altura: 60 };
const na = (ponto: { left: number; top: number }) => ({ ...ponto, width: AVISO.largura, height: AVISO.altura });

describe('aviso do fim do foco', () => {
  const sapo = { left: 100, top: 250, width: 120, height: 100 };

  test('com espaço, fica acima do sapo', () => {
    expect(posicaoDoAviso(QUADRO, sapo, AVISO, [])).toEqual({ left: 60, top: 142 });
  });

  test('com um controle acima, desce para baixo do sapo', () => {
    const seletor = { left: 0, top: 140, width: 320, height: 60 };
    expect(posicaoDoAviso(QUADRO, sapo, AVISO, [seletor])).toEqual({ left: 60, top: 358 });
  });

  test('sem acima nem abaixo, vai para o lado', () => {
    const quadro = { largura: 900, altura: 400 };
    const cobertos = [
      { left: 300, top: 0, width: 300, height: 220 },
      { left: 300, top: 355, width: 300, height: 45 },
    ];
    const meio = { left: 390, top: 250, width: 120, height: 100 };
    expect(posicaoDoAviso(quadro, meio, AVISO, cobertos)).toEqual({ left: 182, top: 250 });
  });

  test('sem candidato, fica no meio da área livre, fora dos controles', () => {
    const cobertos = [
      { left: 0, top: 0, width: 320, height: 200 },
      { left: 0, top: 400, width: 320, height: 100 },
    ];
    const lugar = posicaoDoAviso(QUADRO, sapo, AVISO, cobertos);
    expect(lugar).toEqual({ left: 60, top: 270 });
    expect(cobertos.some((c) => cruzam(c, na(lugar)))).toBe(false);
  });

  test('sem candidato, prefere uma área livre que também deixe o sapo de fora', () => {
    // Acima há um controle, abaixo não cabe, à esquerda sai da tela e à direita há outro controle.
    const cobertos = [
      { left: 0, top: 0, width: 600, height: 60 },
      { left: 228, top: 100, width: 372, height: 100 },
    ];
    const baixo = { left: 100, top: 120, width: 120, height: 100 };
    const lugar = posicaoDoAviso({ largura: 600, altura: 280 }, baixo, AVISO, cobertos);
    expect(cruzam(baixo, na(lugar))).toBe(false);
    expect(cobertos.some((c) => cruzam(c, na(lugar)))).toBe(false);
  });
});
