export { animar, apoiarEm, caixaDo, centroNaTela, chegar, efeito, esperar, joiasVoando, movimentoReduzido, seloSubindo, semMovimento, sumir } from './efeitos';
export type { CaixaDoDesenho, Chegada, PontoNaTela, TipoDeChegada } from './efeitos';
export { AvisoDoPainel, BOTAO_DE_COMPRA, BOTAO_NEUTRO, PainelLateral, RotuloComPreco } from './PainelLateral';
export type { PainelLateralProps } from './PainelLateral';
export { useSaldoContando } from './useSaldoContando';

/** O selo do saldo dá um pulinho. */
export const PULINHO: Keyframe[] = [{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }];
export const RITMO_DO_PULINHO: KeyframeAnimationOptions = { duration: 360, easing: 'ease-out' };
