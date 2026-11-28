import { useCallback } from 'react';

import { DEFAULT_GUIA, nextGuia, type Guia, type GuiaPatch } from '@pulo/core/domain/user-metadata';

import { useApp, useCarregar } from '../app';
import { temGuia } from '../app/conta';
import { carregarGuia, guiaValeParaConta, type DadosDoGuia } from './logic';

/** Sem conta (prévia e testes) o guia vive só nesta aba. */
let guiaDaAba: Guia = DEFAULT_GUIA;

export interface UsoDoGuia {
  /** `null` enquanto carrega, para contas de antes do guia e com o guia dispensado. */
  dados: DadosDoGuia | null;
  mudar: (patch: GuiaPatch) => void;
}

/** O guia "Primeiros pulos": o estado guardado na conta e os passos que os dados já contam. */
export function useGuia(): UsoDoGuia {
  const { repo, user, refresh } = useApp();
  const { estado } = useCarregar(async () => carregarGuia(repo, temGuia(repo) ? await repo.getGuia() : guiaDaAba));

  const mudar = useCallback(
    (patch: GuiaPatch) => {
      if (!temGuia(repo)) {
        guiaDaAba = nextGuia(guiaDaAba, patch);
        refresh();
        return;
      }
      // O cache da conta muda na hora (otimista); a segunda leitura confirma o que o servidor guardou.
      const gravando = repo.saveGuia(patch);
      refresh();
      void gravando.catch(() => undefined).finally(refresh);
    },
    [repo, refresh],
  );

  const vale = user !== null && guiaValeParaConta(user);
  const dados = vale && estado.tipo === 'ok' && estado.dados.guia.estado !== 'dispensado' ? estado.dados : null;
  return { dados, mudar };
}
