import type { AlvoDoFoco } from './useFocoAdiado';

/**
 * Chamado antes de um item sair da lista (excluir, arquivar): quando ele some, o foco vai para o seguinte ou o
 * anterior; sem nenhum, para o botão de nome `reserva`. `atributo` é o `data-*` com o id em cada item.
 */
export function alvoDepoisDeSair(atributo: string, id: string, reserva: string): AlvoDoFoco {
  const itens = () => [...document.querySelectorAll<HTMLElement>(`[${atributo}]`)];
  const doId = (procurado: string) => itens().find((el) => el.getAttribute(atributo) === procurado);
  const ids = itens().map((el) => el.getAttribute(atributo));
  const indice = ids.indexOf(id);
  const vizinhos = [ids[indice + 1], ids[indice - 1]];
  return () => {
    if (doId(id)) return null;
    const vizinho = vizinhos.flatMap((v) => (v ? (doId(v) ?? []) : []))[0];
    return vizinho ?? document.querySelector<HTMLElement>(`button[aria-label="${reserva}"]`);
  };
}
