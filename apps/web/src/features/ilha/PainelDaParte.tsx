import type { CamadaDaCasa, ParteId } from '@pulo/core/domain/casa';
import { PreviaDaParte } from '@/mascot/ilha/PreviaDaParte';
import { Joia } from '@/ui';
import { AvisoDoPainel, BOTAO_DE_COMPRA, PainelLateral, RotuloComPreco } from '@/ui/compra';

import type { ParteAVenda } from './logic';

const NOME_DA_CAMADA: Record<CamadaDaCasa, string> = { comodo: 'Cômodo', estrutura: 'Estrutura', exterior: 'Exterior' };

type PainelDaParteProps = {
  parte: ParteAVenda;
  construidas: readonly ParteId[];
  /** Uma compra a caminho: nada responde. */
  ocupado: boolean;
  /** `botao` é de onde as joias saem. */
  onComprar: (botao: Element) => void;
  onFechar: () => void;
};

/** A loja de uma parte da ilha: a prévia, o preço e o botão de construir. */
export function PainelDaParte({ parte: { id, nome, camada, custo, situacao, motivo, falta }, construidas, ocupado, onComprar, onFechar }: PainelDaParteProps) {
  const feita = situacao === 'feita';
  /** Por que não dá para construir agora. */
  const impedimento = motivo ?? falta;
  return (
    <PainelLateral
      rotulo={`Construção: ${nome}`}
      titulo={nome}
      subtitulo={NOME_DA_CAMADA[camada]}
      ocupado={ocupado}
      onFechar={onFechar}
      avisos={impedimento ? <AvisoDoPainel>{impedimento}</AvisoDoPainel> : null}
      rodape={
        feita ? null : (
          <button
            type="button"
            disabled={ocupado || situacao !== 'disponivel'}
            onClick={(e) => onComprar(e.currentTarget)}
            aria-label={impedimento ? `Construir por ${custo} joias. ${impedimento}` : undefined}
            className={`${BOTAO_DE_COMPRA} flex-1`}
          >
            <RotuloComPreco acao="Construir" preco={custo} />
          </button>
        )
      }
    >
      <div className="grid h-36 shrink-0 place-items-center rounded-2xl border-[3px] border-contorno bg-ceu p-3 md:h-72">
        <PreviaDaParte key={id} parte={id} construidas={construidas} className="size-full min-h-0" />
      </div>
      {feita ? (
        <p className="text-center text-lg font-black">Construída ✓</p>
      ) : (
        <p className="flex items-center justify-center gap-1.5 text-lg font-black">
          <Joia />
          {custo} joias
        </p>
      )}
    </PainelLateral>
  );
}
