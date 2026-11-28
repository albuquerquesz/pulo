import { render, screen } from '@testing-library/react';

import { Gaveta, Modal } from '@/ui';

import { AvisoNaTela } from './AvisoNaTela';

/** O maior `z-N` ou `z-[N]` entre os elementos desenhados. */
const camada = (raiz: ParentNode) =>
  Math.max(...[...raiz.querySelectorAll('[class]')].flatMap((el) => [...(el.getAttribute('class') ?? '').matchAll(/(?:^| )z-\[?(\d+)/g)].map((m) => Number(m[1]))));

test('o aviso fica acima da gaveta e das confirmações', () => {
  const dialogos = render(
    <>
      <Gaveta aberta onFechar={() => undefined} rotulo="Tarefa">
        corpo
      </Gaveta>
      <Modal aberto porCima onFechar={() => undefined} rotulo="Confirmar">
        corpo
      </Modal>
    </>,
  );
  const dosDialogos = camada(dialogos.container);
  render(<AvisoNaTela aviso={{ id: 1, mensagem: 'Não deu certo.', variante: 'atencao' }} onEsconder={() => undefined} />);
  expect(camada(screen.getByTestId('aviso-na-tela').parentElement ?? document.body)).toBeGreaterThan(dosDialogos);
});
