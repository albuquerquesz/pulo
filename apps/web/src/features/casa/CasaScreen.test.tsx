import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';

import { RemoteError } from '@pulo/client';
import { verCasa } from '@pulo/core/domain/casa';
import type { FocusSession } from '@pulo/core/domain/types';

import { AppProvider, useApp, type AppValue } from '../app';
import { temPreferencias } from '../app/conta';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import type { VinculoDaCasa } from '../foco/vinculo';
import { CasaScreen } from './CasaScreen';

const navegar = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navegar }));

/** A conta de exemplo entra como se viesse do servidor. */
async function abrir(vinculo?: VinculoDaCasa, pronta?: Awaited<ReturnType<typeof criarContaDeExemplo>>) {
  const conta = pronta ?? (await criarContaDeExemplo({ aoVivo: true }));
  const onComecou = vi.fn();
  let app: AppValue | undefined;
  function Sonda() {
    const valor = useApp();
    useEffect(() => {
      app = valor;
    });
    return valor.fase === 'pronto' ? <CasaScreen vinculo={vinculo} onComecou={onComecou} /> : null;
  }
  render(
    <AppProvider repoInicial={conta.repo} relogioInicial={conta.clock}>
      <Sonda />
    </AppProvider>,
  );
  await screen.findByRole('button', { name: 'Ganhar mais' });
  await waitFor(() => expect(app?.fase).toBe('pronto'));
  if (!app) throw new Error('app não abriu');
  const { repo } = app;
  const saldo = async () => (await verCasa(repo)).saldo;
  // O saldo aparece quando o quarto carregou.
  await screen.findByText(String(await saldo()), { selector: 'b' });
  const atualizar = () => act(async () => app?.refresh());
  return { repo, saldo, onComecou, atualizar };
}

/** Passa o tempo do relógio e dos intervalos (com os relógios falsos ligados). */
const avancar = async (minutos: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(minutos * 60_000);
  });
};

const clicar = async (nome: string | RegExp, dentro: Pick<typeof screen, 'getByRole'> = screen) => {
  await act(async () => {
    fireEvent.click(dentro.getByRole('button', { name: nome }));
  });
};
const noModelo = () => within(screen.getByRole('group', { name: 'Modelo' }));
const noLugares = () => within(screen.getByRole('group', { name: 'Lugares do quarto' }));
const noMostrador = () => screen.getByTestId('minutos').textContent;

beforeEach(() => {
  navegar.mockClear();
  window.localStorage.clear();
});

/** Aperta Comprar na loja e diz sim. */
async function comprar() {
  await clicar(/Comprar/);
  await clicar('Comprar', within(screen.getByRole('dialog', { name: /^Comprar / })));
}

describe('Casa', () => {
  test('o timer anda de 5 em 5 entre os limites, e fechar não grava nada', async () => {
    const { repo } = await abrir();
    const antes = (await repo.listSessions()).length;
    await clicar('Focar!');
    expect(noMostrador()).toBe('25');
    await clicar('Mais 5 minutos');
    expect(noMostrador()).toBe('30');
    fireEvent.change(screen.getByRole('slider', { name: 'Minutos de foco' }), { target: { value: '50' } });
    await clicar('Mais 5 minutos');
    expect(noMostrador()).toBe('50');
    await clicar('Fechar');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await repo.listSessions()).toHaveLength(antes);
  });

  test('o vínculo da URL vai para a sessão, com o bloco', async () => {
    const { repo, onComecou } = await abrir({ bloco: 'ex-bloco-ingles', habito: 'ex-habito-ingles' });
    await clicar('Focar!');
    await clicar('Começar');
    const aberta = (await repo.listSessions()).find((s) => s.state === 'em_andamento');
    expect(aberta).toMatchObject({ plannedMinutes: 25, blockId: 'ex-bloco-ingles', habitId: 'ex-habito-ingles' });
    expect(onComecou).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Parar' })).toBeTruthy();
  });

  test('vínculo que não existe vira foco livre', async () => {
    const { repo } = await abrir({ habito: 'nao-existe' });
    await clicar('Focar!');
    await clicar('Começar');
    const aberta = (await repo.listSessions()).find((s) => s.state === 'em_andamento');
    expect(aberta).toBeDefined();
    expect(aberta?.habitId).toBeUndefined();
  });

  test('se o foco não começa, o vínculo continua na URL', async () => {
    const conta = await criarContaDeExemplo({ aoVivo: true });
    conta.repo.saveSession = async () => Promise.reject(new Error('sem rede'));
    const { onComecou } = await abrir({ habito: 'ex-habito-ingles' }, conta);
    await clicar('Focar!');
    await clicar('Começar');
    expect(onComecou).not.toHaveBeenCalled();
  });

  test('foco vencido: se a releitura falha, tenta de novo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const conta = await criarContaDeExemplo({ aoVivo: true });
      const agora = conta.clock.now();
      await conta.repo.saveSession({ id: 'vencido', startedAt: agora - 60 * 60_000, plannedMinutes: 25, state: 'em_andamento', pausedMs: 0 });
      const reload = vi.fn(async () => undefined).mockRejectedValueOnce(new Error('sem rede'));
      Object.assign(conta.repo, { reload });
      const { repo } = await abrir(undefined, conta);
      await avancar(2);
      expect(reload.mock.calls.length).toBeGreaterThan(1);
      expect((await repo.listSessions()).find((s) => s.id === 'vencido')?.state).toBe('concluida');
    } finally {
      vi.useRealTimers();
    }
  });

  test('foco encerrado em outro aparelho não soma as joias duas vezes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { repo, saldo, atualizar } = await abrir();
      await clicar('Focar!');
      await clicar('Começar');
      await avancar(5);
      const aberta = (await repo.listSessions()).find((s) => s.state === 'em_andamento');
      if (!aberta) throw new Error('sem foco');
      await repo.saveSession({ ...aberta, state: 'interrompida', endedAt: aberta.startedAt + 5 * 60_000 });
      await atualizar();
      expect(await screen.findByRole('button', { name: 'Focar!' })).toBeTruthy();
      expect(await screen.findByText(String(await saldo()), { selector: 'b' })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  test('foco: +1 a cada 5 minutos, sem contagem na tela, e termina sozinho', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { repo, saldo } = await abrir();
      const antes = await saldo();
      await clicar('Focar!');
      fireEvent.change(screen.getByRole('slider'), { target: { value: '15' } });
      await clicar('Começar');
      expect(screen.queryByTestId('minutos')).toBeNull();
      await avancar(5);
      expect(screen.getByTestId('ganho').textContent).toBe('+1');
      expect(screen.getByText(String(antes + 1), { selector: 'b' })).toBeTruthy();
      await avancar(11);
      expect(await screen.findByRole('button', { name: 'Focar!' })).toBeTruthy();
      expect((await repo.listSessions()).filter((s) => s.state === 'em_andamento')).toEqual([]);
      expect(await saldo()).toBe(antes + 3);
    } finally {
      vi.useRealTimers();
    }
  });

  test('o fim do foco é anunciado com as joias pagas', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await abrir();
      const aviso = () => screen.getByTestId('fim-do-foco');
      expect(aviso().getAttribute('aria-live')).toBe('polite');
      await clicar('Focar!');
      fireEvent.change(screen.getByRole('slider'), { target: { value: '15' } });
      await clicar('Começar');
      await avancar(5);
      expect(aviso().textContent).toBe('');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10 * 60_000 + 1500);
      });
      await waitFor(() => expect(aviso().textContent).toBe('Foco concluído! +3 joias'));
      await avancar(1);
      expect(aviso().textContent).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  test('Parar encerra antes da hora', async () => {
    const { repo } = await abrir();
    await clicar('Focar!');
    await clicar('Começar');
    await clicar('Parar');
    expect((await repo.listSessions()).some((s) => s.state === 'interrompida')).toBe(true);
    expect(screen.getByRole('button', { name: 'Focar!' })).toBeTruthy();
  });

  test('um foco pausado fora aparece parado e só volta a andar com Retomar', async () => {
    const { repo, atualizar } = await abrir();
    await clicar('Focar!');
    await clicar('Começar');
    const aberta = (await repo.listSessions()).find((s) => s.state === 'em_andamento');
    if (!aberta) throw new Error('sem foco');
    await repo.saveSession({ ...aberta, pausedSince: aberta.startedAt + 60_000 });
    await atualizar();
    expect(await screen.findByText('Foco pausado · faltam 24:00')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Parar' })).toBeTruthy();
    expect((await repo.listSessions()).find((s) => s.id === aberta.id)?.pausedSince).toBeDefined();
    await clicar('Retomar');
    expect((await repo.listSessions()).find((s) => s.id === aberta.id)?.pausedSince).toBeUndefined();
    expect(screen.queryByText(/Foco pausado/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Parar' })).toBeTruthy();
  });

  test('sem bloco, os minutos escolhidos viram a duração preferida; com bloco, não', async () => {
    const livre = await abrir();
    await clicar('Focar!');
    await clicar('Mais 5 minutos');
    await clicar('Começar');
    if (!temPreferencias(livre.repo)) throw new Error('sem preferências');
    expect((await livre.repo.getPreferences()).focusMinutes).toBe(30);
    cleanup();
    const comBloco = await abrir({ bloco: 'ex-bloco-ingles' });
    await clicar('Focar!');
    await clicar('Mais 5 minutos');
    await clicar('Começar');
    if (!temPreferencias(comBloco.repo)) throw new Error('sem preferências');
    expect((await comBloco.repo.getPreferences()).focusMinutes).toBe(25);
  });

  test.each([
    ['Parar', 'terminou em outro aparelho', 'Focar!'],
    ['Começar', 'começou em outro aparelho', 'Parar'],
  ])('recusa por conflito em %s (%s): relê o servidor e mostra como está', async (acao, _caso, depois) => {
    const memoria = await criarContaDeExemplo({ aoVivo: true });
    const salvar = memoria.repo.saveSession;
    let recusar = false;
    const outroAparelho: FocusSession = { id: 'de-fora', startedAt: memoria.clock.now(), plannedMinutes: 25, state: 'em_andamento', pausedMs: 0 };
    const reload = vi.fn(async () => {
      recusar = false;
      const aberta = (await memoria.repo.listSessions()).find((s) => s.state === 'em_andamento');
      await salvar(aberta ? { ...aberta, state: 'interrompida', endedAt: memoria.clock.now() } : outroAparelho);
    });
    const repo = Object.assign(memoria.repo, {
      reload,
      saveSession: async (s: FocusSession) => {
        if (recusar) throw new RemoteError({ kind: 'api', status: 409, mensagem: 'Mudou em outro aparelho.' });
        await salvar(s);
      },
    });
    await abrir(undefined, { ...memoria, repo });
    await clicar('Focar!');
    if (acao === 'Parar') await clicar('Começar');
    recusar = true;
    await clicar(acao);
    expect(await screen.findByRole('button', { name: depois })).toBeTruthy();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('durante o foco, Loja e Decorar ficam desativados, com o motivo', async () => {
    await abrir();
    const botao = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
    await clicar('Focar!');
    await clicar('Começar');
    for (const nome of ['Loja', 'Decorar']) {
      expect(botao(nome).disabled).toBe(true);
      expect(botao(nome).title).toBe('Disponível quando o foco acabar');
    }
    expect(screen.getByText('Disponível quando o foco acabar')).toBeTruthy();
    await clicar('Parar');
    for (const nome of ['Loja', 'Decorar']) expect(botao(nome).disabled).toBe(false);
    expect(screen.queryByText('Disponível quando o foco acabar')).toBeNull();
  });

  test('decorar: tocar mostra a prévia sem gravar; Comprar coloca o móvel e desconta o saldo; Tirar guarda', async () => {
    const { repo, saldo } = await abrir();
    expect(await repo.listRoomDecor()).toEqual([]);
    const antes = await saldo();
    await clicar('Decorar');
    expect(screen.getByText(/para decorar o quarto do Pulo/)).toBeTruthy();
    await clicar('Decorar: Quadro');
    await clicar('Fechar');
    expect(await repo.listRoomDecor()).toEqual([]);

    await clicar('Decorar: Quadro');
    expect(screen.queryByTestId('item-quadro')).toBeNull();
    await clicar('Retrato, 35 joias', noModelo());
    expect(screen.getByTestId('item-quadro').getAttribute('class')).toBe('previa');
    expect(await repo.listRoomDecor()).toEqual([]);
    await comprar();
    expect(screen.getByTestId('item-quadro').getAttribute('aria-label')).toBe('Retrato, Natural');
    expect(screen.getByTestId('item-quadro').getAttribute('class')).toBeNull();
    expect(await screen.findByText(String(antes - 35), { selector: 'b' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'No lugar ✓' })).toHaveProperty('disabled', true);

    await clicar('Tirar');
    expect(screen.queryByTestId('item-quadro')).toBeNull();
    expect(await repo.listRoomDecor()).toMatchObject([{ item: 'quadro-retrato' }]);
    expect(screen.getByRole('button', { name: 'Colocar' })).toBeTruthy();

    await clicar('Fechar');
    await clicar('Pronto');
    expect(screen.queryByRole('button', { name: /^Decorar:/ })).toBeNull();
  });

  test('um móvel por lugar: o outro modelo tira o antigo, que continua seu', async () => {
    const { repo, saldo } = await abrir();
    const antes = await saldo();
    await clicar('Loja');
    await clicar('Quadro', noLugares());
    await clicar('Paisagem, 30 joias', noModelo());
    await comprar();
    await clicar('Retrato, 35 joias', noModelo());
    await comprar();
    expect(screen.getByTestId('item-quadro').getAttribute('aria-label')).toBe('Retrato, Natural');
    expect(await saldo()).toBe(antes - 65);
    await clicar('Paisagem, já é seu', noModelo());
    await clicar('Colocar');
    expect(screen.getByTestId('item-quadro').getAttribute('aria-label')).toBe('Paisagem, Natural');
    expect(await saldo()).toBe(antes - 65);
    expect(await repo.listRoomDecor()).toHaveLength(2);
  });

  test('com Web Animations, a compra anima e termina no quarto gravado', async () => {
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
    Object.defineProperty(SVGElement.prototype, 'getBBox', { configurable: true, value: () => ({ x: 0, y: 0, width: 40, height: 40 }) });
    try {
      const { saldo } = await abrir();
      const antes = await saldo();
      await clicar('Loja');
      await clicar('Simples, 40 joias', noModelo());
      await comprar();
      await waitFor(() => expect(screen.getByRole('button', { name: 'No lugar ✓' })).toBeTruthy(), { timeout: 4000 });
      expect(animate).toHaveBeenCalled();
      expect(screen.getByTestId('item-cama').getAttribute('aria-label')).toBe('Simples, Natural');
      expect(screen.getByText(String(antes - 40), { selector: 'b' })).toBeTruthy();
      expect(document.querySelector('.joia-voando')).toBeNull();
    } finally {
      Reflect.deleteProperty(Element.prototype, 'animate');
      Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
    }
  });

  test('o seletor mostra só os cômodos comprados e troca a decoração', async () => {
    const { repo } = await abrir();
    const seletor = () => within(screen.getByRole('group', { name: 'Cômodo' }));
    expect(seletor().getAllByRole('button').map((b) => b.textContent)).toEqual(['🛏️Quarto', '🍳Cozinha', '🛋️Sala de estar', '🛁Banheiro']);

    await clicar('Decorar');
    await clicar('Decorar: Quadro');
    await comprar();
    expect(screen.getByTestId('item-quadro')).toBeTruthy();
    await clicar('Fechar');

    await clicar(/Cozinha/, seletor());
    expect(screen.getByTestId('comodo').getAttribute('data-comodo')).toBe('cozinha');
    expect(screen.getByRole('group', { name: 'Cozinha do Pulo' })).toBeTruthy();
    expect(screen.getByText(/para decorar a cozinha do Pulo/)).toBeTruthy();
    expect(screen.queryByTestId('item-quadro')).toBeNull();

    // O mesmo móvel vem para a cozinha de graça e sai do quarto.
    await clicar('Decorar: Quadro');
    await clicar('Colocar');
    expect(screen.getByTestId('item-quadro')).toBeTruthy();
    expect(await repo.listRoomDecor()).toMatchObject([{ item: 'quadro-paisagem', comodo: 'cozinha' }]);
    await clicar('Fechar');
    await clicar(/Quarto/, seletor());
    expect(screen.queryByTestId('item-quadro')).toBeNull();
    expect(window.localStorage.getItem('pulo.comodo')).toBe('quarto');
  });

  test('a loja mostra as cores antes dos modelos e rola a faixa até o lugar escolhido', async () => {
    const largura = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return this.getAttribute('aria-pressed') === 'true' ? 500 : 0;
    });
    try {
      await abrir();
      await clicar('Loja');
      const cor = screen.getByRole('group', { name: 'Cor' });
      expect(cor.compareDocumentPosition(screen.getByRole('group', { name: 'Modelo' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getByRole('group', { name: 'Lugares do quarto' }).scrollLeft).toBe(500);
    } finally {
      largura.mockRestore();
    }
  });

  test('modelos e cores têm preço na loja', async () => {
    await abrir();
    await clicar('Loja');
    expect(screen.getByRole('button', { name: 'Estofada, 60 joias' })).toBeTruthy();
    await clicar('Estofada, 60 joias', noModelo());
    expect(screen.getByRole('button', { name: 'Rosa, 60 joias' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Brilho, 70 joias' })).toBeTruthy();
  });

  test('a loja de canto abre na cama, e Sair de casa vai para a Ilha', async () => {
    await abrir();
    await clicar('Loja');
    expect(screen.getByRole('dialog', { name: 'Loja: Quarto' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cama', pressed: true })).toBeTruthy();
    await clicar('Fechar');
    await clicar('Sair de casa');
    expect(navegar).toHaveBeenCalledWith({ to: '/ilha' });
  });

  test('Esc logo depois de abrir a loja devolve o foco ao botão Loja', async () => {
    await abrir();
    const loja = screen.getByRole('button', { name: 'Loja' });
    loja.focus();
    await clicar('Loja');
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Loja: Quarto' }));
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(document.activeElement).toBe(loja);
  });

  test('Esc devolve o foco ao botão Loja mesmo se a barra escondida o tiver soltado', async () => {
    await abrir();
    const loja = screen.getByRole('button', { name: 'Loja' });
    await clicar('Loja');
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(document.activeElement).toBe(loja);
  });
});
