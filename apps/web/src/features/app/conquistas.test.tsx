import { act, render, screen } from '@testing-library/react';

import type { Achievement } from '@pulo/core/domain/types';

import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { AppProvider, useApp } from './AppProvider';

test('anuncia a conquista nova com o nome, comemora e cancela a assinatura ao sair', async () => {
  const conta = await criarContaDeExemplo();
  const cancelar = vi.fn();
  let ouvir: ((novas: Achievement[]) => void) | undefined;
  const repo = Object.assign(conta.repo, {
    onNewAchievements: (listener: (novas: Achievement[]) => void) => {
      ouvir = listener;
      return cancelar;
    },
  });
  function Sonda() {
    const { aviso, evento, fase } = useApp();
    return (
      <p>
        {fase}|{aviso?.mensagem}|{evento}
      </p>
    );
  }
  const tela = render(
    <AppProvider repoInicial={repo} relogioInicial={conta.clock}>
      <Sonda />
    </AppProvider>,
  );
  await screen.findByText(/^pronto/);
  act(() => ouvir?.([{ id: 'primeiro-foco', nome: 'Primeiro foco', emoji: '🎯', conquistada: true, progresso: 1, meta: 1 }]));
  expect(screen.getByText('pronto|Conquista nova: 🎯 Primeiro foco!|comemorando')).toBeTruthy();
  tela.unmount();
  expect(cancelar).toHaveBeenCalled();
});
