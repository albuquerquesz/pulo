import { act, render, screen } from '@testing-library/react';
import { useEffect } from 'react';

import type { Achievement } from '@pulo/core/domain/types';

import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { AppProvider, useApp, type AppValue } from './AppProvider';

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

test('o aviso da conquista não é trocado pelo seguinte, que espera a vez', async () => {
  const conta = await criarContaDeExemplo();
  let app: AppValue | undefined;
  function Sonda() {
    const valor = useApp();
    useEffect(() => {
      app = valor;
    });
    return <p>{valor.fase}</p>;
  }
  render(
    <AppProvider repoInicial={conta.repo} relogioInicial={conta.clock}>
      <Sonda />
    </AppProvider>,
  );
  await screen.findByText('pronto');
  act(() => app?.mostrarAviso({ mensagem: 'Conquista', fixo: true }));
  act(() => app?.mostrarAviso({ mensagem: 'Meta conquistada!' }));
  expect(app?.aviso?.mensagem).toBe('Conquista');
  act(() => app?.esconderAviso());
  expect(app?.aviso?.mensagem).toBe('Meta conquistada!');
});
