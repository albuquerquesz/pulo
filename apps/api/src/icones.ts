import { iconeNovoInvalido, TEXTO_DO_ICONE } from '@pulo/core/domain/emoji';
import { ApiError } from './http';

export interface IconeEnviado {
  /** Onde o ícone está no corpo do pedido. */
  path: string;
  enviado: string | null | undefined;
  gravado: string | undefined;
}

/** Recusa (400) um ícone novo ou trocado que não é um emoji só. O que já está gravado continua valendo. */
export function conferirIcones(icones: readonly IconeEnviado[]): void {
  const invalidos = icones.filter(({ enviado, gravado }) => iconeNovoInvalido(enviado, gravado));
  if (invalidos.length === 0) return;
  throw new ApiError(400, 'corpo_invalido', TEXTO_DO_ICONE, invalidos.map(({ path }) => ({ path, message: TEXTO_DO_ICONE })));
}
