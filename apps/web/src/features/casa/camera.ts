import type { LimitesDaCamera } from '@/ui';

/**
 * A câmera do quarto, com a abertura do rascunho.
 * O centro não sai do miolo do cômodo, então a maior parte dele fica à vista.
 */
export const CAMERA: LimitesDaCamera = { cx: 400, cy: 400, w: 1400, wEstreito: 760, min: 450, max: 2400, x0: 150, x1: 650, y0: 200, y1: 600 };

/** Para o foco do teclado o centro pode ir até as bordas do quarto: um móvel do canto sai de baixo da faixa e do seletor. */
export const CAMERA_DO_FOCO: LimitesDaCamera = { ...CAMERA, x0: -100, x1: 900, y0: -250, y1: 850 };
