import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from '@tanstack/react-router';

import { isRemoteError, mensagemDeErro } from '@pulo/client';
import { verConquistas } from '@pulo/core/domain/achievements';
import { comprarParte, type ParteId } from '@pulo/core/domain/casa';
import { CasaDaIlha } from '@/mascot/ilha/CasaDaIlha';
import { BarraValor, BotaoCanto, Joia, Nuvens, useCamera, type LimitesDaCamera } from '@/ui';
import { centroNaTela, type PontoNaTela } from '@/ui/compra';

import { useApp, useCarregar, useConfirmacao } from '../app';
import { carregarIlha, conquistasNovas, ilhaNaTela, textoDaConquista, textoDoPortal } from './logic';
import { PainelDaParte } from './PainelDaParte';
import { useChegadaDaParte } from './useChegadaDaParte';

/** Com o painel aberto, a ilha inteira fica à vista, com folga em cima para o saldo. */
const ILHA_INTEIRA = '-150 -320 1300 1245';

/**
 * A câmera da ilha: abre mostrando a mansão toda, com a torre abaixo do saldo e do contador.
 * O centro não sai do miolo da ilha, então pelo menos metade dela fica à vista.
 */
const CAMERA: LimitesDaCamera = { cx: 500, cy: 290, w: 1450, wEstreito: 1050, hMinima: 1340, min: 350, max: 2400, x0: 200, x1: 800, y0: 150, y1: 650 };

const AVISO = 'absolute top-[150px] left-1/2 z-3 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-3xl bg-white/90 px-7 py-3 text-center font-black text-contorno';

/** A Ilha: a casa do sapo por partes, compradas com joias. */
export function IlhaScreen() {
  const { repo, clock, user, refresh, emitirEvento, mostrarAviso } = useApp();
  const navegar = useNavigate();
  const { estado, recarregar } = useCarregar(async () => {
    if (!user) throw new Error('sem usuário');
    return carregarIlha(repo, clock);
  });
  const { viewBox, arrastando, props: gestos } = useCamera(CAMERA);
  const [comprando, setComprando] = useState<ParteId | null>(null);
  const [nova, setNova] = useState<ParteId | null>(null);
  /** A parte aberta no painel; `null` com o painel fechado. */
  const [escolhida, setEscolhida] = useState<ParteId | null>(null);
  /** A trava vale na hora; o estado desliga o painel. */
  const trava = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const { confirmar, confirmacao } = useConfirmacao();
  const cena = useRef<HTMLDivElement>(null);
  const efeitos = useRef<SVGGElement>(null);
  const barraDeJoias = useRef<HTMLDivElement>(null);
  const chegada = useChegadaDaParte({ cena, efeitos, saldo: barraDeJoias });

  const dados = estado.tipo === 'ok' ? estado.dados : null;
  const ilha = dados ? ilhaNaTela(dados.casa, comprando) : null;
  const aberta = ilha?.partes.find((p) => p.id === escolhida);
  const irParaCasa = () => void navegar({ to: '/casa' });

  /** A parte construída deixa de ser botão: sem isto o foco cairia no corpo da página. */
  const fecharDepoisDaCompra = (parte: ParteId) => {
    // Síncrono: o painel precisa ter saído antes de o foco ir para a ilha.
    flushSync(() => setEscolhida(null));
    const foco = document.activeElement;
    if (foco && foco !== document.body && !cena.current?.contains(foco)) return;
    cena.current?.querySelector(`[data-parte="${parte}"]`)?.closest('svg')?.focus();
  };

  /**
   * Uma compra de cada vez. As joias voam até a parte, ela cai e volta a ficar apagada se o servidor recusar.
   * Com menos movimento, a parte aparece na hora.
   */
  const comprar = async (parte: ParteId, origem: PontoNaTela) => {
    if (trava.current || !dados || !ilha) return;
    const preco = ilha.partes.find((p) => p.id === parte)?.custo ?? 0;
    trava.current = true;
    setOcupado(true);
    setNova(parte);
    let recusada = false;
    let comprada = false;
    const animacao = chegada.animar({
      parte,
      origem,
      preco,
      saldo: ilha.saldo,
      // Síncrono: a animação precisa da parte já desenhada como pronta.
      mostrar: () => flushSync(() => setComprando(parte)),
      recusada: () => recusada,
    });
    const desfazer = () => {
      recusada = true;
      chegada.soltar();
      setComprando(null);
      setNova(null);
    };
    try {
      const compra = await comprarParte(repo, clock, parte);
      if (!compra.ok) {
        mostrarAviso({ mensagem: compra.error.message, variante: 'atencao' });
        desfazer();
        return;
      }
      comprada = true;
      emitirEvento('construindo');
      // A última parte fecha a casa: é festa, com ou sem conquista nova.
      if (dados.casa.construidas + 1 === dados.casa.total) emitirEvento('comemorando');
      const [conquista] = conquistasNovas(dados.conquistas, await verConquistas(repo, clock));
      if (conquista) {
        emitirEvento('comemorando');
        mostrarAviso({ mensagem: textoDaConquista(conquista), variante: 'sucesso' });
      }
    } catch (erro) {
      // Os outros erros o repositório já avisou (e a sessão vencida volta ao login).
      if (isRemoteError(erro) && erro.code === 'joias_insuficientes') mostrarAviso({ mensagem: mensagemDeErro(erro), variante: 'atencao' });
      desfazer();
    } finally {
      await animacao;
      chegada.soltar();
      trava.current = false;
      setOcupado(false);
      // Recusada, o painel continua aberto para tentar de novo.
      if (comprada) fecharDepoisDaCompra(parte);
      refresh();
    }
  };

  /** Gastar joias pede um sim antes. */
  const pedirCompra = (id: ParteId, botao: Element) => {
    const parte = ilha?.partes.find((p) => p.id === id);
    if (!parte) return;
    // Medido já, com o botão ainda no lugar.
    const origem = centroNaTela(botao);
    void confirmar({ titulo: `Construir ${parte.nome} por ${parte.custo} joias?`, acao: 'Construir' }).then((ok) => {
      if (ok) void comprar(id, origem);
    });
  };

  if (!user) return null;

  return (
    <main className="pt-[env(safe-area-inset-top)] md:px-10 md:pt-8 md:pb-12">
      <h1 className="sr-only">Ilha</h1>
      <div
        ref={cena}
        data-testid="cena-da-ilha"
        className="cena-ilha relative flex h-[calc(100dvh-var(--altura-do-menu)-env(safe-area-inset-top))] min-h-[480px] flex-col overflow-hidden bg-ceu md:h-[calc(100dvh-5rem-env(safe-area-inset-top))] md:min-h-[480px] md:flex-row md:rounded-lg"
      >
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <Nuvens />
          <CasaDaIlha
            {...gestos}
            tabIndex={-1}
            construidas={ilha?.construidas ?? []}
            nova={nova}
            efeitos={efeitos}
            escolhida={escolhida}
            onEscolher={(id) => {
              if (!trava.current) setEscolhida(id);
            }}
            onPortal={ilha ? () => mostrarAviso({ mensagem: textoDoPortal(ilha.construidas.length, ilha.total), variante: 'atencao' }) : undefined}
            viewBox={aberta ? ILHA_INTEIRA : viewBox}
            className={`relative z-1 block size-full touch-none select-none outline-none focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-contorno focus-visible:outline-solid ${arrastando ? 'cursor-grabbing' : 'cursor-grab'}`}
          />

          <div className="absolute inset-x-0 top-7 z-3 flex justify-center pl-5">
            <div ref={barraDeJoias}>
              <BarraValor icone={<Joia largura={46} altura={54} />} valor={chegada.saldoNaTela ?? ilha?.saldo ?? '…'} rotulo="joias" onMais={irParaCasa} />
            </div>
          </div>
          {ilha ? (
            <p className={`absolute top-24 left-1/2 z-3 -translate-x-1/2 rounded-3xl bg-white/75 px-[26px] py-2.5 text-base font-extrabold whitespace-nowrap text-contorno ${aberta ? 'hidden' : ''}`}>
              <b>
                {ilha.construidas.length} de {ilha.total}
              </b>{' '}
              partes da casa
            </p>
          ) : null}
          {estado.tipo === 'erro' ? (
            <div role="alert" className={`${AVISO} flex flex-col items-center gap-2`}>
              Não consegui abrir a ilha.
              <button type="button" onClick={() => void recarregar()} className="cursor-pointer underline">
                Tentar de novo
              </button>
            </div>
          ) : null}

          <div data-desviar-aviso className={`absolute right-3 bottom-4 z-3 md:right-6 md:bottom-6 ${aberta ? 'hidden' : ''}`}>
            <BotaoCanto icone="🏠" rotulo="Entrar em casa" onPress={irParaCasa} />
          </div>
        </div>
        {aberta && ilha ? (
          <PainelDaParte
            parte={aberta}
            construidas={ilha.construidas}
            ocupado={ocupado}
            onComprar={(botao) => pedirCompra(aberta.id, botao)}
            onFechar={() => setEscolhida(null)}
          />
        ) : null}
      </div>
      {confirmacao}
    </main>
  );
}
