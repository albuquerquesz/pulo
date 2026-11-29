import { useState } from 'react';

import { DEFAULT_TIMEZONE } from '@pulo/core/config/decisions';
import { dateKeyOf } from '@pulo/core/domain/day';
import { alterarNota, criarNota, gravarDiario, type Note, providesNotes, searchNotes, sortNotes } from '@pulo/core/domain/notes';
import type { Result } from '@pulo/core/domain/result';
import type { EntityId } from '@pulo/core/domain/types';
import { EstadoVazio } from '@/ui';

import { comEscritaOtimista, ErroDeCarga, Tela, useApp, useCarregar, useConfirmacao } from '../app';
import { Diario } from './Diario';
import { EditorDaNota } from './EditorDaNota';
import { BOTAO_NOVA, CAMPO_DE_BUSCA } from './estilos';
import { ListaDeNotas } from './ListaDeNotas';
import { type Segmento, SEGMENTOS } from './logic';
import { IconeDeTraco } from './Pecas';

/** Notas: o diário (uma página por dia) e as notas livres. */
export function NotasScreen() {
  const { repo, clock, user, mostrarAviso } = useApp();
  const guarda = providesNotes(repo) ? repo : null;
  const { estado, recarregar } = useCarregar(async () => {
    if (!guarda) throw new Error('repositório sem notas');
    return guarda.listNotes();
  });
  const [segmento, setSegmento] = useState<Segmento>('diario');
  const [aberta, setAberta] = useState<EntityId | null>(null);
  const [busca, setBusca] = useState('');
  const { confirmar, confirmacao } = useConfirmacao();

  const fuso = user?.timezone || DEFAULT_TIMEZONE;
  const hoje = dateKeyOf(clock.now(), fuso);
  const todas = estado.tipo === 'ok' ? estado.dados : [];
  const livres = sortNotes(todas.filter((n) => n.kind === 'nota'));
  const nota = livres.find((n) => n.id === aberta);

  /** Mostra a escrita otimista na hora e relê quando ela termina. `false` se não gravou. */
  const gravar = async <T, E extends string>(escrita: () => Promise<Result<T, E>>): Promise<boolean> => {
    try {
      const r = await comEscritaOtimista(escrita, recarregar);
      if (!r.ok) mostrarAviso({ mensagem: r.error.message, variante: 'atencao' });
      return r.ok;
    } catch {
      // O repositório remoto já avisou o que houve e voltou ao que era.
      return false;
    }
  };

  const nova = async () => {
    if (!guarda) return;
    setBusca('');
    try {
      const criada = await comEscritaOtimista(() => criarNota(guarda, clock.now()), recarregar);
      setAberta(criada.id);
    } catch {
      // O repositório já avisou.
    }
  };

  const excluir = (alvo: Note, descartar: () => void) => {
    void confirmar({
      titulo: 'Excluir esta nota?',
      detalhe: `"${alvo.title.trim() || 'Sem título'}" some. Não dá para desfazer.`,
      acao: 'Excluir',
      perigo: true,
    }).then(async (ok) => {
      if (!ok || !guarda) return;
      descartar();
      setAberta(null);
      try {
        await comEscritaOtimista(() => guarda.deleteNote(alvo.id), recarregar);
      } catch {
        // O repositório já avisou.
      }
    });
  };

  return (
    <Tela>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl leading-[1.1] font-extrabold md:text-[32px]">Notas</h1>
        <div role="group" aria-label="Tipo de nota" className="inline-flex rounded-[12px] bg-line/55 p-[3px]">
          {SEGMENTOS.map((s) => (
            <button
              key={s.chave}
              type="button"
              aria-pressed={segmento === s.chave}
              onClick={() => {
                setSegmento(s.chave);
                setAberta(null);
              }}
              className={`min-h-11 min-w-20 cursor-pointer rounded-[9px] px-4 py-[5px] text-[13px] ${segmento === s.chave ? 'bg-surface font-extrabold shadow-[0_1px_3px_rgba(0,0,0,0.15)]' : ''}`}
            >
              {s.rotulo}
            </button>
          ))}
        </div>
      </div>

      {estado.tipo === 'erro' ? <ErroDeCarga falha={estado.falha} guardado="Suas notas estão salvas." onTentar={() => void recarregar()} /> : null}

      {estado.tipo === 'carregando' ? (
        <div aria-label="Carregando as notas" role="progressbar" className="flex flex-col gap-3">
          <div className="h-28 rounded-md bg-line opacity-60" />
          <div className="h-28 rounded-md bg-line opacity-60" />
        </div>
      ) : null}

      {estado.tipo === 'ok' && guarda && segmento === 'diario' ? (
        <Diario
          paginas={todas.filter((n) => n.kind === 'diario')}
          hoje={hoje}
          onGravar={(dia, texto) => gravar(() => gravarDiario(guarda, dia, texto, clock.now()))}
        />
      ) : null}

      {estado.tipo === 'ok' && guarda && segmento === 'notas' ? (
        livres.length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma nota ainda"
            texto="Guarde ideias, listas e o que não quer esquecer."
            acao="Criar minha primeira nota"
            onAcao={() => void nova()}
            momento="lista-vazia"
            testID="notas-vazio"
          />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
            {/* Com a nota aberta por cima (celular), a lista fica fora do foco e mantém a rolagem. */}
            <div className={`flex min-w-0 flex-col gap-3 ${nota ? 'max-lg:invisible' : ''}`}>
              <button type="button" onClick={() => void nova()} className={BOTAO_NOVA}>
                <IconeDeTraco d="M12 5v14M5 12h14" />
                Nova nota
              </button>
              <input
                type="search"
                aria-label="Buscar nas notas"
                placeholder="Buscar nas notas"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className={CAMPO_DE_BUSCA}
              />
              <ListaDeNotas notas={searchNotes(livres, busca)} aberta={aberta} hoje={hoje} fuso={fuso} onAbrir={setAberta} />
            </div>
            {nota ? (
              <EditorDaNota
                key={nota.id}
                nota={nota}
                onVoltar={() => setAberta(null)}
                onGravar={(mudancas) => gravar(() => alterarNota(guarda, nota.id, mudancas, clock.now()))}
                onExcluir={(descartar) => excluir(nota, descartar)}
              />
            ) : (
              <p className="hidden pt-3 text-center text-muted lg:block">Escolha uma nota para abrir.</p>
            )}
          </div>
        )
      ) : null}
      {confirmacao}
    </Tela>
  );
}
