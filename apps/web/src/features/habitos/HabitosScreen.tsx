import { useEffect, useRef, useState } from 'react';

import { atrelarHabito, criarHabito, editarHabito, restaurarHabito, type HabitErrorCode, type HabitInput } from '@pulo/core/domain/habits';
import type { Result } from '@pulo/core/domain/result';
import type { EntityId, Habit } from '@pulo/core/domain/types';
import { Botao, EstadoVazio, IconeMais } from '@/ui';
import { voarAteOSaldo } from '@/ui/comemoracao';
import { centroNaTela } from '@/ui/compra';
import { alvoDepoisDeSair } from '@/ui/focoNaLista';
import { useFocoAdiado } from '@/ui/useFocoAdiado';

import { comEscritaOtimista, ErroDeCarga, Tela, useApp, useCarregar, useConfirmacao } from '../app';
import { ganhoDaEscrita } from '../comemoracao/ganho';
import { Arquivados } from './Arquivados';
import { DetalheDoHabito, type AcoesDoHabito } from './DetalheDoHabito';
import { FormularioDeHabito } from './FormularioDeHabito';
import { ListaDeHabitos } from './ListaDeHabitos';
import { alternarHabito } from '../hoje/logic';
import { agruparPorPeriodo, carregarEstatisticas, carregarHabitos } from './logic';


type Formulario = { habito?: Habit } | null;

type HabitosScreenProps = {
  /** O hábito aberto pela pessoa. Sem ele, o celular mostra só a lista e o desktop abre o primeiro. */
  aberto?: EntityId;
  /** Já abre o formulário de hábito novo. */
  abrirNovo?: boolean;
  onAbrir: (id: EntityId | null) => void;
  onVerMeta: (goalId: EntityId) => void;
};

/** Hábitos: a lista por período à esquerda e o detalhe à direita. No celular, o detalhe ocupa a tela. */
export function HabitosScreen({ aberto, abrirNovo, onAbrir, onVerMeta }: HabitosScreenProps) {
  const { repo, clock, user, mostrarAviso, refresh } = useApp();
  const [formulario, setFormulario] = useState<Formulario>(abrirNovo ? {} : null);
  /** A marca de hoje aparece na hora; some quando a releitura confirma. */
  const [marcas, setMarcas] = useState<ReadonlyMap<EntityId, boolean>>(new Map());
  const { estado, recarregar } = useCarregar(async () => {
    if (!user) throw new Error('sem usuário');
    return carregarHabitos(repo, clock, user);
  });
  // À parte: no remoto as estatísticas vêm do servidor, e a lista não pode esperar por elas.
  const contas = useCarregar(() => carregarEstatisticas(repo, clock));

  const { confirmar, confirmacao } = useConfirmacao();
  const lista = useRef<HTMLDivElement>(null);
  const focarDepois = useFocoAdiado();
  /** O hábito que a pessoa acabou de deixar: o foco volta para ele na lista. */
  const voltarPara = useRef<EntityId | null>(null);

  useEffect(() => {
    const id = voltarPara.current;
    if (aberto || !id) return;
    voltarPara.current = null;
    const botoes = [...(lista.current?.querySelectorAll<HTMLButtonElement>('[data-habito]') ?? [])];
    botoes.find((botao) => botao.dataset.habito === id)?.focus();
  }, [aberto]);

  const botaoDeVoltar = useRef<HTMLButtonElement>(null);
  /** O hábito recém aberto ou restaurado: o foco vai para ele na lista (no celular, para o topo do detalhe). */
  const chegando = useRef<EntityId | null>(null);

  useEffect(() => {
    const id = chegando.current;
    if (!id || aberto !== id) return;
    chegando.current = null;
    const botoes = [...(lista.current?.querySelectorAll<HTMLButtonElement>('[data-habito]') ?? [])];
    const linha = botoes.find((botao) => botao.dataset.habito === id);
    // Solta antes: a linha que acabou de se esconder ainda pode constar como focada.
    linha?.blur();
    linha?.focus();
    // Com a lista escondida a linha não aceita o foco.
    if (!linha || document.activeElement !== linha) botaoDeVoltar.current?.focus();
  }, [aberto]);

  if (!user) return null;

  if (estado.tipo === 'carregando') {
    return (
      <Tela titulo="Hábitos">
        <div aria-label="Carregando os hábitos" role="progressbar" className="flex flex-col gap-3">
          <div className="h-20 rounded-md bg-line opacity-60" />
          <div className="h-20 rounded-md bg-line opacity-60" />
        </div>
      </Tela>
    );
  }

  if (estado.tipo === 'erro') {
    return (
      <Tela>
        <ErroDeCarga falha={estado.falha} guardado="Seus hábitos estão salvos." onTentar={() => void recarregar()} />
      </Tela>
    );
  }

  const carregados = estado.dados;
  const feitosHoje = new Set([...carregados.feitosHoje].filter((id) => marcas.get(id) !== false));
  for (const [id, feito] of marcas) if (feito) feitosHoje.add(id);
  const dados = { ...carregados, feitosHoje };
  const visiveis = agruparPorPeriodo(dados.habitos).flatMap((g) => g.habitos);
  const escolhido = visiveis.find((h) => h.id === aberto);
  const habito = escolhido ?? visiveis[0];
  const arquivados = dados.habitos.filter((h) => h.state === 'arquivado');
  const estatisticas = contas.estado.tipo === 'ok' ? contas.estado.dados : null;

  /** Marca ou desmarca hoje direto da lista, como no Hoje. */
  const marcar = async (id: EntityId, feito: boolean, marca: Element) => {
    const origem = centroNaTela(marca);
    setMarcas((atual) => new Map(atual).set(id, !feito));
    const escrever = () => alternarHabito(repo, clock, user, id, feito);
    try {
      const ganho = feito ? await escrever().then(() => 0) : await ganhoDaEscrita(repo, escrever);
      void voarAteOSaldo(origem, ganho);
    } catch {
      // O repositório da conta já avisou o que houve e voltou ao que era.
    } finally {
      refresh();
      await recarregar();
      void contas.recarregar();
      setMarcas((atual) => {
        const resto = new Map(atual);
        resto.delete(id);
        return resto;
      });
    }
  };

  /** Roda um caso de uso: erro esperado vira aviso; erro de rede já é avisado pelo repositório. */
  const tentar = async (acao: () => Promise<Result<Habit, HabitErrorCode>>): Promise<Habit | null> => {
    try {
      const r = await comEscritaOtimista(acao, recarregar);
      if (!r.ok) {
        mostrarAviso({ mensagem: r.error.message, variante: 'atencao' });
        return null;
      }
      return r.value;
    } catch {
      return null;
    } finally {
      refresh();
    }
  };

  const acoesDe = (h: Habit): AcoesDoHabito => ({
    mudar: (mudanca) => tentar(() => editarHabito(repo, h.id, mudanca)),
    mudarEstado: (state) =>
      void tentar(() => editarHabito(repo, h.id, { state })).then((salvo) => {
        if (salvo) mostrarAviso({ mensagem: state === 'pausado' ? 'Hábito pausado' : 'Hábito retomado', variante: 'sucesso' });
      }),
    arquivar: () =>
      void confirmar({
        titulo: 'Arquivar este hábito?',
        detalhe: `"${h.title}" sai das listas. O histórico continua.`,
        acao: 'Arquivar',
      }).then(async (ok) => {
        if (!ok) return;
        focarDepois(alvoDepoisDeSair('data-habito', h.id, 'Novo hábito'));
        if (await tentar(() => editarHabito(repo, h.id, { state: 'arquivado' }))) onAbrir(null);
        else focarDepois(null);
      }),
    trocarMeta: (goalId) => void tentar(() => atrelarHabito(repo, h.id, goalId)),
    verMeta: onVerMeta,
    editar: () => setFormulario({ habito: h }),
  });

  const salvar = async (entrada: HabitInput) => {
    const editado = formulario?.habito;
    const salvo = await tentar(() => (editado ? editarHabito(repo, editado.id, entrada) : criarHabito(repo, entrada, clock.now())));
    if (!salvo) return false;
    setFormulario(null);
    onAbrir(salvo.id);
    return true;
  };

  return (
    <Tela>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl leading-[1.1] font-extrabold md:text-[32px]">Hábitos</h1>
        <Botao titulo="Novo hábito" iconeAntes={<IconeMais />} largura="auto" onPress={() => setFormulario({})} />
      </div>
      {!habito ? (
        <EstadoVazio
          momento="lista-vazia"
          titulo={arquivados.length ? 'Nenhum hábito ativo' : 'Nenhum hábito ainda'}
          texto={arquivados.length ? 'Os arquivados continuam guardados. Restaure um deles ou crie outro.' : 'Comece por um pequeno, que caiba em qualquer dia.'}
          acao={arquivados.length ? 'Criar hábito' : 'Criar meu primeiro hábito'}
          onAcao={() => setFormulario({})}
        />
      ) : (
        <div className="@container/pagina">
          <div className="grid grid-cols-1 items-start gap-6 @min-[36rem]/pagina:grid-cols-[minmax(240px,380px)_minmax(300px,1fr)]">
            <div ref={lista} className={escolhido ? 'hidden @min-[36rem]/pagina:block' : ''}>
              <ListaDeHabitos dados={dados} estatisticas={estatisticas} selecionado={habito.id} onSelecionar={(id) => {
                chegando.current = id;
                onAbrir(id);
              }} onAlternar={(id, feito, marca) => void marcar(id, feito, marca)} />
            </div>
            <section
              aria-label="Detalhe do hábito"
              className={`@container min-w-0 flex-col gap-3 ${escolhido ? 'flex' : 'hidden @min-[36rem]/pagina:flex'}`}
            >
              <button
                ref={botaoDeVoltar}
                type="button"
                onClick={() => {
                  voltarPara.current = habito.id;
                  onAbrir(null);
                }}
                className="min-h-11 cursor-pointer self-start font-extrabold text-sapo-texto @min-[36rem]/pagina:hidden"
              >
                ‹ Todos os hábitos
              </button>
              {contas.estado.tipo === 'erro' ? (
                <div role="alert" className="flex flex-wrap items-center gap-3 text-muted">
                  Não consegui carregar os números dos hábitos.
                  <Botao titulo="Tentar de novo" variante="fantasma" largura="auto" onPress={() => void contas.recarregar()} />
                </div>
              ) : null}
              <DetalheDoHabito
                // Trocar de hábito fecha a lista de metas e o campo de hora.
                key={habito.id}
                habito={habito}
                stats={estatisticas?.get(habito.id) ?? null}
                metas={dados.metas}
                baus={dados.baus}
                acoes={acoesDe(habito)}
              />
            </section>
          </div>
        </div>
      )}
      <Arquivados
        habitos={arquivados}
        onRestaurar={(id) =>
          void tentar(() => restaurarHabito(repo, id)).then((salvo) => {
            if (!salvo) return;
            chegando.current = salvo.id;
            onAbrir(salvo.id);
          })
        }
      />
      {confirmacao}
      {formulario ? <FormularioDeHabito habito={formulario.habito} onSalvar={salvar} onFechar={() => setFormulario(null)} /> : null}
    </Tela>
  );
}
