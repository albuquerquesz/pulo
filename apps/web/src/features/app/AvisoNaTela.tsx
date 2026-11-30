import { useLayoutEffect, useRef } from 'react';

import { Toast } from '@/ui';

import type { Aviso } from './AppProvider';
import { faixaDoAviso, lugarDoAviso, type TelaDoAviso } from './lugarDoAviso';

type AvisoNaTelaProps = { aviso: Aviso; onEsconder: () => void };

const ALTURA_MINIMA_PX = 56;
const CONSULTA_DO_LARGO = '(min-width: 48rem)';

const visiveis = (seletor: string) =>
  [...document.querySelectorAll(seletor)].map((el) => el.getBoundingClientRect()).filter((c) => c.width > 0 && c.height > 0);

const medirTela = (): TelaDoAviso => ({
  janela: { largura: document.documentElement.clientWidth || window.innerWidth, altura: window.innerHeight },
  largo: window.matchMedia?.(CONSULTA_DO_LARGO).matches ?? false,
  barraLateral: visiveis('[data-barra-lateral]')[0],
  menu: visiveis('[data-menu-do-app]')[0],
  painel: visiveis('.painel-de-compra')[0],
  botoes: visiveis('[data-desviar-aviso]'),
});

/**
 * O aviso flutuante: acima de gavetas e diálogos, para um erro não ficar escondido atrás deles.
 * O lugar (veja `lugarDoAviso`) é decidido quando ele aparece e não muda enquanto está na tela.
 */
export function AvisoNaTela({ aviso, onEsconder }: AvisoNaTelaProps) {
  const caixa = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const tela = medirTela();
    // A largura vai primeiro: a altura do texto depende dela.
    el.style.width = `${faixaDoAviso(tela).width}px`;
    const { left, bottom } = lugarDoAviso(tela, Math.max(el.offsetHeight, ALTURA_MINIMA_PX));
    el.style.left = `${left}px`;
    el.style.bottom = `${bottom}px`;
  }, [aviso.id]);

  return (
    <div ref={caixa} data-testid="aviso-na-tela" className="pointer-events-none fixed z-[60]">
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
