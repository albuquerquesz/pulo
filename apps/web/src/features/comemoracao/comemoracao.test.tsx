import { act, fireEvent, render, screen } from '@testing-library/react';

import { DEFAULT_TIMEZONE, JOIAS, MAX_HABITS_PER_DAY } from '@pulo/core/config/decisions';
import { createMemoryRepository } from '@pulo/core/data/memory-repository';
import { HOUR_MS } from '@pulo/core/domain/clock';
import { dateKeyOf, startOfLogicalDay } from '@pulo/core/domain/day';
import { habitsForDate, marcarHabito } from '@pulo/core/domain/habits';

import { MarcaDeFeito, voarAteOSaldo } from '@/ui/comemoracao';

import { criarContaDeExemplo } from '../../testing/conta-de-exemplo';
import { textoDoFimDoFoco } from '../casa/useFimDoFoco';
import { comemorarDiaCompleto, fechaODia, textoDoDiaCompleto } from './diaCompleto';
import { FaixaDoDia, FestaNoTopo } from './FestaDoDia';
import { ganhoDaEscrita } from './ganho';

/** Um dia em que os tetos já valem. */
const DIA = JOIAS.tetosValemDesde;

async function contaVazia() {
  const meioDoDia = startOfLogicalDay(DIA, DEFAULT_TIMEZONE) + 10 * HOUR_MS;
  const clock = { now: () => meioDoDia };
  const repo = createMemoryRepository(undefined, clock);
  for (let i = 0; i <= MAX_HABITS_PER_DAY; i += 1) {
    await repo.saveHabit({ id: `h${i}`, title: `Hábito ${i}`, weekdays: [0, 1, 2, 3, 4, 5, 6], state: 'ativo' });
  }
  const marcar = (i: number) => () => marcarHabito(repo, `h${i}`, DIA, clock.now());
  return { repo, clock, marcar };
}

const reduzir = (valor: boolean) => {
  document.documentElement.dataset.reduzirMovimento = String(valor);
};
const comWebAnimations = () => {
  const animate = vi.fn(() => ({ finished: Promise.resolve() }));
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate });
  return animate;
};

afterEach(() => {
  reduzir(false);
  Reflect.deleteProperty(Element.prototype, 'animate');
  window.sessionStorage.clear();
  document.body.innerHTML = '';
});

describe('joia ganha', () => {
  test('rende até o teto do dia; depois dele, nada', async () => {
    const { repo, marcar } = await contaVazia();
    for (let i = 0; i < MAX_HABITS_PER_DAY; i += 1) {
      expect(await ganhoDaEscrita(repo, marcar(i))).toBe(JOIAS.por.habitDone);
    }
    expect(await ganhoDaEscrita(repo, marcar(MAX_HABITS_PER_DAY))).toBe(0);
  });

  test('marcas que se cruzam não contam a mesma joia duas vezes', async () => {
    const { repo, marcar } = await contaVazia();
    const ganhos = await Promise.all([ganhoDaEscrita(repo, marcar(0)), ganhoDaEscrita(repo, marcar(1))]);
    expect(ganhos.reduce((a, b) => a + b, 0)).toBe(2 * JOIAS.por.habitDone);
  });

  test('a recusa da escrita segue para quem chamou', async () => {
    const { repo } = await contaVazia();
    await expect(ganhoDaEscrita(repo, () => Promise.reject(new Error('recusado')))).rejects.toThrow('recusado');
  });

  test('com ganho, a joia voa até o saldo e o "+N" sobe; sem ganho, nada entra na tela', async () => {
    comWebAnimations();
    const saldo = document.body.appendChild(document.createElement('span'));
    saldo.setAttribute('data-destino-das-joias', 'true');
    saldo.getClientRects = () => Object.assign([new DOMRect()], { item: () => null });
    const entradas: string[] = [];
    const observador = new MutationObserver((mudancas) => {
      for (const m of mudancas) for (const no of m.addedNodes) if (no instanceof HTMLElement) entradas.push(no.className);
    });
    observador.observe(document.body, { childList: true });
    await voarAteOSaldo({ x: 10, y: 10 }, 0);
    await Promise.resolve();
    expect(entradas).toEqual([]);
    await voarAteOSaldo({ x: 10, y: 10 }, 1);
    await Promise.resolve();
    expect(entradas).toEqual(['joia-voando', 'preco-subindo']);
    observador.disconnect();
  });

  test('com reduzir movimento, nada voa', async () => {
    const animate = comWebAnimations();
    reduzir(true);
    await voarAteOSaldo({ x: 10, y: 10 }, 3);
    expect(animate).not.toHaveBeenCalled();
  });
});

describe('check', () => {
  const marca = (feito: boolean) => <MarcaDeFeito feito={feito} className="m" />;

  test('estala ao marcar, não ao abrir feito nem ao desmarcar', () => {
    const vibrar = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrar });
    const { rerender } = render(marca(true));
    expect(screen.queryByTestId('faiscas')).toBeNull();
    rerender(marca(false));
    expect(screen.queryByTestId('faiscas')).toBeNull();
    rerender(marca(true));
    expect(screen.getByTestId('faiscas').children).toHaveLength(8);
    expect(vibrar).toHaveBeenCalledWith(12);
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  test('com reduzir movimento, só o ✓', () => {
    reduzir(true);
    const { rerender } = render(marca(false));
    rerender(marca(true));
    expect(screen.getByTestId('visto')).toBeTruthy();
    expect(screen.queryByTestId('faiscas')).toBeNull();
  });
});

describe('dia completo', () => {
  test('só fecha o dia a marca que faltava', () => {
    const habitos = [
      { id: 'a', feito: true },
      { id: 'b', feito: false },
    ];
    expect(fechaODia(habitos, 'b')).toBe(true);
    expect(fechaODia(habitos, 'a')).toBe(false);
    expect(fechaODia([...habitos, { id: 'c', feito: false }], 'b')).toBe(false);
  });

  test('comemora uma vez por dia, mesmo desmarcando e marcando de novo', async () => {
    const { repo, clock } = await criarContaDeExemplo();
    const user = await repo.getUser();
    if (!user) throw new Error('sem usuário');
    const hoje = dateKeyOf(clock.now(), user.timezone);
    expect(await comemorarDiaCompleto(repo, clock, user, 0)).toBeNull();
    for (const h of habitsForDate(await repo.listHabits(), hoje)) await marcarHabito(repo, h.id, hoje, clock.now());
    expect(await comemorarDiaCompleto(repo, clock, user, 0)).toMatchObject({ de: 0 });
    expect(await comemorarDiaCompleto(repo, clock, user, 0)).toBeNull();
  });

  test('texto com e sem mudança na sequência', () => {
    expect(textoDoDiaCompleto({ de: 3, para: 4 })).toBe('Dia completo! 4 dias seguidos');
    expect(textoDoDiaCompleto({ de: 0, para: 1 })).toBe('Dia completo! 1 dia seguido');
    expect(textoDoDiaCompleto({ de: 4, para: 4 })).toBe('Dia completo!');
  });

  test('a faixa fecha no toque', async () => {
    const fechar = vi.fn();
    render(<FaixaDoDia festa={{ de: 1, para: 2 }} onFechar={fechar} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Dia completo! 2 dias seguidos' })));
    expect(fechar).toHaveBeenCalled();
  });

  test('com reduzir movimento, sem folhas', () => {
    reduzir(true);
    render(<FestaNoTopo />);
    expect(screen.getByTestId('festa-no-topo').querySelector('.dia-folha')).toBeNull();
  });
});

describe('fim do foco', () => {
  test('com o teto atingido, o aviso não fala em joia', () => {
    expect(textoDoFimDoFoco(0)).toBe('Foco concluído!');
    expect(textoDoFimDoFoco(1)).toBe('Foco concluído! +1 joia');
    expect(textoDoFimDoFoco(3)).toBe('Foco concluído! +3 joias');
  });
});
