import { useCallback, useEffect, useRef, useState } from 'react';

import { remainingMs, timerSnapshot } from '@pulo/core/domain/foco';
import type { FocusSession } from '@pulo/core/domain/types';
import { focosPagos, joiasDoFoco, sobraDoTetoDeFoco } from '@pulo/core/domain/joias';

import { useApp } from '../app';
import { temPreferencias } from '../app/conta';
import {
  abrirFoco,
  concluir,
  ehConflito,
  esperaDeNovaTentativa,
  FOCO_OCIOSO,
  iniciar,
  parar,
  reler,
  retomar,
  TEXTO_CONCLUIU_FORA,
  type EstadoDoFoco,
  type ExtrasDoFoco,
} from '../foco/logic';
import { joiasEstimadas } from './logic';

export interface FimNaTela {
  aoAcabar: () => void;
  aoConcluir: (joias: number) => void;
}

/**
 * O foco da Casa: começar, parar e terminar sozinho no tempo. A contagem não vai para a tela.
 * `aoGanhar` é chamado quando a estimativa de joias sobe (o +1 que sai do sapo).
 * Quando o tempo acaba com a tela aberta, `aoAcabar` vem antes de a tela sair do foco e `aoConcluir` traz as joias
 * que a sessão pagou de verdade, já com o teto do dia.
 */
export function useFoco(aoGanhar: (joias: number) => void, { aoAcabar, aoConcluir }: FimNaTela) {
  const { repo, clock, user, versao, refresh, emitirEvento, mostrarAviso } = useApp();
  const [estado, setEstado] = useState<EstadoDoFoco | null>(null);
  const [estimativa, setEstimativa] = useState(0);
  const mostradas = useRef(0);
  /** O que o teto do dia ainda deixa o foco aberto render. */
  const sobra = useRef(Number.POSITIVE_INFINITY);
  const ocupado = useRef(false);
  /** Falhas seguidas ao concluir e a hora a partir da qual vale tentar de novo. */
  const tentativas = useRef({ falhas: 0, ate: 0 });
  /** A releitura da abertura que falhou volta a ser tentada, com espera crescente. */
  const [reabertura, setReabertura] = useState(0);
  const abertura = useRef<{ falhas: number; timer?: ReturnType<typeof setTimeout> }>({ falhas: 0 });
  useEffect(() => () => clearTimeout(abertura.current.timer), []);
  const ganhar = useRef(aoGanhar);
  const fim = useRef({ aoAcabar, aoConcluir });
  useEffect(() => {
    ganhar.current = aoGanhar;
    fim.current = { aoAcabar, aoConcluir };
  });

  const medirSobra = useCallback(
    async (sessao: FocusSession) => {
      sobra.current = sobraDoTetoDeFoco(sessao, await repo.listSessions());
    },
    [repo],
  );

  const anunciar = useCallback((calculadas: number) => {
    const total = Math.min(calculadas, sobra.current);
    if (total > mostradas.current) ganhar.current(total - mostradas.current);
    mostradas.current = total;
    setEstimativa(total);
  }, []);

  const concluiuNaTela = useCallback(
    async (id: string) => {
      const pagos = focosPagos(await repo.listSessions());
      fim.current.aoConcluir(pagos.find((f) => f.session.id === id)?.joias ?? 0);
    },
    [repo],
  );

  const aplicar = useCallback(
    (e: EstadoDoFoco) => {
      const concluida = e.fase === 'concluida' && !e.concluiuFora ? e.sessao : null;
      if (concluida) fim.current.aoAcabar();
      setEstado(e);
      if (e.fase === 'ativa') return;
      // Ao acabar, o +1 que faltava sai com a conta de verdade da sessão.
      if (e.sessao && !e.concluiuFora) anunciar(joiasDoFoco(e.sessao));
      mostradas.current = 0;
      setEstimativa(0);
      if (e.concluiuFora) mostrarAviso({ mensagem: TEXTO_CONCLUIU_FORA });
      if (e.feliz) emitirEvento('feliz');
      if (e.marco) {
        emitirEvento('pouso');
        mostrarAviso({ mensagem: 'Seu sapo cresceu! Olha só a lagoa nova.' });
      }
      refresh();
      if (concluida) void concluiuNaTela(concluida.id);
    },
    [anunciar, concluiuNaTela, emitirEvento, mostrarAviso, refresh],
  );

  /** Uma ação de cada vez; a recusa do servidor já foi avisada pelo repositório. */
  const executar = useCallback(
    async (acao: () => Promise<EstadoDoFoco>, depois: (e: EstadoDoFoco) => void = aplicar, aoFalhar?: (erro: unknown) => Promise<void>) => {
      if (ocupado.current) return;
      ocupado.current = true;
      try {
        depois(await acao());
      } catch (erro) {
        // A tela fica como estava, a menos que quem chamou saiba o que fazer.
        await aoFalhar?.(erro);
      } finally {
        ocupado.current = false;
      }
    },
    [aplicar],
  );

  /**
   * Um toque da pessoa. Se o servidor recusou porque o foco mudou em outro aparelho, relê e mostra como está.
   * Só nos toques: reler a cada recusa da abertura repetiria sem fim.
   */
  const agir = useCallback(
    (acao: () => Promise<EstadoDoFoco>) =>
      executar(acao, aplicar, async (erro) => {
        if (!ehConflito(erro)) return;
        // Sem rede para reler, a tela fica como estava.
        await reler(repo).then(refresh, () => undefined);
      }),
    [executar, aplicar, repo, refresh],
  );

  // Ao abrir (ou ao mudar a versão): uma sessão em andamento volta direto, sem repetir o +1 do que já passou.
  useEffect(() => {
    if (!user) return;
    clearTimeout(abertura.current.timer);
    void executar(
      async () => {
        const atual = await abrirFoco(repo, clock, user);
        if (atual.sessao) await medirSobra(atual.sessao);
        return atual;
      },
      (e) => {
        abertura.current.falhas = 0;
        if (e.fase === 'ativa' && e.sessao) {
          mostradas.current = Math.min(joiasEstimadas(e.sessao, clock.now()), sobra.current);
          setEstimativa(mostradas.current);
          setEstado(e);
        } else if (e.fase === 'concluida') aplicar(e);
        else {
          // Sem foco aberto, o saldo de verdade já traz as joias (o foco pode ter acabado em outro aparelho).
          mostradas.current = 0;
          setEstimativa(0);
          setEstado((atual) => (atual?.fase === 'ativa' ? e : (atual ?? e)));
        }
      },
      async () => {
        abertura.current.falhas += 1;
        abertura.current.timer = setTimeout(() => setReabertura((n) => n + 1), esperaDeNovaTentativa(abertura.current.falhas));
      },
    );
  }, [repo, clock, user, versao, reabertura, executar, aplicar, medirSobra]);

  const sessao = estado?.fase === 'ativa' ? estado.sessao : null;

  /** Conclui; se falhar, espera cada vez mais. Numa recusa por conflito, relê o servidor e larga o foco já encerrado. */
  const terminar = useCallback(
    async (id: string): Promise<EstadoDoFoco> => {
      if (!user) return FOCO_OCIOSO;
      const t = tentativas.current;
      try {
        const e = await concluir(repo, clock, user);
        t.falhas = 0;
        return e;
      } catch (erro) {
        t.falhas += 1;
        t.ate = clock.now() + esperaDeNovaTentativa(t.falhas);
        if (!ehConflito(erro)) throw erro;
        await reler(repo);
        if ((await repo.listSessions()).some((s) => s.id === id && s.state === 'em_andamento')) throw erro;
        t.falhas = 0;
        refresh();
        return FOCO_OCIOSO;
      }
    },
    [repo, clock, user, refresh],
  );

  useEffect(() => {
    if (!sessao || !user) return;
    const id = setInterval(() => {
      const agora = clock.now();
      if (timerSnapshot(sessao, agora).state !== 'concluido') anunciar(joiasEstimadas(sessao, agora));
      else if (agora >= tentativas.current.ate) void executar(() => terminar(sessao.id));
    }, 1000);
    return () => clearInterval(id);
  }, [sessao, clock, user, executar, anunciar, terminar]);

  return {
    focando: sessao !== null,
    /** Pausado em outra tela ou aparelho: quanto falta, parado. `null` fora da pausa. */
    restanteNaPausaMs: sessao?.pausedSince === undefined ? null : remainingMs(sessao, sessao.pausedSince),
    /** Joias a somar ao saldo enquanto o foco roda. */
    estimativa,
    /** Devolve `true` só quando o foco começou. */
    comecar: async (minutos: number, extras: ExtrasDoFoco): Promise<boolean> => {
      if (!user) return false;
      let comecou = false;
      await agir(async () => {
        const e = await iniciar(repo, clock, user, minutos, extras);
        comecou = e.fase === 'ativa';
        // Sem bloco, os minutos escolhidos viram a duração preferida. A falha já é avisada pelo repositório.
        if (e.sessao && !extras.blockId && temPreferencias(repo)) void repo.savePreferences({ focusMinutes: minutos }).catch(() => undefined);
        if (e.sessao) await medirSobra(e.sessao);
        mostradas.current = 0;
        tentativas.current = { falhas: 0, ate: 0 };
        return e;
      });
      return comecou;
    },
    parar: async () => {
      if (user) await agir(() => parar(repo, clock, user));
    },
    retomar: async () => {
      if (user) await agir(() => retomar(repo, clock, user));
    },
  };
}
