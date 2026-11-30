import { Toast } from '@/ui';

import type { Aviso } from './AppProvider';

type AvisoNaTelaProps = { aviso: Aviso; onEsconder: () => void };

/**
 * O aviso flutuante: acima de gavetas e diálogos, para um erro não ficar escondido atrás deles.
 * Na Ilha sobe mais, para não cobrir o botão de entrar em casa.
 */
export function AvisoNaTela({ aviso, onEsconder }: AvisoNaTelaProps) {
  return (
    <div data-testid="aviso-na-tela" className="pointer-events-none fixed inset-x-4 bottom-26 z-[60] mx-auto max-w-xl md:bottom-6 [:root:has(.cena-ilha)_&]:bottom-40">
      <div className="pointer-events-auto">
        <Toast
          key={aviso.id}
          mensagem={aviso.mensagem}
          variante={aviso.variante === 'atencao' ? 'aviso' : 'sucesso'}
          acao={aviso.acao}
          onAcao={() => {
            aviso.onAcao?.();
            onEsconder();
          }}
        />
      </div>
    </div>
  );
}
