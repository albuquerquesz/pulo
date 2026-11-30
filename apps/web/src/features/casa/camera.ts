import type { LimitesDaCamera } from '@/ui';

/**
 * A câmera do quarto, com a abertura do rascunho.
 * O centro não sai do miolo do cômodo, então a maior parte dele fica à vista.
 */
export const CAMERA: LimitesDaCamera = { cx: 400, cy: 400, w: 1400, wEstreito: 760, min: 450, max: 2400, x0: 150, x1: 650, y0: 200, y1: 600 };
