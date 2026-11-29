import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';

import { RemoteError } from '@pulo/client';
import { HOUSE } from '@pulo/core/config/decisions';
import { verCasa } from '@pulo/core/domain/casa';
import { textoDeFalta } from '@pulo/core/domain/joias';
import type { Repository } from '@pulo/core/domain/types';

import { AppProvider, useApp, type AppValue } from '../app';
import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { IlhaScreen } from './IlhaScreen';

const navegar = vi.fn();
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navegar }));

interface Abertura {
  saldo?: number;
  trocar?: (repo: Repository) => Repository;
  /** Abre com a casa de exemplo (pela metade). */
  comCasa?: boolean;
}

/** A Ilha com o saldo pedido; `trocar` muda o repositório antes de abrir. */
async function abrir({ saldo, trocar, comCasa = false }: Abertura = {}) {
  // Sem a casa de exemplo, só o quarto.
  const sessao = await criarContaDeExemplo(comCasa ? {} : { casa: [] });
  if (saldo !== undefined) {
    const credito = (await sessao.repo.getJoiaCredit()) + saldo - (await verCasa(sessao.repo)).saldo;
    sessao.repo.getJoiaCredit = async () => credito;
  }
  const repo = trocar ? trocar(sessao.repo) : sessao.repo;
  let app: AppValue | undefined;
  function Sonda() {
    const valor = useApp();
    useEffect(() => {
      app = valor;
    });
    return valor.fase === 'pronto' ? <IlhaScreen /> : null;
  }
  render(
    <AppProvider repoInicial={repo} relogioInicial={sessao.clock}>
      <Sonda />
    </AppProvider>,
  );
  // A primeira renderização da Ilha é pesada: no CI passa de 1 s, o limite padrão do findBy.
  await screen.findByText(/de 24/, { selector: 'b' }, { timeout: 4000 });
  return { repo, saldo: async () => (await verCasa(repo)).saldo, app: () => app };
}

const noTopo = () => screen.getByText('joias', { exact: false, selector: 'span.sr-only' }).closest('b')?.textContent;
const ilha = () => screen.getByRole('group', { name: 'Sua ilha' });
const naCena = (id: string) => ilha().querySelector(`[data-parte="${id}"]`);
const parte = (nome: RegExp) => within(ilha()).getByRole('button', { name: nome });
const painel = (nome: string) => screen.getByRole('dialog', { name: `Construção: ${nome}` });
const botaoDeConstruir = (nome: string) => within(painel(nome)).getByRole('button', { name: /^Construir/ });
const desligado = (el: HTMLElement) => el.hasAttribute('disabled');

const tocar = (el: Element) =>
  act(async () => {
    fireEvent.click(el);
  });

const responder = (botao: 'Construir' | 'Cancelar') =>
  act(async () => {
    fireEvent.click(within(screen.getByRole('dialog', { name: /joias\?$/ })).getByRole('button', { name: botao }));
  });

/** Toca na parte, aperta Construir no painel e diz sim. */
async function construir(nome: string) {
  await tocar(parte(new RegExp(`^Construir ${nome},`)));
  await waitFor(() => expect(desligado(botaoDeConstruir(nome))).toBe(false));
  await tocar(botaoDeConstruir(nome));
  await responder('Construir');
}

beforeEach(() => navegar.mockClear());

// Cada compra anima e grava; no CI, a sequência de quatro passa dos 5 s padrão.
describe('Ilha', { timeout: 20000 }, () => {
  test('mostra o saldo, o contador e só o quarto pronto, sem menu de partes', async () => {
    const { saldo } = await abrir();
    expect(noTopo()).toBe(`${await saldo()} joias`);
    expect(screen.getByText('1 de 24')).toBeTruthy();
    expect(naCena('quarto')?.classList.contains('feita')).toBe(true);
    expect(naCena('quarto')?.getAttribute('role')).toBeNull();
    expect(naCena('cerca')?.classList.contains('feita')).toBe(false);
    expect(screen.queryByTestId('fumaca')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    // As 23 partes por construir e o cais.
    expect(within(ilha()).getAllByRole('button')).toHaveLength(24);
  });

  test('tocar numa parte abre o painel com o nome, a categoria e o preço', async () => {
    await abrir({ saldo: 100 });
    const poste = parte(/^Construir Poste de luz, 45 joias$/);
    expect(poste.getAttribute('tabindex')).toBe('0');
    await tocar(poste);
    expect(painel('Poste de luz').textContent).toContain('Exterior');
    expect(botaoDeConstruir('Poste de luz').textContent).toContain('45');
    expect(poste.classList.contains('escolhido')).toBe(true);
    await tocar(within(painel('Poste de luz')).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(poste.classList.contains('escolhido')).toBe(false);
  });

  test.each(['Enter', ' '])('a tecla "%s" abre o painel da parte', async (key) => {
    await abrir();
    await act(async () => {
      fireEvent.keyDown(parte(/^Construir Cerca,/), { key });
    });
    expect(painel('Cerca')).toBeTruthy();
  });

  test('arrastar a ilha não abre o painel; um toque abre', async () => {
    const medida = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 800, height: 600 }));
    try {
      await abrir();
      const cerca = parte(/^Construir Cerca,/);
      fireEvent.pointerDown(cerca, { pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerMove(cerca, { pointerId: 1, clientX: 160, clientY: 130 });
      fireEvent.pointerUp(cerca, { pointerId: 1, clientX: 160, clientY: 130 });
      await act(async () => {
        fireEvent.click(cerca, { detail: 1 });
      });
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.pointerDown(cerca, { pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(cerca, { pointerId: 1, clientX: 100, clientY: 100 });
      await act(async () => {
        fireEvent.click(cerca, { detail: 1 });
      });
      expect(painel('Cerca')).toBeTruthy();
    } finally {
      medida.mockRestore();
    }
  });

  test('comprar desconta o saldo, derruba a parte e fecha o painel', async () => {
    const { repo, saldo } = await abrir({ saldo: 100 });
    await construir('Cerca');
    await screen.findByText('2 de 24');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await saldo()).toBe(100 - HOUSE.partCost.cerca);
    expect(noTopo()).toBe(`${100 - HOUSE.partCost.cerca} joias`);
    expect(naCena('cerca')?.getAttribute('class')).toBe('parte-da-casa feita nova');
    expect(naCena('cerca')?.getAttribute('role')).toBeNull();
    expect((await repo.listHousePurchases()).map((c) => c.item)).toEqual(['cerca']);
  });

  test('depois da compra, o foco volta para a ilha', async () => {
    await abrir({ saldo: 100 });
    parte(/^Construir Cerca,/).focus();
    await construir('Cerca');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(ilha()));
  });

  test.each([
    [900, 620],
    [900, 800],
    [320, 560],
  ])('em %i por %i, a ilha abre com a torre abaixo do saldo e o chão dentro da cena', async (width, height) => {
    const medida = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width, height }));
    try {
      await abrir();
      const [, y = 0, w = 0, h = 0] = (ilha().getAttribute('viewBox') ?? '').split(' ').map(Number);
      const escala = width / w;
      // A ponta da bandeira da torre e a base da ilha, em unidades do desenho.
      expect((-84 - y) * escala).toBeGreaterThanOrEqual(135);
      expect(y + h).toBeGreaterThanOrEqual(908);
    } finally {
      medida.mockRestore();
    }
  });

  test('com Web Animations, as joias voam e a parte cai no fim com o saldo certo', async () => {
    const animate = vi.fn(() => ({ finished: Promise.resolve() }));
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
    Object.defineProperty(SVGElement.prototype, 'getBBox', { configurable: true, value: () => ({ x: 0, y: 0, width: 40, height: 40 }) });
    try {
      await abrir({ saldo: 100 });
      await construir('Cerca');
      await screen.findByText('2 de 24', {}, { timeout: 4000 });
      await waitFor(() => expect(noTopo()).toBe(`${100 - HOUSE.partCost.cerca} joias`), { timeout: 4000 });
      expect(animate).toHaveBeenCalled();
      expect(naCena('cerca')?.classList.contains('feita')).toBe(true);
      expect(document.querySelector('.joia-voando')).toBeNull();
    } finally {
      Reflect.deleteProperty(Element.prototype, 'animate');
      Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
    }
  });

  test('comprar pede confirmação com o nome e o preço, e cancelar não gasta', async () => {
    const gravar = vi.fn();
    await abrir({ saldo: 100, trocar: (repo) => ({ ...repo, saveHousePurchase: gravar }) });
    await tocar(parte(/^Construir Cerca,/));
    await tocar(botaoDeConstruir('Cerca'));
    expect(screen.getByRole('dialog', { name: `Construir Cerca por ${HOUSE.partCost.cerca} joias?` })).toBeTruthy();
    await responder('Cancelar');
    expect(gravar).not.toHaveBeenCalled();
    expect(noTopo()).toBe('100 joias');
    expect(naCena('cerca')?.classList.contains('feita')).toBe(false);
    expect(painel('Cerca')).toBeTruthy();
  });

  test('sem saldo, o painel diz quanto falta e não grava', async () => {
    const gravar = vi.fn();
    await abrir({ saldo: 50, trocar: (repo) => ({ ...repo, saveHousePurchase: gravar }) });
    await tocar(parte(/^Construir Cozinha,/));
    expect(painel('Cozinha').textContent).toContain(textoDeFalta(HOUSE.partCost.cozinha - 50));
    expect(desligado(botaoDeConstruir('Cozinha'))).toBe(true);
    await tocar(botaoDeConstruir('Cozinha'));
    expect(gravar).not.toHaveBeenCalled();
  });

  test('parte trancada mostra o motivo e não chama o repositório', async () => {
    const gravar = vi.fn();
    await abrir({ saldo: 1000, trocar: (repo) => ({ ...repo, saveHousePurchase: gravar }) });
    await tocar(parte(/^Construir Torre,/));
    expect(painel('Torre').textContent).toContain('Precisa do Segundo andar');
    expect(desligado(botaoDeConstruir('Torre'))).toBe(true);
    await tocar(botaoDeConstruir('Torre'));
    expect(gravar).not.toHaveBeenCalled();
  });

  test('a recusa por falta de joias mostra a mensagem, desfaz e mantém o painel', async () => {
    const mensagem = 'Ainda faltam joias para isso.';
    const { app } = await abrir({
      saldo: 100,
      trocar: (repo) => ({
        ...repo,
        saveHousePurchase: async () => {
          throw new RemoteError({ kind: 'api', code: 'joias_insuficientes', status: 409, mensagem });
        },
      }),
    });
    await construir('Cerca');
    await waitFor(() => expect(app()?.aviso?.mensagem).toBe(mensagem));
    expect(screen.getByText('1 de 24')).toBeTruthy();
    expect(naCena('cerca')?.classList.contains('feita')).toBe(false);
    expect(painel('Cerca')).toBeTruthy();
  });

  test('a chaminé comprada solta fumaça e o segundo andar comemora a conquista', async () => {
    const { app } = await abrir({ saldo: 1500 });
    for (const nome of ['Sala de estar', 'Cozinha', 'Chaminé', 'Segundo andar']) {
      await construir(nome);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    await screen.findByText('5 de 24');
    expect(screen.getByTestId('fumaca')).toBeTruthy();
    await waitFor(() => expect(app()?.aviso?.mensagem).toBe('Conquista nova: 🏘️ Dois andares'));
    expect(app()?.evento).toBe('comemorando');
  });

  test('a conta de exemplo mostra a casa pela metade', async () => {
    await abrir({ comCasa: true });
    expect(screen.getByText('12 de 24')).toBeTruthy();
    expect(screen.queryByTestId('sapo-na-janela')).toBeNull();
  });

  test('o cais da próxima ilha fica trancado e diz quanto falta', async () => {
    const { app } = await abrir({ comCasa: true });
    expect(screen.getByTestId('cadeado')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Caminho para a próxima ilha, trancado' }));
    expect(app()?.aviso?.mensagem).toBe('A próxima ilha abre com a casa inteira. Faltam 12 partes.');
  });

  test('o botão de canto e o + levam para a Casa', async () => {
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar em casa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ganhar mais' }));
    expect(navegar).toHaveBeenCalledTimes(2);
    expect(navegar).toHaveBeenCalledWith({ to: '/casa' });
  });

  test('Esc no painel devolve o foco à parte que o abriu', async () => {
    await abrir();
    const cerca = parte(/^Construir Cerca,/);
    cerca.focus();
    await act(async () => {
      fireEvent.keyDown(cerca, { key: 'Enter' });
    });
    expect(document.activeElement).toBe(painel('Cerca'));
    await act(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(document.activeElement).toBe(cerca);
  });
});
