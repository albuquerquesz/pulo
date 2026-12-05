/**
 * Gera os ícones do PWA a partir do rosto do sapo (o mascote do app), sem arte nova:
 *   npx tsx apps/web/scripts/gerar-icones-pwa.tsx   (na raiz do repositório)
 * Saída em apps/web/public: icon-192.png, icon-512.png, icon-maskable-512.png e apple-touch-icon.png (180).
 * Usa o `sharp`, que já vem instalado como dependência de outros pacotes; não é dependência do app.
 * Cores: os tokens do tema claro (fundo `bg`) e as cores do sapo de `styles.css`.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';

import { SapoRosto } from '../src/mascot/sapo/SapoRosto';
import { lightColors } from '../src/theme/tokens';

const SAIDA = new URL('../public/', import.meta.url);

/** O rosto do sapo como SVG estático, com as variáveis CSS trocadas pelas cores reais. */
function rostoSvg(): string {
  const cores: Record<string, string> = { '--b-contorno': '#3b2a2f', '--b-sapo': lightColors.sapo, '--b-bochecha': '#f08a7a' };
  // A pálpebra só sai da frente dos olhos por animação CSS; no SVG estático ela cobriria os olhos.
  let svg = renderToStaticMarkup(<SapoRosto />).replace(/<g class="palpebra">.*?<\/g>/g, '');
  for (const [nome, valor] of Object.entries(cores)) svg = svg.replaceAll(`var(${nome})`, valor);
  return svg;
}

/** O rosto centralizado num quadrado com o fundo do tema; `ocupa` é a fração da largura que o rosto usa. */
async function icone(lado: number, ocupa: number): Promise<Buffer> {
  const largura = Math.round(lado * ocupa);
  const rosto = await sharp(Buffer.from(rostoSvg()), { density: 300 }).resize({ width: largura }).png().toBuffer();
  return sharp({ create: { width: lado, height: lado, channels: 4, background: lightColors.bg } })
    .composite([{ input: rosto, gravity: 'center' }])
    .png()
    .toBuffer();
}

const ARQUIVOS: [string, number, number][] = [
  // nome, lado, fração da largura ocupada pelo rosto
  ['icon-192.png', 192, 0.78],
  ['icon-512.png', 512, 0.78],
  // maskable: o sistema recorta até 20% em cada borda; o rosto fica na zona segura central (80%).
  ['icon-maskable-512.png', 512, 0.62],
  ['apple-touch-icon.png', 180, 0.78],
];

for (const [nome, lado, ocupa] of ARQUIVOS) {
  await sharp(await icone(lado, ocupa)).toFile(new URL(nome, SAIDA).pathname);
  console.log(`${nome} ${lado}x${lado}`);
}
