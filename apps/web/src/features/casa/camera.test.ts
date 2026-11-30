import { arrastar } from '@/ui/camera';

import { CAMERA } from './camera';

const ABERTURA = { cx: CAMERA.cx, cy: CAMERA.cy, w: CAMERA.wEstreito };

test('arrastar até o limite mantém o meio do quarto na tela', () => {
  for (const sentido of [9999, -9999]) {
    const { cx, cy, w } = arrastar(ABERTURA, CAMERA, 320, sentido, sentido);
    expect(Math.abs(cx - CAMERA.cx)).toBeLessThan(w / 2);
    expect(Math.abs(cy - CAMERA.cy)).toBeLessThan(w / 2);
  }
});
