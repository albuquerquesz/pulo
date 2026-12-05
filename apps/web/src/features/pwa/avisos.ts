import { useCallback, useEffect, useRef, useState } from 'react';

import type { PushDevice, PushPreferences, PushPreferencesPatch, PushSubscribeBody } from '@pulo/core/api/push';
import { DEFAULT_PUSH_PREFERENCES } from '@pulo/core/api/push';
import { isRemoteError } from '@pulo/client';

import { useApp } from '../app';
import { temAvisos } from '../app/conta';
import { ehIos } from './instalar';

export type EstadoDosAvisos =
  /** Ainda perguntando ao navegador e ao servidor. */
  | 'carregando'
  /** Sem suporte, sem service worker (desenvolvimento), sem chaves no servidor ou sem conta: a tela não mostra nada. */
  | 'indisponivel'
  /** iPhone e iPad: o push só existe depois de adicionar o Pulo à Tela de Início. */
  | 'ios_instalar'
  | 'pode_pedir'
  /** A pessoa recusou no navegador: só ela reverte, nas configurações do aparelho. */
  | 'negado'
  | 'ativo';

export type AmbienteDePush = {
  temServiceWorker: boolean;
  temPushManager: boolean;
  temNotification: boolean;
  ios: boolean;
  abertoComoApp: boolean;
};

/** O estado dos avisos neste aparelho. Função pura: a tela e os testes usam a mesma. */
export function estadoDoAparelho(ambiente: AmbienteDePush, permissao: NotificationPermission | null, inscrito: boolean): Exclude<EstadoDosAvisos, 'carregando'> {
  if (!ambiente.temServiceWorker || !ambiente.temPushManager || !ambiente.temNotification) {
    return ambiente.ios && !ambiente.abertoComoApp ? 'ios_instalar' : 'indisponivel';
  }
  if (permissao === 'denied') return 'negado';
  return permissao === 'granted' && inscrito ? 'ativo' : 'pode_pedir';
}

/** A chave pública VAPID (base64url) no formato que `subscribe` pede. */
export function chaveDaInscricao(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64Url.length / 4) * 4, '=');
  const texto = atob(base64);
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i++) bytes[i] = texto.charCodeAt(i);
  return bytes;
}

/** O que a API guarda de uma inscrição do navegador; `null` se faltar alguma parte. */
export function inscricaoParaApi(inscricao: Pick<PushSubscription, 'toJSON'>): PushSubscribeBody | null {
  const { endpoint, keys } = inscricao.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) return null;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** A inscrição foi feita com esta chave do servidor? Se o servidor trocou de chave, a antiga nunca mais recebe. */
export function inscricaoUsaAChave(inscricao: Pick<PushSubscription, 'options'>, publicKey: string): boolean {
  const atual = inscricao.options.applicationServerKey;
  if (!atual) return true;
  const esperada = chaveDaInscricao(publicKey);
  const bytes = new Uint8Array(atual);
  return bytes.length === esperada.length && bytes.every((b, i) => b === esperada[i]);
}

function ambienteDoNavegador(): AmbienteDePush {
  return {
    temServiceWorker: 'serviceWorker' in navigator,
    temPushManager: 'PushManager' in window,
    temNotification: 'Notification' in window,
    ios: ehIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints),
    abertoComoApp: window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
  };
}

export type ResultadoDoTeste = 'enviado' | 'sem_aparelho' | 'muitos' | 'falhou';

export type Avisos = {
  estado: EstadoDosAvisos;
  preferencias: PushPreferences;
  aparelhos: PushDevice[];
  /** Mensagem curta do último erro, para a tela mostrar. */
  erro: string | null;
  ocupado: boolean;
  /** Pede a permissão e inscreve este aparelho. Chame direto do toque na tela (o iPhone exige). */
  ligar: () => void;
  desligar: () => Promise<void>;
  mudar: (patch: PushPreferencesPatch) => Promise<void>;
  testar: () => Promise<ResultadoDoTeste>;
  removerAparelho: (id: string) => Promise<void>;
};

/** Os avisos por push deste aparelho e da conta. Só use dentro de componente de cliente. */
export function useAvisos(): Avisos {
  const { repo } = useApp();
  const [estado, setEstado] = useState<EstadoDosAvisos>('carregando');
  const [preferencias, setPreferencias] = useState<PushPreferences>(DEFAULT_PUSH_PREFERENCES);
  const [aparelhos, setAparelhos] = useState<PushDevice[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // O registro do service worker e a chave ficam prontos antes do toque: `subscribe` precisa rodar dentro do gesto.
  const pronto = useRef<{ registro: ServiceWorkerRegistration; publicKey: string } | null>(null);

  const recarregarDaConta = useCallback(async () => {
    if (!temAvisos(repo)) return;
    const [prefs, lista] = await Promise.all([repo.getPushPreferences(), repo.listPushDevices()]);
    setPreferencias(prefs);
    setAparelhos(lista);
  }, [repo]);

  useEffect(() => {
    let vivo = true;
    const definir = (e: EstadoDosAvisos) => vivo && setEstado(e);
    (async () => {
      if (!temAvisos(repo)) return definir('indisponivel');
      const ambiente = ambienteDoNavegador();
      const sugerido = estadoDoAparelho(ambiente, null, false);
      if (sugerido === 'ios_instalar' || sugerido === 'indisponivel') return definir(sugerido);
      try {
        const publicKey = await repo.getPushConfig();
        const registro = await navigator.serviceWorker.getRegistration('/');
        if (!registro) return definir('indisponivel');
        pronto.current = { registro, publicKey };
        let inscricao = await registro.pushManager.getSubscription();
        if (inscricao && !inscricaoUsaAChave(inscricao, publicKey)) {
          // O servidor trocou de chave: a inscrição antiga não recebe mais. Recomeça.
          await inscricao.unsubscribe();
          inscricao = null;
        }
        const dados = inscricao ? inscricaoParaApi(inscricao) : null;
        // Já inscrito: renova no servidor (marca o aparelho como visto e conserta se o servidor o perdeu).
        if (dados) await repo.subscribePush(dados).catch(() => undefined);
        await recarregarDaConta();
        definir(estadoDoAparelho(ambiente, Notification.permission, dados !== null));
      } catch {
        // Servidor sem chaves, sem rede ou sem conta: a tela não oferece o que não vai funcionar.
        definir('indisponivel');
      }
    })();
    return () => {
      vivo = false;
    };
  }, [repo, recarregarDaConta]);

  const ligar = useCallback(() => {
    const preparado = pronto.current;
    if (!preparado || !temAvisos(repo)) return;
    setErro(null);
    setOcupado(true);
    // `subscribe` é a primeira chamada do toque: o navegador pede a permissão aqui, ainda dentro do gesto.
    preparado.registro.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: chaveDaInscricao(preparado.publicKey) })
      .then(async (inscricao) => {
        const dados = inscricaoParaApi(inscricao);
        if (!dados) throw new Error('inscricao_incompleta');
        await repo.subscribePush(dados);
        await recarregarDaConta();
        setEstado('ativo');
      })
      .catch((falha: unknown) => {
        if (falha instanceof DOMException && falha.name === 'NotAllowedError') return setEstado('negado');
        setErro(isRemoteError(falha) ? falha.message : 'Não consegui ligar os avisos. Tente de novo.');
      })
      .finally(() => setOcupado(false));
  }, [repo, recarregarDaConta]);

  const desligar = useCallback(async () => {
    const preparado = pronto.current;
    if (!preparado || !temAvisos(repo)) return;
    setErro(null);
    setOcupado(true);
    try {
      const inscricao = await preparado.registro.pushManager.getSubscription();
      if (inscricao) {
        await repo.unsubscribePush(inscricao.endpoint);
        await inscricao.unsubscribe();
      }
      await recarregarDaConta();
      setEstado('pode_pedir');
    } catch (falha) {
      setErro(isRemoteError(falha) ? falha.message : 'Não consegui desligar os avisos. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  }, [repo, recarregarDaConta]);

  const mudar = useCallback(
    async (patch: PushPreferencesPatch) => {
      if (!temAvisos(repo)) return;
      setErro(null);
      const anterior = preferencias;
      // Mostra a escolha na hora e volta atrás se o servidor recusar.
      setPreferencias({ ...preferencias, ...patch, silencio: patch.silencio === undefined ? preferencias.silencio : patch.silencio });
      try {
        setPreferencias(await repo.savePushPreferences(patch));
      } catch (falha) {
        setPreferencias(anterior);
        setErro(isRemoteError(falha) ? falha.message : 'Não consegui salvar. Tente de novo.');
      }
    },
    [repo, preferencias],
  );

  const testar = useCallback(async (): Promise<ResultadoDoTeste> => {
    if (!temAvisos(repo)) return 'falhou';
    setErro(null);
    setOcupado(true);
    try {
      const resumo = await repo.sendPushTest();
      await recarregarDaConta();
      return resumo.enviados > 0 ? 'enviado' : 'falhou';
    } catch (falha) {
      if (isRemoteError(falha) && falha.code === 'muitos_testes') return 'muitos';
      if (isRemoteError(falha) && falha.code === 'nao_encontrado') return 'sem_aparelho';
      setErro(isRemoteError(falha) ? falha.message : 'Não consegui enviar o teste. Tente de novo.');
      return 'falhou';
    } finally {
      setOcupado(false);
    }
  }, [repo, recarregarDaConta]);

  const removerAparelho = useCallback(
    async (id: string) => {
      if (!temAvisos(repo)) return;
      setErro(null);
      try {
        await repo.removePushDevice(id);
        await recarregarDaConta();
        // Se era este aparelho, a inscrição local ainda existe: o próximo carregamento a renova. Para sumir de verdade, desligue por aqui.
      } catch (falha) {
        setErro(isRemoteError(falha) ? falha.message : 'Não consegui remover. Tente de novo.');
      }
    },
    [repo, recarregarDaConta],
  );

  return { estado, preferencias, aparelhos, erro, ocupado, ligar, desligar, mudar, testar, removerAparelho };
}
