import { posicaoDoAviso } from './useFimDoFoco';

describe('aviso do fim do foco', () => {
  test('com espaço, fica acima do sapo', () => {
    const { acima, estilo } = posicaoDoAviso({ x: 160, y: 400, base: 520 });
    expect(acima).toBe(true);
    expect(estilo.top).toBe('400px');
  });

  test('perto do seletor de cômodo, desce para baixo do sapo em vez de cobrir o rosto', () => {
    const { acima, estilo } = posicaoDoAviso({ x: 60, y: 250, base: 360 });
    expect(acima).toBe(false);
    expect(estilo.top).toBe('min(368px, calc(100% - 6rem))');
    expect(estilo.left).toBe('clamp(7.5rem, 60px, calc(100% - 7.5rem))');
  });
});
