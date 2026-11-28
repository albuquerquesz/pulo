import type { GuiaPatch } from '@pulo/core/domain/user-metadata';

import { CartaoDoGuia } from './CartaoDoGuia';
import { DicaDaTela } from './DicaDaTela';
import type { DadosDoGuia } from './logic';

type GuiaFlutuanteProps = { caminho: string; imersao: boolean; dados: DadosDoGuia; mudar: (patch: GuiaPatch) => void };

/**
 * O guia e a dica do sapo flutuam no canto, fora do layout, como o guia de configuração dos apps.
 * Nas telas de imersão (Casa, Ilha, Tarefas) os controles ficam embaixo: só a dica aparece, no alto.
 */
export function GuiaFlutuante({ caminho, imersao, dados, mudar }: GuiaFlutuanteProps) {
  const dica = <DicaDaTela caminho={caminho} dados={dados} mudar={mudar} />;
  if (imersao) {
    return (
      <div className="pointer-events-none fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-40 flex justify-center md:right-6 md:left-auto md:w-[412px] md:justify-end [&>*]:pointer-events-auto">
        {dica}
      </div>
    );
  }
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex flex-col items-end gap-3 md:right-6 md:bottom-6 md:left-auto xl:w-[412px] [&>*]:pointer-events-auto">
      {dica}
      <CartaoDoGuia dados={dados} mudar={mudar} />
    </div>
  );
}
