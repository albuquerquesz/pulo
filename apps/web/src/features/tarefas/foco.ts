import type { AlvoDoFoco } from '@/ui/useFocoAdiado';

const cartoes = (dentro: ParentNode) => [...dentro.querySelectorAll<HTMLElement>('[data-tarefa]')];
const oCartao = (id: string) => cartoes(document).find((el) => el.dataset.tarefa === id);

/** A coluna e a posição do cartão: muda quando ele anda. */
function lugarDo(cartao: Element): string {
  const coluna = cartao.closest('section');
  return `${coluna?.getAttribute('aria-label')} ${coluna ? cartoes(coluna).findIndex((el) => el === cartao) : -1}`;
}

/** Chamado antes de mover: quando o cartão chega ao lugar novo, o foco vai para o "Mover" dele. */
export function alvoDepoisDeMover(id: string): AlvoDoFoco {
  const cartao = oCartao(id);
  const antes = cartao ? lugarDo(cartao) : '';
  return () => {
    const agora = oCartao(id);
    if (!agora || lugarDo(agora) === antes) return null;
    return agora.querySelector('select');
  };
}

/**
 * Chamado antes de excluir: quando o cartão some, o foco vai para o seguinte (ou o anterior) da coluna;
 * com a coluna vazia, para o botão de adicionar dela, e com o quadro vazio, para o de criar a primeira.
 */
export function alvoDepoisDeExcluir(id: string): AlvoDoFoco {
  const coluna = oCartao(id)?.closest('section');
  const nome = coluna?.getAttribute('aria-label');
  const ids = coluna ? cartoes(coluna).map((el) => el.dataset.tarefa) : [];
  const indice = ids.indexOf(id);
  const vizinhos = [ids[indice + 1], ids[indice - 1]];
  return () => {
    if (oCartao(id)) return null;
    const vizinho = vizinhos.flatMap((v) => (v ? (oCartao(v) ?? []) : []))[0];
    return (
      vizinho?.querySelector<HTMLElement>('[role="button"]') ??
      document.querySelector<HTMLElement>(`button[aria-label="Adicionar tarefa em ${nome}"]`) ??
      document.querySelector<HTMLElement>('[data-testid="tarefas-vazio"] button')
    );
  };
}
