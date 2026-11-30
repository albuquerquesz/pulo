import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { NOTES } from '@pulo/core/domain/notes';

export type EstadoDaGravacao = 'parado' | 'gravando' | 'gravado' | 'falhou';

/**
 * Grava o que a pessoa digita depois de uma pausa; `agora()` grava na hora (sair do campo). Sair da tela ou esconder o
 * app também grava. Se `gravar` devolver `false`, o texto continua pendente para a próxima vez.
 */
export function useAutoGravacao<T>(gravar: (valor: T) => Promise<boolean>) {
  const gravarRef = useRef(gravar);
  useLayoutEffect(() => {
    gravarRef.current = gravar;
  });
  const pendente = useRef<{ valor: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Sobe a cada digitação: só a gravação mais nova decide o aviso. */
  const versao = useRef(0);
  const [estado, setEstado] = useState<EstadoDaGravacao>('parado');

  const agora = useCallback(() => {
    clearTimeout(timer.current);
    const item = pendente.current;
    if (!item) return;
    pendente.current = null;
    const minha = versao.current;
    void gravarRef.current(item.valor).then((ok) => {
      if (versao.current !== minha) return;
      if (!ok) pendente.current = item;
      setEstado(ok ? 'gravado' : 'falhou');
    });
  }, []);

  const digitar = useCallback(
    (valor: T) => {
      versao.current += 1;
      pendente.current = { valor };
      setEstado('gravando');
      clearTimeout(timer.current);
      timer.current = setTimeout(agora, NOTES.autosaveMs);
    },
    [agora],
  );

  /** Esquece o que falta gravar (a nota vai ser apagada). */
  const descartar = useCallback(() => {
    versao.current += 1;
    clearTimeout(timer.current);
    pendente.current = null;
  }, []);

  useEffect(() => {
    const esconder = () => {
      if (document.visibilityState === 'hidden') agora();
    };
    document.addEventListener('visibilitychange', esconder);
    return () => {
      document.removeEventListener('visibilitychange', esconder);
      agora();
    };
  }, [agora]);

  return { estado, digitar, agora, descartar };
}
