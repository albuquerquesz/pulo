import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { FROG_EVENT_MS, RECARGA } from '@pulo/core/config/decisions';
import { createRemoteRepository, isRemoteError } from '@pulo/client';
import { systemClock } from '@pulo/core/domain/clock';
import type { WeeklyAiClient } from '@pulo/core/domain/ia';
import type { Clock, FrogEvent, Repository, User } from '@pulo/core/domain/types';
import { eventoAtivo } from '@/mascot';

import { MENSAGEM_LOGIN, MENSAGEM_SAIR, MENSAGEM_SESSAO_ACABOU, type Autenticacao, type MudancaDeConta, type PessoaLogada } from '../sessao/auth';
import { ambienteDoApp, endpointDaIa } from '../sessao/config';
import { useVoltaDaPagina } from '../sessao/useVoltaDaPagina';
import { apagarTodosOsDados, concluirOnboarding, criarClienteDeIa, perfilCom, salvarPerfil, type DadosDoOnboarding } from './core';
import { temAvisosDeConquista, temConta, temRecarga } from './conta';
import { textoDasConquistas } from './conquistas';
import { criarFonteLocal, criarFonteRemota, type PropostaFonte } from '../semana/fonte';
import { comAvisosDeErro, repositorioFechado } from './repositorio';
import { limparAvisosDoAparelho } from '../pwa/sair';

export interface Aviso {
  id: number;
  mensagem: string;
  variante?: 'sucesso' | 'atencao';
  acao?: string;
  onAcao?: () => void;
  /** Não é trocado por outro: o próximo espera ele sair. */
  fixo?: boolean;
}

type AvisoNaFila = Aviso & { ms: number };

export interface AppValue {
  repo: Repository;
  clock: Clock;
  user: User | null;
  /** Lendo o repositório pela primeira vez. */
  carregando: boolean;
  /** Muda a cada `refresh()`: telas recarregam quando muda. */
  versao: number;
  refresh(): void;
  aiClient: WeeklyAiClient | null;
  /** De onde vem a proposta da semana e quem aplica a decisão: o servidor (conta) ou o app (repositório em memória dos testes). Escolhida junto com o repositório. */
  propostas: PropostaFonte;

  /**
   * Em que pé está a abertura: `carregando`, `login` (sem sessão), `sem_conexao` (tem sessão mas o servidor
   * não respondeu) ou `pronto` (só aí `repo` tem dados).
   */
  fase: FaseDoApp;
  /** Pessoa logada. */
  pessoa: PessoaLogada | null;
  /** Grava nome e foto. Lança com texto em português se o servidor recusar; com a sessão vencida, volta ao login. */
  editarConta(mudanca: MudancaDeConta): Promise<void>;
  /** Exclui a conta de vez e volta à entrada. A tela pede a confirmação antes. */
  excluirConta(): Promise<void>;
  /** O login está configurado (há endereço da API). Sem ele não dá para entrar. */
  loginDisponivel: boolean;
  entrando: boolean;
  erroDeLogin: string | null;
  entrar(): Promise<void>;
  sair(): Promise<void>;
  /** Tenta abrir de novo (depois de `sem_conexao`). */
  tentarDeNovo(): Promise<void>;

  concluirOnboarding(dados: DadosDoOnboarding): Promise<void>;
  atualizarPerfil(patch: Parameters<typeof salvarPerfil>[2]): Promise<void>;
  apagarDados(): Promise<void>;

  /** Evento transitório do sapo, ainda dentro da janela. */
  evento: FrogEvent | null;
  emitirEvento(tipo: FrogEvent): void;

  aviso: Aviso | null;
  mostrarAviso(a: Omit<Aviso, 'id'>, ms?: number): void;
  esconderAviso(): void;
}

export type FaseDoApp = 'carregando' | 'login' | 'sem_conexao' | 'pronto';

const AppContext = createContext<AppValue | null>(null);

const PRIORIDADE: FrogEvent[] = ['pouso', 'surpreso', 'comemorando', 'construindo', 'feliz'];

export interface AppProviderProps {
  children: ReactNode;
  /** Para testes: usa este repositório como se viesse do servidor, sem passar pelo login. */
  repoInicial?: Repository;
  relogioInicial?: Clock;
  /** Login (veja `autenticacaoDoApp`). `null` ou ausente = login não configurado. */
  autenticacao?: Autenticacao | null;
}

interface Ativo {
  repo: Repository;
  clock: Clock;
  propostas: PropostaFonte;
}

const SEM_DADOS: Ativo = {
  repo: repositorioFechado,
  clock: systemClock,
  propostas: criarFonteLocal(repositorioFechado, systemClock, null),
};

export function AppProvider({ children, repoInicial, relogioInicial, autenticacao = null }: AppProviderProps) {
  const relogioReal = relogioInicial ?? systemClock;
  const auth = autenticacao;
  const [ativo, setAtivo] = useState<Ativo>(SEM_DADOS);
  const [fase, setFase] = useState<FaseDoApp>('carregando');
  const [pessoa, setPessoa] = useState<PessoaLogada | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [erroDeLogin, setErroDeLogin] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const carregando = fase === 'carregando';
  /** O perfil mais novo, para duas mudanças seguidas não partirem do mesmo. */
  const perfilRef = useRef(user);
  useLayoutEffect(() => {
    perfilRef.current = user;
  }, [user]);
  const [versao, setVersao] = useState(0);
  const refresh = useCallback(() => setVersao((v) => v + 1), []);
  const aiClient = useMemo(() => criarClienteDeIa(endpointDaIa(ambienteDoApp(), import.meta.env.DEV)), []);

  // Eventos do sapo
  const [evento, setEvento] = useState<FrogEvent | null>(null);
  const eventoRef = useRef<{ tipo: FrogEvent; desde: number } | null>(null);
  const timerEvento = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const emitirEvento = useCallback((tipo: FrogEvent) => {
    const agora = systemClock.now();
    const atual = eventoAtivo(eventoRef.current, agora, FROG_EVENT_MS);
    if (atual && PRIORIDADE.indexOf(atual) < PRIORIDADE.indexOf(tipo)) return;
    eventoRef.current = { tipo, desde: agora };
    setEvento(tipo);
    clearTimeout(timerEvento.current);
    timerEvento.current = setTimeout(() => {
      setEvento(eventoAtivo(eventoRef.current, systemClock.now(), FROG_EVENT_MS));
    }, FROG_EVENT_MS[tipo] + 20);
  }, []);

  // Aviso (toast)
  const [fila, setFila] = useState<readonly AvisoNaFila[]>([]);
  const aviso = fila[0] ?? null;
  const contadorAviso = useRef(0);
  const esconderAviso = useCallback(() => setFila((atual) => atual.slice(1)), []);
  const mostrarAviso = useCallback((a: Omit<Aviso, 'id'>, ms = 4000) => {
    contadorAviso.current += 1;
    const novo: AvisoNaFila = { ...a, id: contadorAviso.current, ms };
    // Um aviso comum troca o anterior na hora; com um `fixo` no meio, espera a vez.
    setFila((atual) => {
      const ultimo = atual.at(-1);
      return ultimo && !ultimo.fixo && !novo.fixo ? [...atual.slice(0, -1), novo] : [...atual, novo];
    });
  }, []);
  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(esconderAviso, aviso.ms);
    return () => clearTimeout(timer);
  }, [aviso, esconderAviso]);

  // `abrir` é criado antes do aviso na ordem de leitura, mas só o chama depois: a ref evita depender dele.
  const mostrarAvisoRef = useRef(mostrarAviso);
  useLayoutEffect(() => {
    mostrarAvisoRef.current = mostrarAviso;
  });

  useEffect(
    () => () => {
      clearTimeout(timerEvento.current);
    },
    [],
  );

  // O que uma escrita destrava é anunciado aqui, em qualquer tela.
  useEffect(() => {
    const repo = ativo.repo;
    if (!temAvisosDeConquista(repo)) return;
    return repo.onNewAchievements((novas) => {
      mostrarAviso({ mensagem: textoDasConquistas(novas), fixo: true });
      emitirEvento('comemorando');
    });
  }, [ativo, mostrarAviso, emitirEvento]);

  // Muda a cada fim de sessão: respostas atrasadas de uma sessão antiga não mexem na tela.
  const sessaoRef = useRef(0);
  const encerrarSessao = useCallback((mensagem: string | null) => {
    sessaoRef.current += 1;
    setErroDeLogin(mensagem);
    setPessoa(null);
    setUser(null);
    setAtivo(SEM_DADOS);
    setFase('login');
    setVersao((v) => v + 1);
  }, []);

  /**
   * ÚNICO lugar que escolhe de onde vêm os dados: com sessão, o RemoteRepository; sem sessão, a tela de login.
   */
  const abrir = useCallback(async () => {
    try {
      if (repoInicial) {
        setPessoa(auth ? await auth.sessaoAtual() : null);
        setAtivo({ repo: repoInicial, clock: relogioReal, propostas: criarFonteLocal(repoInicial, relogioReal, aiClient) });
        setUser(await repoInicial.getUser());
        setFase('pronto');
        return;
      }
      const quem = auth ? await auth.sessaoAtual() : null;
      setPessoa(quem);
      if (auth && quem) {
        const remoto = await createRemoteRepository({ ...auth.rede(), clock: systemClock });
        const sessao = sessaoRef.current;
        const sessaoExpirou = () => {
          if (sessao === sessaoRef.current) encerrarSessao(MENSAGEM_SESSAO_ACABOU);
        };
        const repo = comAvisosDeErro(remoto, {
          avisar: (mensagem) => mostrarAvisoRef.current({ mensagem, variante: 'atencao' }),
          sessaoExpirou,
        });
        const propostas = criarFonteRemota(remoto, { sessaoExpirou });
        setAtivo({ repo, clock: systemClock, propostas });
        setUser(await repo.getUser());
        setFase('pronto');
      } else {
        setAtivo(SEM_DADOS);
        setUser(null);
        setFase('login');
      }
    } catch (erro) {
      setAtivo(SEM_DADOS);
      setUser(null);
      // Sessão que o servidor recusou volta ao login; falta de rede mostra "sem sinal" com nova tentativa.
      if (isRemoteError(erro) && erro.kind === 'sessao') encerrarSessao(MENSAGEM_SESSAO_ACABOU);
      else setFase('sem_conexao');
    } finally {
      setVersao((v) => v + 1);
    }
  }, [auth, repoInicial, relogioReal, aiClient, encerrarSessao]);

  const tentarDeNovo = useCallback(async () => {
    setFase('carregando');
    await abrir();
  }, [abrir]);

  const entrar = useCallback(async () => {
    if (!auth) {
      setErroDeLogin('O login ainda não está configurado neste app.');
      return;
    }
    setEntrando(true);
    setErroDeLogin(null);
    try {
      // Deu certo: a página está saindo para o Google, então o botão continua ocupado.
      await auth.entrarComGoogle();
    } catch {
      setErroDeLogin(MENSAGEM_LOGIN);
      setEntrando(false);
    }
  }, [auth]);
  useVoltaDaPagina(() => setEntrando(false));

  const sair = useCallback(async () => {
    // Antes de encerrar a sessão (o cookie ainda vale): tira este aparelho dos avisos e limpa o cache do app.
    await limparAvisosDoAparelho(ativo.repo);
    try {
      await auth?.sair();
    } catch {
      // O cookie é HttpOnly e continua valendo: fingir que saiu deixaria a conta aberta no aparelho.
      mostrarAviso({ mensagem: MENSAGEM_SAIR, variante: 'atencao' });
      return;
    }
    encerrarSessao(null);
  }, [auth, ativo, mostrarAviso, encerrarSessao]);

  const editarConta = useCallback(
    async (mudanca: MudancaDeConta) => {
      const sessao = sessaoRef.current;
      try {
        await auth?.atualizarConta(mudanca);
      } catch (erro) {
        if (isRemoteError(erro) && erro.kind === 'sessao' && sessao === sessaoRef.current) encerrarSessao(MENSAGEM_SESSAO_ACABOU);
        throw erro;
      }
      setPessoa((atual) => (atual ? { ...atual, ...mudanca } : atual));
    },
    [auth, encerrarSessao],
  );

  const excluirConta = useCallback(async () => {
    if (!temConta(ativo.repo)) return;
    await ativo.repo.deleteAccount();
    // O servidor já apagou os aparelhos da conta; falta cancelar a inscrição do navegador e limpar o cache.
    await limparAvisosDoAparelho(ativo.repo);
    // O servidor já apagou o cookie: não há sessão para encerrar.
    encerrarSessao(null);
  }, [ativo, encerrarSessao]);

  // Abertura
  useEffect(() => {
    (async () => {
      await abrir();
    })();
    // Só na primeira vez: depois, cada ação chama `abrir` por conta própria.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ao voltar para a aba, busca o que mudou em outro aparelho.
  const releuEm = useRef(Number.NEGATIVE_INFINITY);
  useEffect(() => {
    const repo = ativo.repo;
    if (!temRecarga(repo)) return;
    let vale = true;
    const aoVoltar = () => {
      const agora = ativo.clock.now();
      if (document.visibilityState !== 'visible' || agora - releuEm.current < RECARGA.aoVoltarIntervaloMs) return;
      releuEm.current = agora;
      void (async () => {
        try {
          await repo.reload();
          const lido = await repo.getUser();
          if (!vale) return;
          setUser(lido);
          refresh();
        } catch {
          // Sem rede, a tela fica com o que tinha; a próxima volta tenta de novo.
        }
      })();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      vale = false;
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [ativo, refresh]);

  const onboarding = useCallback(
    async (dados: DadosDoOnboarding) => {
      const sessao = sessaoRef.current;
      const u = await concluirOnboarding(ativo.repo, ativo.clock, dados);
      // Quem saiu enquanto salvava não volta a ter usuário na tela.
      if (sessao !== sessaoRef.current) return;
      setUser(u);
      setVersao((v) => v + 1);
    },
    [ativo],
  );

  const atualizarPerfil = useCallback(
    async (patch: Parameters<typeof salvarPerfil>[2]) => {
      const atual = perfilRef.current;
      if (!atual) return;
      // A tela muda na hora, e a próxima mudança parte desta, mesmo antes de o servidor responder.
      const proximo = perfilCom(atual, patch);
      perfilRef.current = proximo;
      setUser(proximo);
      try {
        await salvarPerfil(ativo.repo, atual, patch);
      } catch {
        // O repositório remoto já avisou o que houve e voltou ao que era: a tela volta junto.
        const guardado = await ativo.repo.getUser();
        if (perfilRef.current) {
          perfilRef.current = guardado;
          setUser(guardado);
        }
      }
      setVersao((v) => v + 1);
    },
    [ativo],
  );

  const apagarDados = useCallback(async () => {
    const sessao = sessaoRef.current;
    const { repo } = ativo;
    try {
      await apagarTodosOsDados(repo);
    } catch {
      // Aviso já mostrado. Parte pode ter sido apagada: relê o servidor.
      if (temRecarga(repo)) await repo.reload().catch(() => undefined);
    }
    const lido = await repo.getUser();
    if (sessao !== sessaoRef.current) return;
    setUser(lido);
    setVersao((v) => v + 1);
  }, [ativo]);

  const valor = useMemo<AppValue>(
    () => ({
      repo: ativo.repo,
      clock: ativo.clock,
      user,
      carregando,
      versao,
      refresh,
      aiClient,
      propostas: ativo.propostas,
      fase,
      pessoa,
      editarConta,
      excluirConta,
      loginDisponivel: auth !== null,
      entrando,
      erroDeLogin,
      entrar,
      sair,
      tentarDeNovo,
      concluirOnboarding: onboarding,
      atualizarPerfil,
      apagarDados,
      evento,
      emitirEvento,
      aviso,
      mostrarAviso,
      esconderAviso,
    }),
    [ativo, user, carregando, versao, refresh, aiClient, fase, pessoa, editarConta, excluirConta, auth, entrando, erroDeLogin, entrar, sair, tentarDeNovo, onboarding, atualizarPerfil, apagarDados, evento, emitirEvento, aviso, mostrarAviso, esconderAviso],
  );

  return <AppContext.Provider value={valor}>{children}</AppContext.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp precisa estar dentro de AppProvider.');
  return v;
}
