import { useId, useLayoutEffect, useRef, useState, type TextareaHTMLAttributes } from 'react';

import { GOALS, NAME_MAX_CHARS } from '@pulo/core/config/decisions';
import type { GoalInput } from '@pulo/core/domain/goals';
import type { AccentColor, DateKey, EntityId, Goal } from '@pulo/core/domain/types';
import { Botao, CAMPO_DO_MODAL, Modal, SeletorDeCor, SeletorDeIcone } from '@/ui';

import { dataCompleta } from '../app/format';

export const TEXTO_SEM_NOME_DA_META = 'Dê um nome à meta.';

type FormularioDeMetaProps = {
  hoje: DateKey;
  /** Sem ela, é uma meta nova. */
  meta?: Goal;
  /** Devolve `false` quando não gravou; o formulário fica aberto. */
  onSalvar: (dados: GoalInput) => Promise<boolean>;
  onRemoverMarco: (id: EntityId) => void;
  onFechar: () => void;
};

/** Criar e editar: nome, porquê, data, ícone, cor e marcos. */
export function FormularioDeMeta({ hoje, meta, onSalvar, onRemoverMarco, onFechar }: FormularioDeMetaProps) {
  const [titulo, setTitulo] = useState(meta?.title ?? '');
  const [porque, setPorque] = useState(meta?.why ?? '');
  const [prazo, setPrazo] = useState(meta?.targetDate ?? '');
  const [icone, setIcone] = useState<string>(meta?.icon ?? GOALS.defaultIcon);
  const [cor, setCor] = useState<AccentColor>(meta?.color ?? GOALS.defaultColor);
  const [marcos, setMarcos] = useState<string[]>([]);
  const [novoMarco, setNovoMarco] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [semNome, setSemNome] = useState(false);
  const idDoErro = useId();
  const nome = meta ? 'Editar meta' : 'Nova meta';

  const salvar = async () => {
    if (!titulo.trim()) {
      setSemNome(true);
      return;
    }
    const primeiros = [...marcos, novoMarco].map((m) => m.trim()).filter(Boolean).slice(0, GOALS.maxMilestones);
    setSalvando(true);
    const gravou = await onSalvar({
      title: titulo,
      why: porque,
      // Data pela metade não é gravada: fica a que a meta já tinha.
      targetDate: !prazo ? undefined : dataCompleta(prazo) ? prazo : meta?.targetDate,
      icon: icone,
      color: cor,
      ...(meta ? {} : { milestones: primeiros }),
    });
    if (!gravou) setSalvando(false);
  };

  return (
    <Modal aberto onFechar={onFechar} rotulo={nome}>
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <h2 className="text-center text-2xl font-black">{nome}</h2>
        <div className="flex flex-col gap-1 font-extrabold">
          <label className="flex flex-col gap-1">
            Qual é a meta?
            <input
              value={titulo}
              onChange={(e) => {
                setTitulo(e.target.value);
                setSemNome(false);
              }}
              placeholder="Correr uma maratona"
              maxLength={NAME_MAX_CHARS}
              aria-required="true"
              aria-invalid={semNome}
              aria-describedby={semNome ? idDoErro : undefined}
              className={CAMPO_DO_MODAL}
            />
          </label>
          {semNome ? (
            <p id={idDoErro} role="alert" className="text-[var(--pulo-erro-no-modal)]">
              {TEXTO_SEM_NOME_DA_META}
            </p>
          ) : null}
        </div>
        <label className="flex flex-col gap-1 font-extrabold">
          Por que ela importa?
          <input value={porque} onChange={(e) => setPorque(e.target.value)} placeholder="Opcional, em uma frase" maxLength={200} className={CAMPO_DO_MODAL} />
        </label>
        <label className="flex flex-col gap-1 font-extrabold">
          Até quando?
          <input type="date" value={prazo} min={meta?.targetDate && meta.targetDate < hoje ? meta.targetDate : hoje} onChange={(e) => setPrazo(e.target.value)} className={CAMPO_DO_MODAL} />
        </label>
        <SeletorDeIcone icone={icone} onEscolher={setIcone} />
        <SeletorDeCor cor={cor} onEscolher={setCor} />
        {meta ? (
          meta.milestones.length > 0 ? (
            <ul aria-label="Marcos da meta" className="flex flex-col gap-1">
              {meta.milestones.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 break-words">{m.title}</span>
                  <button
                    type="button"
                    aria-label={`Remover o marco ${m.title}`}
                    onClick={() => onRemoverMarco(m.id)}
                    className="size-[44px] shrink-0 cursor-pointer rounded-full text-xl font-black"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null
        ) : (
          <PrimeirosMarcos marcos={marcos} novo={novoMarco} onMudar={setMarcos} onEscrever={setNovoMarco} />
        )}
        <Botao titulo={meta ? 'Salvar' : 'Criar meta'} tipo="submit" carregando={salvando} />
      </form>
    </Modal>
  );
}

const CIRCULO = 'size-5 shrink-0 rounded-full border-[2.5px] border-dashed border-muted';

/** Um marco é uma linha só: o que vier colado com quebras vira espaço. */
const emUmaLinha = (texto: string) => texto.replace(/[\r\n]+/g, ' ');

/** A caixa e a cópia invisível dividem a mesma célula: a cópia dá a altura, e o texto longo quebra à vista. */
const TEXTO_DO_MARCO = 'col-start-1 row-start-1 min-w-0 py-2.5 leading-6 font-bold break-words whitespace-pre-wrap';

type CampoDeMarcoProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'className'> & { value: string };

function CampoDeMarco({ value, placeholder, ...campo }: CampoDeMarcoProps) {
  return (
    <span className="grid min-h-11 min-w-0 flex-1 grid-cols-[minmax(0,1fr)]">
      <span aria-hidden="true" className={`invisible ${TEXTO_DO_MARCO}`}>
        {value || placeholder}{' '}
      </span>
      <textarea
        {...campo}
        value={value}
        placeholder={placeholder}
        rows={1}
        maxLength={NAME_MAX_CHARS}
        className={`resize-none overflow-hidden bg-transparent placeholder:text-muted ${TEXTO_DO_MARCO}`}
      />
    </span>
  );
}

type PrimeirosMarcosProps = {
  marcos: string[];
  /** A linha em branco do fim, que vira marco no Enter ou ao salvar. */
  novo: string;
  onMudar: (marcos: string[]) => void;
  onEscrever: (novo: string) => void;
};

/** Os marcos da meta nova como uma lista de caixinhas: Enter abre a próxima linha. */
function PrimeirosMarcos({ marcos, novo, onMudar, onEscrever }: PrimeirosMarcosProps) {
  const rotulo = useId();
  const lista = useRef<HTMLUListElement>(null);
  const cheio = marcos.length >= GOALS.maxMilestones;

  /** A linha que recebe o foco depois que a lista muda. */
  const pendente = useRef<number | null>(null);
  const focar = (indice: number) => {
    const campo = lista.current?.querySelectorAll('textarea')[indice];
    campo?.focus();
    // O cursor vai para o fim do texto, para continuar escrevendo ou apagando.
    campo?.setSelectionRange(campo.value.length, campo.value.length);
  };

  useLayoutEffect(() => {
    if (pendente.current === null) return;
    focar(pendente.current);
    pendente.current = null;
  }, [marcos]);

  const adicionar = () => {
    if (!novo.trim() || cheio) return;
    pendente.current = marcos.length + 1;
    onMudar([...marcos, novo.trim()]);
    onEscrever('');
  };

  const remover = (indice: number) => {
    pendente.current = Math.max(0, indice - 1);
    onMudar(marcos.filter((_, i) => i !== indice));
  };

  return (
    <div className="flex flex-col gap-1 font-extrabold">
      <span id={rotulo}>Primeiros marcos</span>
      <ul ref={lista} aria-labelledby={rotulo} className="flex flex-col rounded-sm border-2 border-contorno bg-white px-3 py-1 text-base text-contorno">
        {marcos.map((marco, indice) => (
          <li key={indice} className="flex items-center gap-3 border-b border-line">
            <span aria-hidden="true" className={CIRCULO} />
            <CampoDeMarco
              value={marco}
              aria-label={`Marco ${indice + 1}`}
              onChange={(e) => onMudar(marcos.map((m, i) => (i === indice ? emUmaLinha(e.target.value) : m)))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  focar(indice + 1);
                }
                if (e.key === 'Backspace' && !marco) {
                  e.preventDefault();
                  remover(indice);
                }
              }}
            />
            <button
              type="button"
              aria-label={`Remover o marco ${marco || indice + 1}`}
              onClick={() => remover(indice)}
              className="grid size-[44px] shrink-0 cursor-pointer place-items-center rounded-full text-xl font-black text-muted"
            >
              ×
            </button>
          </li>
        ))}
        {cheio ? null : (
          <li className="flex items-center gap-3">
            <span aria-hidden="true" className={CIRCULO} />
            <CampoDeMarco
              value={novo}
              aria-label="Novo marco"
              placeholder={marcos.length ? 'Próximo marco' : 'Correr 5 km'}
              onChange={(e) => onEscrever(emUmaLinha(e.target.value))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                adicionar();
              }}
            />
          </li>
        )}
      </ul>
    </div>
  );
}
