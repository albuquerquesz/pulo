import { useCallback, useEffect } from 'react';

import type { GuiaPatch } from '@pulo/core/domain/user-metadata';

import { useApp, useCarregar } from '../app';
import { temGuia } from '../app/conta';
import { carregarPrimeirosPassos, registrarVisitaNaIlha, type PrimeirosPassos } from './logic';

export interface UsoDosPrimeirosPulos {
  /** `null` enquanto carrega e onde o repositório não guarda o guia. */
  dados: PrimeirosPassos | null;
  mudar: (patch: GuiaPatch) => void;
}

export function usePrimeirosPulos(caminho: string): UsoDosPrimeirosPulos {
  const { repo } = useApp();
  const { estado, recarregar } = useCarregar(async () => (temGuia(repo) ? carregarPrimeirosPassos(repo) : null));

  // Cada troca de tela relê o que a pessoa fez e conta a visita à Ilha.
  useEffect(() => {
    if (caminho !== '/ilha' || !temGuia(repo)) {
      void recarregar();
      return;
    }
    // Se a gravação falhar, o repositório avisa e a próxima visita tenta de novo.
    void registrarVisitaNaIlha(repo)
      .catch(() => undefined)
      .finally(recarregar);
  }, [caminho, repo, recarregar]);

  const mudar = useCallback(
    (patch: GuiaPatch) => {
      if (!temGuia(repo)) return;
      // O cache da conta muda na hora; a segunda leitura confirma o que o servidor guardou.
      const gravando = repo.saveGuia(patch);
      void recarregar();
      void gravando.catch(() => undefined).finally(recarregar);
    },
    [repo, recarregar],
  );

  return { dados: estado.tipo === 'ok' ? estado.dados : null, mudar };
}
