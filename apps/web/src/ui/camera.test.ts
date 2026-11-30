import { arrastar, cameraInicial, enquadrar, pontoNaCena, viewBoxDe, zoomNoPonto, type LimitesDaCamera } from './camera';

const LIMITES: LimitesDaCamera = { cx: 400, cy: 400, w: 1400, wEstreito: 760, min: 450, max: 2400, x0: -300, x1: 1100, y0: -200, y1: 900 };
const CAIXA = { left: 10, top: 20, width: 1000, height: 500 };

describe('câmera', () => {
  test('começa mais perto em contêiner estreito', () => {
    expect(cameraInicial(LIMITES, { largura: 1000, altura: 500 }).w).toBe(1400);
    expect(cameraInicial(LIMITES, { largura: 390, altura: 700 }).w).toBe(760);
  });

  test('em contêiner baixo, afasta até caber a altura mínima', () => {
    const limites = { ...LIMITES, hMinima: 900 };
    expect(cameraInicial(limites, { largura: 1000, altura: 500 }).w).toBe(1800);
    expect(cameraInicial(limites, { largura: 390, altura: 700 }).w).toBe(760);
    expect(cameraInicial(limites, { largura: 1000, altura: 200 }).w).toBe(LIMITES.max);
  });

  test('o viewBox segue a proporção do contêiner', () => {
    expect(viewBoxDe({ cx: 400, cy: 400, w: 1000 }, { largura: 1000, altura: 500 })).toBe('-100 150 1000 500');
  });

  test('enquadra o que está fora da vista, sem passar dos limites', () => {
    const camera = { cx: 400, cy: 400, w: 1000 };
    const aVista = { left: 100, top: 100, width: 80, height: 80 };
    expect(enquadrar(camera, LIMITES, CAIXA, aVista)).toBe(camera);
    // 100 px além da borda direita (folga de 16): a câmera vai para a direita.
    expect(enquadrar(camera, LIMITES, CAIXA, { ...aVista, left: 1030 }).cx).toBe(516);
    expect(enquadrar(camera, LIMITES, CAIXA, { ...aVista, left: -90 }).cx).toBe(284);
    expect(enquadrar(camera, LIMITES, CAIXA, { ...aVista, left: 9000 }).cx).toBe(LIMITES.x1);
  });

  test('traz o que está sob um controle para a área livre', () => {
    const camera = { cx: 400, cy: 400, w: 1000 };
    // Uma faixa por cima da cena, de 100 px a 200 px abaixo do topo dela.
    const faixa = { left: 10, top: 120, width: 1000, height: 100 };
    const coberto = { left: 100, top: 130, width: 80, height: 80 };
    // A maior área livre começa em y = 220; com a folga, o alvo desce até 236.
    expect(enquadrar(camera, LIMITES, CAIXA, coberto, [faixa]).cy).toBe(400 - (236 - 130));
  });

  test('o que não cabe na área livre fica no meio dela', () => {
    const camera = { cx: 400, cy: 400, w: 1000 };
    const faixa = { left: 10, top: 20, width: 1000, height: 300 };
    // Área livre de 320 a 520 (meio em 420); o alvo, de 300 px, tem o meio em 270.
    expect(enquadrar(camera, LIMITES, CAIXA, { left: 460, top: 120, width: 100, height: 300 }, [faixa]).cy).toBe(250);
  });

  test('o zoom mantém o ponto sob o ponteiro', () => {
    const camera = { cx: 400, cy: 400, w: 1400 };
    const ponteiro = { x: 260, y: 120 };
    const antes = pontoNaCena(camera, CAIXA, ponteiro);
    const depois = zoomNoPonto(camera, LIMITES, CAIXA, ponteiro, 1 / 1.1);
    expect(depois.w).toBeCloseTo(1400 / 1.1);
    expect(pontoNaCena(depois, CAIXA, ponteiro).x).toBeCloseTo(antes.x);
    expect(pontoNaCena(depois, CAIXA, ponteiro).y).toBeCloseTo(antes.y);
  });

  test('o zoom respeita o mínimo e o máximo', () => {
    const camera = { cx: 400, cy: 400, w: 1400 };
    expect(zoomNoPonto(camera, LIMITES, CAIXA, { x: 0, y: 0 }, 0.01).w).toBe(450);
    expect(zoomNoPonto(camera, LIMITES, CAIXA, { x: 0, y: 0 }, 100).w).toBe(2400);
  });

  test('o zoom não leva o centro para além das bordas', () => {
    const depois = zoomNoPonto({ cx: 1100, cy: 900, w: 1400 }, LIMITES, CAIXA, { x: 10, y: 20 }, 1.5);
    expect(depois.cx).toBeLessThanOrEqual(LIMITES.x1);
    expect(depois.cy).toBeLessThanOrEqual(LIMITES.y1);
  });

  test('arrastar anda na escala da tela e para nas bordas', () => {
    const camera = { cx: 400, cy: 400, w: 2000 };
    expect(arrastar(camera, LIMITES, 1000, 50, -25)).toEqual({ cx: 300, cy: 450, w: 2000 });
    expect(arrastar(camera, LIMITES, 1000, 9999, -9999)).toEqual({ cx: -300, cy: 900, w: 2000 });
  });

  test('fora dos limites, o arrasto não salta: volta aos poucos e não vai mais para fora', () => {
    const fora = { cx: 400, cy: LIMITES.y0 - 200, w: 2000 };
    expect(arrastar(fora, LIMITES, 1000, 0, 10).cy).toBe(LIMITES.y0 - 200);
    expect(arrastar(fora, LIMITES, 1000, 0, -10).cy).toBe(LIMITES.y0 - 180);
  });
});
