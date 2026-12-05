import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

/** O evento que o Chrome e o Edge disparam quando o app pode ser instalado (ainda não faz parte do TypeScript). */
export type EventoDeInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type EstadoDeInstalacao =
  /** Já aberto como app (tela inicial) ou instalado agora. */
  | 'instalado'
  /** O navegador deixa instalar com um toque. */
  | 'pode_instalar'
  /** iPhone e iPad: só pelo menu Compartilhar do Safari. */
  | 'ios'
  /** Nada a oferecer (navegador sem suporte, ou o prompt ainda não chegou). */
  | 'indisponivel';

type EntradaDoEstado = {
  instalado: boolean;
  temPrompt: boolean;
  ios: boolean;
  /** Service worker só existe em HTTPS ou localhost; sem ele o app não é instalável de verdade. */
  suporte: boolean;
};

/** Decide o que a tela mostra. Função pura: a tela e os testes usam a mesma. */
export function estadoDeInstalacao({ instalado, temPrompt, ios, suporte }: EntradaDoEstado): EstadoDeInstalacao {
  if (instalado) return 'instalado';
  if (temPrompt) return 'pode_instalar';
  if (ios && suporte) return 'ios';
  return 'indisponivel';
}

/** iPhone, iPad e iPad com o Safari "de computador" (que se anuncia como Mac mas tem toque). */
export function ehIos(agente: string, plataforma: string, pontosDeToque: number): boolean {
  if (/iPhone|iPad|iPod/.test(agente)) return true;
  return plataforma === 'MacIntel' && pontosDeToque > 1;
}

/** Aberto da tela inicial, sem a barra do navegador. */
export function abertoComoApp(janela: Pick<Window, 'matchMedia'>, navegador: { standalone?: boolean }): boolean {
  return janela.matchMedia('(display-mode: standalone)').matches || navegador.standalone === true;
}

export type Instalacao = {
  estado: EstadoDeInstalacao;
  /** Abre o prompt do navegador. Devolve se a pessoa aceitou. */
  instalar: () => Promise<boolean>;
};

const semAssinatura = () => () => undefined;

/** Acompanha o modo de exibição: abrir da tela inicial troca para `standalone`. */
function aoMudarModoDeExibicao(aviso: () => void): () => void {
  const consulta = window.matchMedia('(display-mode: standalone)');
  consulta.addEventListener('change', aviso);
  return () => consulta.removeEventListener('change', aviso);
}

/** Vigia o navegador: guarda o prompt de instalação e acompanha a instalação. Só use dentro de componente de cliente. */
export function useInstalacao(): Instalacao {
  const [prompt, setPrompt] = useState<EventoDeInstalacao | null>(null);
  const [instaladoAgora, setInstaladoAgora] = useState(false);
  // Fatos do navegador: no servidor valem "não" (e a tela não desenha nada), no cliente valem o que o navegador diz.
  const abertoDaTelaInicial = useSyncExternalStore(
    aoMudarModoDeExibicao,
    () => abertoComoApp(window, navigator as { standalone?: boolean }),
    () => false,
  );
  const ios = useSyncExternalStore(semAssinatura, () => ehIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints), () => false);
  const suporte = useSyncExternalStore(semAssinatura, () => 'serviceWorker' in navigator, () => false);

  useEffect(() => {
    const aoChegar = (evento: Event) => {
      // Segura o mini aviso do Chrome: a instalação é oferecida pela nossa tela.
      evento.preventDefault();
      setPrompt(evento as EventoDeInstalacao);
    };
    const aoInstalar = () => {
      setPrompt(null);
      setInstaladoAgora(true);
    };
    window.addEventListener('beforeinstallprompt', aoChegar);
    window.addEventListener('appinstalled', aoInstalar);
    return () => {
      window.removeEventListener('beforeinstallprompt', aoChegar);
      window.removeEventListener('appinstalled', aoInstalar);
    };
  }, []);

  const instalar = useCallback(async () => {
    if (!prompt) return false;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    // O evento só vale uma vez.
    setPrompt(null);
    return outcome === 'accepted';
  }, [prompt]);

  const estado = estadoDeInstalacao({ instalado: abertoDaTelaInicial || instaladoAgora, temPrompt: prompt !== null, ios, suporte });
  return { estado, instalar };
}
