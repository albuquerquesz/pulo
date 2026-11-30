import { useEffect, useState, type ReactNode } from 'react';

import { MINUTE_MS } from '@pulo/core/domain/clock';
import { SapoRosto } from '@/mascot';
import { useConsultaDeMidia } from '@/theme';
import { Botao, Modal } from '@/ui';

import { useApp, useCarregar } from '../app';
import { useFocoVencido } from '../foco/useFocoVencido';
import { PrimeirosPulos } from '../pulos/PrimeirosPulos';
import { AvisoDoGelo } from './AvisoDoGelo';
import { ReacaoDoSapo } from './ReacaoDoSapo';
import { CartaoDoGelo } from './CartaoDoGelo';
import { Conta } from './Conta';
import { abaAtiva, carregarTrilho, contaNaTela, telaDeImersao } from './logic';
import { Navegacao } from './Navegacao';
import { CartaoDaCasa, CartaoDasMetas, NumerosDoDia } from './Trilho';

/** A partir daqui cabem as três colunas do rascunho (barra 312, conteúdo e trilho 460). */
export const CONSULTA_DO_TRILHO = '(min-width: 80rem)';
/** A altura do menu de baixo no celular: a cena da Casa e da Ilha termina exatamente nele. */
const ALTURA_DO_MENU = '[--altura-do-menu:calc(3.375rem+1px+max(0.5rem,env(safe-area-inset-bottom)))]';
/** Com o cartão dos primeiros pulos na tela, a coluna rola junto com a página: a folga não cria uma segunda rolagem. */
const SEM_ROLAGEM_PROPRIA = '[:root:has([data-pulos])_&]:static [:root:has([data-pulos])_&]:h-auto [:root:has([data-pulos])_&]:overflow-visible';
const TELAS_DE_CENA: readonly string[] = ['/casa', '/ilha'];

function Marca() {
  return (
    <div className="flex items-center gap-2.5 px-2 text-[22px] font-extrabold">
      <span aria-hidden="true" className="contents">
        <SapoRosto className="w-10" />
      </span>
      Pulo
    </div>
  );
}

type CascaProps = { caminho: string; children: ReactNode };

/**
 * A moldura das telas, como no rascunho: barra lateral, conteúdo e trilho.
 * No celular é uma coluna com o menu embaixo, e o que é do trilho entra no Hoje (acima e abaixo do conteúdo).
 */
export function Casca({ caminho, children }: CascaProps) {
  const { repo, clock, user, pessoa } = useApp();
  const largo = useConsultaDeMidia(CONSULTA_DO_TRILHO);
  const { estado, recarregar } = useCarregar(async () => {
    if (!user) throw new Error('sem usuário');
    return carregarTrilho(repo, clock, user);
  });

  // Como o Hoje: os números andam com o relógio, e a virada do dia aparece sem recarregar a página.
  useEffect(() => {
    const id = setInterval(() => void recarregar(), MINUTE_MS);
    return () => clearInterval(id);
  }, [recarregar]);
  // Na Casa quem encerra o foco é a própria tela, com a comemoração.
  useFocoVencido(caminho !== '/casa', caminho);

  const [lojaDoGelo, setLojaDoGelo] = useState(false);
  const abrirLojaDoGelo = () => setLojaDoGelo(true);

  const imersao = telaDeImersao(caminho);
  const cena = TELAS_DE_CENA.includes(caminho);
  const noHoje = caminho === '/';
  const comTrilho = largo && !imersao;
  const noConteudo = !largo && noHoje;
  const dados = estado.tipo === 'ok' ? estado.dados : null;
  const conta = contaNaTela(pessoa);
  const noPerfil = caminho === '/perfil';
  const falha =
    estado.tipo === 'erro' ? (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm text-muted">
        Não consegui carregar os números de hoje.
        <Botao titulo="Tentar de novo" variante="fantasma" largura="auto" onPress={() => void recarregar()} />
      </div>
    ) : null;

  const trilho = comTrilho ? (
    <aside aria-label="Seu dia" className={`sticky top-0 flex h-dvh flex-col gap-5 overflow-auto px-6 pt-8 pb-[calc(2rem+var(--folga-dos-pulos,0px))] ${SEM_ROLAGEM_PROPRIA}`}>
      {dados ? (
        <>
          <NumerosDoDia dados={dados} onGelo={abrirLojaDoGelo} />
          <CartaoDaCasa dados={dados} />
          {caminho === '/metas' ? null : <CartaoDasMetas metas={dados.metas} />}
        </>
      ) : (
        falha
      )}
    </aside>
  ) : null;

  return (
    <div className={`${ALTURA_DO_MENU} md:grid md:min-h-dvh ${comTrilho ? 'md:grid-cols-[312px_minmax(0,1fr)_460px]' : 'md:grid-cols-[312px_minmax(0,1fr)]'}`}>
      <div data-barra-lateral className="md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:gap-6 md:overflow-y-auto md:border-r md:border-line md:bg-[color-mix(in_srgb,var(--pulo-bg)_55%,var(--pulo-surface))] md:px-4 md:py-6">
        <div className="hidden md:block">
          <Marca />
        </div>
        <Navegacao ativa={abaAtiva(caminho)} />
        <Conta conta={conta} noPerfil={noPerfil} className="hidden px-2 pt-4 md:mt-auto md:flex" />
      </div>

      {/* No Hoje o topo seguro é do bloco dos números: a Tela de baixo não repete o recorte. */}
      <div className={`min-w-0 ${cena ? 'pb-[var(--altura-do-menu)]' : 'pb-[calc(5rem+env(safe-area-inset-bottom)+var(--folga-dos-pulos,0px))]'} md:pb-[var(--folga-dos-pulos,0px)] ${noConteudo ? 'max-md:[&>main]:pt-4' : ''}`}>
        {noConteudo ? (
          <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] md:max-w-none md:px-10 md:pt-8">
            <Conta conta={conta} noPerfil={noPerfil} className="md:hidden" />
            {dados ? <NumerosDoDia dados={dados} onGelo={abrirLojaDoGelo} /> : falha}
          </div>
        ) : null}
        {children}
        {noConteudo && dados ? (
          <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 pb-6 md:max-w-none md:px-10 md:pb-12">
            <CartaoDaCasa dados={dados} />
            <CartaoDasMetas metas={dados.metas} />
          </div>
        ) : null}
      </div>

      {trilho}
      <ReacaoDoSapo />
      <PrimeirosPulos caminho={caminho} />
      {dados ? <AvisoDoGelo dias={dados.gelo?.recentes ?? []} hoje={dados.hoje} /> : null}
      <Modal
        aberto={lojaDoGelo}
        onFechar={() => setLojaDoGelo(false)}
        rotulo="Loja de gelo"
      >
        <CartaoDoGelo />
      </Modal>
    </div>
  );
}
