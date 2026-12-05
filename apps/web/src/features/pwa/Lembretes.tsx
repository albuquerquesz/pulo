import { useState } from 'react';

import type { PushDevice } from '@pulo/core/api/push';
import { Chave } from '@/ui';

import { EscolhaDeHora } from '../perfil/HorarioDoDia';
import { BOTAO_PEQUENO } from '../perfil/estilos';
import { Linha, Linhas } from '../perfil/Linha';
import { Secao } from '../perfil/Secao';
import { useAvisos, type Avisos, type ResultadoDoTeste } from './avisos';

const SILENCIO_PADRAO = { inicio: 22 * 60, fim: 7 * 60 };

const RESPOSTA_DO_TESTE: Record<ResultadoDoTeste, string> = {
  enviado: 'Teste enviado. Olhe as notificações do aparelho.',
  sem_aparelho: 'Nenhum aparelho com avisos ligados.',
  muitos: 'Espere um pouquinho antes de pedir outro teste.',
  falhou: 'O teste não chegou. Tente de novo daqui a pouco.',
};

/** Rótulo curto de um aparelho a partir do user agent (a API só guarda o texto bruto). */
export function nomeDoAparelho(userAgent: string | null): string {
  if (!userAgent) return 'Aparelho sem nome';
  const sistema = /iPhone|iPad/.test(userAgent) ? 'iPhone' : /Android/.test(userAgent) ? 'Android' : /Windows/.test(userAgent) ? 'Windows' : /Mac OS X|Macintosh/.test(userAgent) ? 'Mac' : /Linux/.test(userAgent) ? 'Linux' : 'Aparelho';
  const navegador = /Edg\//.test(userAgent) ? 'Edge' : /Firefox\//.test(userAgent) ? 'Firefox' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : 'navegador';
  return `${navegador} no ${sistema}`;
}

/** A seção "Lembretes" do Perfil. Só desenha quando este aparelho pode (ou vai poder) receber avisos. */
export function Lembretes() {
  return <LembretesDaTela avisos={useAvisos()} />;
}

/** A parte visual, separada para os testes passarem o estado direto. */
export function LembretesDaTela({ avisos }: { avisos: Avisos }) {
  const { estado, preferencias, aparelhos, erro, ocupado, ligar, desligar, mudar, testar, removerAparelho } = avisos;
  const [resposta, setResposta] = useState<string | null>(null);
  if (estado === 'carregando' || estado === 'indisponivel') return null;

  const pedirTeste = async () => setResposta(RESPOSTA_DO_TESTE[await testar()]);
  const silencio = preferencias.silencio;

  return (
    <Secao titulo="Lembretes">
      <Linhas>
        {estado === 'ios_instalar' ? (
          <Linha titulo="Avisos no iPhone" detalhe="primeiro adicione o Pulo à Tela de Início (Compartilhar, depois Adicionar à Tela de Início) e abra pelo ícone">
            <span className="font-extrabold text-muted">Falta instalar</span>
          </Linha>
        ) : null}

        {estado === 'pode_pedir' ? (
          <Linha titulo="Avisos neste aparelho" detalhe="lembretes dos hábitos e da noite, sem barulho. Você escolhe quais abaixo">
            <button type="button" onClick={ligar} disabled={ocupado} aria-label="Ligar os avisos neste aparelho" className={BOTAO_PEQUENO}>
              Ligar
            </button>
          </Linha>
        ) : null}

        {estado === 'negado' ? (
          <Linha titulo="Avisos bloqueados" detalhe="você recusou no navegador. Para ligar, libere as notificações do Pulo nas configurações do aparelho ou do navegador">
            <span className="font-extrabold text-muted">Bloqueado</span>
          </Linha>
        ) : null}

        {estado === 'ativo' ? (
          <>
            <Linha titulo="Avisos neste aparelho" detalhe="ligados">
              <button type="button" onClick={() => void desligar()} disabled={ocupado} aria-label="Desligar os avisos neste aparelho" className={BOTAO_PEQUENO}>
                Desligar
              </button>
            </Linha>
            <Linha titulo="Lembretes dos hábitos" detalhe="no horário que você escolheu em cada hábito">
              <Chave rotulo="Lembretes dos hábitos" ligada={preferencias.habitos} onMudar={(habitos) => void mudar({ habitos })} />
            </Linha>
            <Linha titulo="Lembrete da noite" detalhe="no horário definido nas preferências">
              <Chave rotulo="Lembrete da noite por aviso" ligada={preferencias.noite} onMudar={(noite) => void mudar({ noite })} />
            </Linha>
            <Linha titulo="Proposta da semana" detalhe="quando houver uma nova para você ver">
              <Chave rotulo="Proposta da semana por aviso" ligada={preferencias.proposta} onMudar={(proposta) => void mudar({ proposta })} />
            </Linha>
            <Linha titulo="Horário de silêncio" detalhe={silencio ? 'sem avisos neste período' : 'sem avisos de madrugada, se você quiser'}>
              <Chave rotulo="Horário de silêncio" ligada={silencio !== null} onMudar={(ligada) => void mudar({ silencio: ligada ? SILENCIO_PADRAO : null })} />
            </Linha>
            {silencio ? (
              <div className="flex flex-col gap-2 py-3.5">
                <EscolhaDeHora
                  rotulo="Silêncio começa"
                  horas={Math.floor(silencio.inicio / 60)}
                  min={0}
                  max={23}
                  onChange={(h) => h * 60 !== silencio.fim && void mudar({ silencio: { inicio: h * 60, fim: silencio.fim } })}
                />
                <EscolhaDeHora
                  rotulo="Silêncio termina"
                  horas={Math.floor(silencio.fim / 60)}
                  min={0}
                  max={23}
                  onChange={(h) => h * 60 !== silencio.inicio && void mudar({ silencio: { inicio: silencio.inicio, fim: h * 60 } })}
                />
              </div>
            ) : null}
            <Linha titulo="Enviar um aviso de teste" detalhe="para conferir se chega neste aparelho">
              <button type="button" onClick={() => void pedirTeste()} disabled={ocupado} aria-label="Enviar um aviso de teste" className={BOTAO_PEQUENO}>
                Testar
              </button>
            </Linha>
            {aparelhos.length > 0 ? <ListaDeAparelhos aparelhos={aparelhos} onRemover={(id) => void removerAparelho(id)} /> : null}
          </>
        ) : null}
      </Linhas>
      <p role="status" className="min-h-5 px-1 text-[13px] font-semibold text-muted">
        {erro ?? resposta}
      </p>
    </Secao>
  );
}

function ListaDeAparelhos({ aparelhos, onRemover }: { aparelhos: PushDevice[]; onRemover: (id: string) => void }) {
  return (
    <div className="py-3.5">
      <h3 className="mb-2 font-extrabold">Aparelhos com avisos</h3>
      <ul className="flex flex-col gap-2">
        {aparelhos.map((aparelho) => {
          const nome = nomeDoAparelho(aparelho.userAgent);
          return (
            <li key={aparelho.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 flex-1 text-[15px] font-semibold">{nome}</span>
              <button type="button" onClick={() => onRemover(aparelho.id)} aria-label={`Remover ${nome}`} className={BOTAO_PEQUENO}>
                Remover
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
