import { addDays, dateKeyOf, diffDays, weekdayOf } from '@pulo/core/domain/day';
import { NOTES } from '@pulo/core/domain/notes';
import type { DateKey } from '@pulo/core/domain/types';

export type Segmento = 'diario' | 'notas';

export const SEGMENTOS = [
  { chave: 'diario', rotulo: 'Diário' },
  { chave: 'notas', rotulo: 'Notas' },
] as const satisfies readonly { chave: Segmento; rotulo: string }[];

// Sem "feira": os textos do app não usam hífen.
const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'] as const;
const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const DIA_E_MES_CURTO = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const comoData = (key: DateKey) => new Date(`${key}T00:00:00Z`);

/** "Domingo, 29 de novembro". O ano só entra quando não é o de hoje. */
export function tituloDoDia(dia: DateKey, hoje: DateKey): string {
  const ano = dia.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${dia.slice(0, 4)}`;
  return `${DIAS[weekdayOf(dia)]}, ${DIA_E_MES.format(comoData(dia))}${ano}`;
}

/** O dia na faixa: "Dom" e "29". */
export function diaNaFaixa(dia: DateKey): { semana: string; numero: number } {
  return { semana: DIAS[weekdayOf(dia)].slice(0, 3), numero: comoData(dia).getUTCDate() };
}

/** "hoje", "ontem", "há 3 dias" ou "12 set" (com o ano, se não for o de hoje). */
export function dataRelativa(instante: number, hoje: DateKey, fuso: string): string {
  const dia = dateKeyOf(instante, fuso);
  const dias = diffDays(hoje, dia);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  if (dias < 7) return `há ${dias} dias`;
  const curta = DIA_E_MES_CURTO.format(comoData(dia)).replace(' de ', ' ').replace('.', '');
  return dia.slice(0, 4) === hoje.slice(0, 4) ? curta : `${curta} ${dia.slice(0, 4)}`;
}

/** Os dias da faixa do diário, do mais antigo ao mais novo, com `selected` dentro e sem passar de `today`. */
export function diaryStrip(selected: DateKey, today: DateKey): DateKey[] {
  const centered = addDays(selected, Math.floor(NOTES.stripDays / 2));
  const end = selected > addDays(today, -NOTES.stripDays) ? today : centered;
  return Array.from({ length: NOTES.stripDays }, (_, i) => addDays(end, i - NOTES.stripDays + 1));
}
