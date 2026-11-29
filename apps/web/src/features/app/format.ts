export function horaTexto(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

export function blocoTexto(inicio: number, duracao: number): string {
  return `${horaTexto(inicio)} a ${horaTexto(inicio + duracao)}`;
}

/** Data completa com ano de 2000 em diante: enquanto se digita, o campo entrega anos pela metade ("0002"). */
export const dataCompleta = (texto: string): boolean => /^[2-9]\d{3}-\d{2}-\d{2}$/.test(texto);
