import { Toast } from '@/ui';

import type { Aviso } from './AppProvider';

type AvisoNaTelaProps = { aviso: Aviso; onEsconder: () => void };

/**
 * O aviso flutuante: acima de gavetas e diálogos, para um erro não ficar escondido atrás deles.
 * Na Ilha sobe mais, para não cobrir o botão de entrar em casa. Com o painel de compra aberto, vai para o topo no
 * celular (o painel ocupa a parte de baixo) e fica à esquerda dele no computador (380 px do painel, 40 px da margem
 * da cena e 1 rem de folga).
 */
export function AvisoNaTela({ aviso, onEsconder }: AvisoNaTelaProps) {
  return (
    <div data-testid="aviso-na-tela" className="pointer-events-none fixed inset-x-4 bottom-26 z-[60] mx-auto max-w-xl md:bottom-6 [:root:has(.cena-ilha)_&]:bottom-40 max-md:[:root:has(.painel-de-compra)_&]:top-[max(0.75rem,env(safe-area-inset-top))] max-md:[:root:has(.painel-de-compra)_&]:bottom-auto! md:[:root:has(.painel-de-compra)_&]:right-[calc(380px+40px+1rem)]">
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
