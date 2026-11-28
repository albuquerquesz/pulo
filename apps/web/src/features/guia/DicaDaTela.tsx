import type { GuiaPatch } from '@pulo/core/domain/user-metadata';
import { SapoRosto } from '@/mascot';

import { DICAS, dicaDaTela, type DadosDoGuia } from './logic';

type DicaDaTelaProps = { caminho: string; dados: DadosDoGuia; mudar: (patch: GuiaPatch) => void };

/**
 * Na primeira visita a uma tela, o sapo explica numa frase para que ela serve. Some no "Entendi" e não volta.
 * Não bloqueia nada: flutua junto do guia e a tela segue livre.
 */
export function DicaDaTela({ caminho, dados, mudar }: DicaDaTelaProps) {
  const id = dicaDaTela(caminho, dados.guia);
  if (!id) return null;
  const dica = DICAS[id];
  if (!dica) return null;
  return (
    <div role="status" className="w-full md:w-[380px] xl:w-full">
      <div className="dica-do-sapo flex items-start gap-3 rounded-[20px] border-2 border-b-4 border-line bg-surface p-3 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <span aria-hidden="true" className="w-14 shrink-0 pt-1">
          <SapoRosto className="block w-full" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-black">{dica.titulo}</p>
          <p className="mt-0.5 text-[13px] font-bold text-muted">{dica.texto}</p>
          <button
            type="button"
            onClick={() => mudar({ dica: id })}
            className="mt-2 cursor-pointer rounded-xl bg-sapo px-3 py-1 text-xs font-black text-contorno shadow-[inset_0_-3px_0_var(--pulo-sapo-borda)] active:translate-y-0.5"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
