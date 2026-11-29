import type { Momento } from '@/mascot/momentos';
import { SapoRosto } from '@/mascot/sapo/SapoRosto';

import { Botao } from './Botao';
import { Texto } from './Texto';

export type EstadoVazioProps = {
  titulo: string;
  texto?: string;
  /** Texto do botão; sem ele não há botão. */
  acao?: string;
  onAcao?: () => void;
  momento?: Momento;
  className?: string;
  testID?: string;
};

/** Vazio de dentro de uma tela, com o sapo, uma frase e um botão, no mesmo cartão dos blocos do Hoje. */
export function EstadoVazio({ titulo, texto, acao, onAcao, momento = 'lista-vazia', className = '', testID }: EstadoVazioProps) {
  return (
    <div className={`flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-md border border-b-4 border-line bg-surface px-6 py-12 text-center md:min-h-[calc(100dvh-10rem)] md:px-8 md:py-16 ${className}`} data-testid={testID}>
      <SapoRosto momento={momento} className="w-[160px]" />
      <Texto como="h2" variante="titulo">
        {titulo}
      </Texto>
      {texto ? <Texto cor="muted">{texto}</Texto> : null}
      {acao ? <Botao titulo={acao} onPress={onAcao} largura="auto" className="mt-4 self-center" /> : null}
    </div>
  );
}
