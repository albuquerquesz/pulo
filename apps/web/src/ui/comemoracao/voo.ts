import { animar, centroNaTela, joiasVoando, PULINHO, RITMO_DO_PULINHO, seloSubindo, semMovimento, type PontoNaTela } from '../compra';

const MAXIMO_NO_VOO = 6;
/** O selo nasce abaixo do saldo, para subir sem sair da tela. */
const ABAIXO_DO_SALDO = 44;
const MARGEM = 16;

export const textoDeJoias = (joias: number): string => (joias === 1 ? '+1 joia' : `+${joias} joias`);

/** O saldo à vista: o primeiro marcado que ocupa espaço na tela. */
const saldoNaTela = (): Element | null =>
  [...document.querySelectorAll('[data-destino-das-joias]')].find((el) => el.getClientRects().length > 0) ?? null;

const dentroDaTela = (valor: number, tamanho: number) => Math.min(Math.max(valor, MARGEM), tamanho - MARGEM);

/**
 * As joias ganhas voam de `origem` até o saldo, que dá um pulinho com o "+N" subindo.
 * Sem saldo na tela, só o "+N" sobe da origem. Sem ganho ou com reduzir movimento, nada acontece.
 */
export async function voarAteOSaldo(origem: PontoNaTela, ganho: number): Promise<void> {
  if (ganho <= 0 || semMovimento()) return;
  const saldo = saldoNaTela();
  if (!saldo) {
    seloSubindo(origem, `+${ganho}`);
    return;
  }
  const centro = centroNaTela(saldo);
  // Com a página rolada, o saldo fica acima da tela: o voo para na borda.
  const destino = { x: dentroDaTela(centro.x, window.innerWidth), y: dentroDaTela(centro.y, window.innerHeight) };
  await joiasVoando(origem, destino, ganho, Math.min(ganho, MAXIMO_NO_VOO));
  void animar(saldo, PULINHO, RITMO_DO_PULINHO);
  seloSubindo({ x: destino.x, y: destino.y + ABAIXO_DO_SALDO }, `+${ganho}`);
}
