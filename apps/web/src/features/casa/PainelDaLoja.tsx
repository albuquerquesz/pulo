import { useEffect, useRef } from 'react';

import { artigoDaParte, COMODOS, type ComodoDaCasa, type ComodoId } from '@pulo/core/domain/casa';
import { textoDeFalta } from '@pulo/core/domain/joias';
import type { RoomDecor } from '@pulo/core/domain/types';
import { Joia } from '@/ui';
import { AvisoDoPainel, BOTAO_DE_COMPRA, BOTAO_NEUTRO, PainelLateral, RotuloComPreco } from '@/ui/compra';

import { CORES, precoDe, tintaDe, type Escolha } from './catalogo';
import { colocadosNoQuarto, ehMeu, emOutroComodo, estadoDaCompra, type EstadoDaCompra } from './decoracao';
import { Miniatura } from './Miniatura';
import { MOVEIS, type Movel } from './mobilia';

const TITULO = 'text-xs font-black tracking-wider text-contorno/70 uppercase';
const OPCAO =
  'flex cursor-pointer flex-col items-center gap-1 rounded-[14px] border-4 border-contorno bg-creme px-1 py-1.5 font-black text-contorno aria-pressed:bg-lima-forte disabled:cursor-default';

const nomeDoComodo = (id: ComodoId) => (COMODOS.find((c) => c.id === id)?.nome ?? id).toLowerCase();

const TEXTO_DA_ACAO = { colocar: 'Colocar', no_lugar: 'No lugar ✓' } as const;

function RotuloDaCompra({ compra }: { compra: EstadoDaCompra }) {
  if (compra.acao !== 'comprar') return TEXTO_DA_ACAO[compra.acao];
  return <RotuloComPreco acao="Comprar" preco={compra.preco} />;
}

type PrecoProps = { meu: boolean; preco: number; /** "está na cozinha", quando o item está em outro cômodo. */ onde: string | null };

function Preco({ meu, preco, onde }: PrecoProps) {
  if (meu) return <span className="text-center text-xs normal-case">{onde ?? '✓ seu'}</span>;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <Joia largura={10} altura={12} />
      {preco}
    </span>
  );
}

const rotuloDa = (nome: string, meu: boolean, preco: number, onde: string | null) =>
  `${nome}, ${meu ? (onde ?? 'já é seu') : `${preco} joias`}`;

export type PainelDaLojaProps = {
  /** O que a pessoa está olhando: o lugar, o modelo e a cor. */
  escolha: Escolha;
  quarto: readonly RoomDecor[];
  saldo: number;
  /** O cômodo que está sendo decorado. */
  comodo: ComodoDaCasa;
  /** Uma compra a caminho: nada responde. */
  ocupado: boolean;
  onLugar: (lugar: Movel) => void;
  onEscolher: (escolha: Escolha) => void;
  /** `botao` é de onde as joias saem. */
  onComprar: (botao: Element) => void;
  onTirar: () => void;
  onFechar: () => void;
};

/** A loja do quarto: um painel que não cobre o cômodo, para a prévia ficar à vista. */
export function PainelDaLoja({ escolha, quarto, saldo, comodo, ocupado, onLugar, onEscolher, onComprar, onTirar, onFechar }: PainelDaLojaProps) {
  const { lugar } = escolha;
  /** "está no quarto" para um item colocado em outro cômodo. */
  const ondeEsta = (opcao: Escolha) => {
    const outro = emOutroComodo(quarto, opcao, comodo.id);
    return outro ? `está n${artigoDaParte(outro)} ${nomeDoComodo(outro)}` : null;
  };
  const colocados = colocadosNoQuarto(quarto, comodo.id);
  const compra = estadoDaCompra({ quarto, saldo, escolha, comodo: comodo.id });
  const falta = compra.acao === 'comprar' && compra.bloqueado ? textoDeFalta(compra.preco - saldo) : null;
  const aqui = ondeEsta(escolha);
  const faixa = useRef<HTMLDivElement>(null);
  const marcado = useRef<HTMLButtonElement>(null);
  // No celular os lugares são uma faixa que rola: o escolhido fica no meio dela. Só a faixa anda, não a tela.
  useEffect(() => {
    const caixa = faixa.current;
    const chip = marcado.current;
    if (caixa && chip) caixa.scrollLeft = chip.offsetLeft - caixa.offsetLeft - (caixa.clientWidth - chip.offsetWidth) / 2;
  }, [lugar.id]);
  return (
    <PainelLateral
      rotulo={`Loja: ${comodo.nome}`}
      titulo={lugar.nome}
      subtitulo={lugar.onde}
      ocupado={ocupado}
      onFechar={onFechar}
      topo={
        <div ref={faixa} role="group" aria-label={`Lugares d${artigoDaParte(comodo.id)} ${comodo.nome.toLowerCase()}`} className="-m-1.5 flex shrink-0 gap-2 p-1.5 max-md:faixa-lateral md:flex-wrap">
          {MOVEIS.map((m) => (
            <button
              key={m.id}
              ref={m.id === lugar.id ? marcado : undefined}
              type="button"
              disabled={ocupado}
              aria-pressed={m.id === lugar.id}
              onClick={() => onLugar(m)}
              className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] border-[3px] border-contorno bg-creme px-2.5 text-[13px] font-black aria-pressed:bg-lima-forte"
            >
              <i aria-hidden="true" className={`size-2 rounded-full border-2 border-contorno ${colocados.has(m.id) ? 'bg-lima' : 'border-dashed'}`} />
              {m.nome}
            </button>
          ))}
        </div>
      }
      avisos={
        <>
          {falta ? <AvisoDoPainel>{falta}</AvisoDoPainel> : null}
          {aqui ? <AvisoDoPainel>Este item {aqui}. Colocar traz ele para cá.</AvisoDoPainel> : null}
        </>
      }
      rodape={
        <>
          <button type="button" disabled={ocupado || !colocados.has(lugar.id)} onClick={onTirar} className={`${BOTAO_NEUTRO} flex-1`}>
            Tirar
          </button>
          <button type="button" disabled={ocupado || compra.bloqueado} onClick={(e) => onComprar(e.currentTarget)} aria-label={falta ? `Comprar por ${compra.preco} joias. ${falta}` : undefined} className={`${BOTAO_DE_COMPRA} flex-1`}>
            <RotuloDaCompra compra={compra} />
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <h2 className={TITULO}>Cor</h2>
        <div role="group" aria-label="Cor" className="grid grid-cols-4 gap-2">
          {CORES.map((cor) => {
            const opcao = { ...escolha, cor };
            const meu = ehMeu(quarto, opcao);
            const preco = precoDe(opcao);
            return (
              <button
                key={cor.id}
                type="button"
                disabled={ocupado}
                aria-label={rotuloDa(cor.nome, meu, preco, ondeEsta(opcao))}
                aria-pressed={cor.id === escolha.cor.id}
                onClick={() => onEscolher(opcao)}
                className={`${OPCAO} text-[11px]`}
              >
                <i aria-hidden="true" className="size-6 rounded-full border-[3px] border-contorno" style={{ background: tintaDe(opcao) }} />
                {cor.nome}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <h2 className={TITULO}>Modelo</h2>
        <div role="group" aria-label="Modelo" className="grid grid-cols-3 gap-2">
          {lugar.modelos.map((modelo) => {
            const opcao = { lugar, modelo, cor: escolha.cor };
            const meu = ehMeu(quarto, opcao);
            const preco = precoDe(opcao);
            return (
              <button
                key={modelo.id}
                type="button"
                disabled={ocupado}
                aria-label={rotuloDa(modelo.nome, meu, preco, ondeEsta(opcao))}
                aria-pressed={modelo.id === escolha.modelo.id}
                onClick={() => onEscolher(opcao)}
                className={`${OPCAO} text-[11px] uppercase`}
              >
                <Miniatura escolha={opcao} />
                {modelo.nome}
                <Preco meu={meu} preco={preco} onde={ondeEsta(opcao)} />
              </button>
            );
          })}
        </div>
      </div>
    </PainelLateral>
  );
}
