import { verCasa } from '@pulo/core/domain/casa';
import type { Repository } from '@pulo/core/domain/types';

interface Medicao {
  pendentes: number;
  /** O maior saldo já creditado a uma das escritas em andamento. */
  contado: number;
}

const medicoes = new WeakMap<Repository, Medicao>();

const saldoAgora = (repo: Repository): Promise<number | null> =>
  verCasa(repo).then(
    (casa) => casa.saldo,
    () => null,
  );

/**
 * Grava e diz quantas joias a escrita rendeu de verdade, pelo saldo antes e depois: com o teto do dia atingido, zero.
 * A leitura de antes é pedida junto com a escrita, sem atrasá-la. Escritas que se cruzam não contam a mesma joia
 * duas vezes. O erro da escrita segue para quem chamou.
 */
export async function ganhoDaEscrita(repo: Repository, escrita: () => Promise<unknown>): Promise<number> {
  const medicao = medicoes.get(repo) ?? { pendentes: 0, contado: 0 };
  medicoes.set(repo, medicao);
  medicao.pendentes += 1;
  try {
    const leitura = saldoAgora(repo);
    await escrita();
    const [antes, depois] = [await leitura, await saldoAgora(repo)];
    if (antes === null || depois === null) return 0;
    const ganho = Math.max(0, depois - Math.max(antes, medicao.contado));
    medicao.contado = Math.max(medicao.contado, depois);
    return ganho;
  } finally {
    medicao.pendentes -= 1;
    if (medicao.pendentes === 0) medicoes.delete(repo);
  }
}
