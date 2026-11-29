import { useCallback, useEffect, useRef } from 'react';

/** Onde pôr o foco; `null` enquanto a tela ainda não mudou. */
export type AlvoDoFoco = () => HTMLElement | null;

/**
 * Para quando o elemento focado vai sumir (excluir, arquivar, mover, fechar um campo): o pedido espera as próximas
 * renderizações até o alvo existir. Só age se o foco ficou solto no corpo da página.
 * `pedir(null)` desiste do pedido.
 */
export function useFocoAdiado(): (alvo: AlvoDoFoco | null) => void {
  const pedido = useRef<AlvoDoFoco | null>(null);
  useEffect(() => {
    const alvo = pedido.current?.();
    if (!alvo) return;
    pedido.current = null;
    if (!document.activeElement || document.activeElement === document.body) alvo.focus();
  });
  return useCallback((alvo: AlvoDoFoco | null) => {
    pedido.current = alvo;
  }, []);
}
