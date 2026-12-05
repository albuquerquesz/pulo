import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, test } from 'vitest';

import { lightColors } from '@/theme/tokens';

const PUBLICO = resolve(__dirname, '../../../public');

type IconeDoManifest = { src: string; sizes: string; type: string; purpose?: string };
const manifesto = JSON.parse(readFileSync(resolve(PUBLICO, 'manifest.webmanifest'), 'utf8')) as {
  name: string;
  short_name: string;
  lang: string;
  start_url: string;
  scope: string;
  display: string;
  theme_color: string;
  background_color: string;
  icons: IconeDoManifest[];
};

/** Largura e altura que o próprio PNG declara (cabeçalho IHDR), sem depender de biblioteca de imagem. */
function tamanhoDoPng(arquivo: string): [number, number] {
  const bytes = readFileSync(resolve(PUBLICO, arquivo));
  expect(bytes.subarray(1, 4).toString('latin1'), `${arquivo} não é PNG`).toBe('PNG');
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

describe('manifest do PWA', () => {
  test('tem o que o navegador pede para oferecer a instalação', () => {
    expect(manifesto.name).toBe('Pulo');
    expect(manifesto.short_name).toBe('Pulo');
    expect(manifesto.lang).toBe('pt-BR');
    expect(manifesto.display).toBe('standalone');
    expect(manifesto.scope).toBe('/');
    expect(manifesto.start_url.startsWith('/')).toBe(true);
  });

  test('as cores vêm dos tokens do tema (nenhum valor novo)', () => {
    expect(manifesto.theme_color.toLowerCase()).toBe(lightColors.sapo.toLowerCase());
    expect(manifesto.background_color.toLowerCase()).toBe(lightColors.bg.toLowerCase());
  });

  test('ícones 192 e 512 existem, são PNG e têm o tamanho que o manifest declara', () => {
    for (const icone of manifesto.icons) {
      const caminho = icone.src.replace(/^\//, '');
      expect(existsSync(resolve(PUBLICO, caminho)), icone.src).toBe(true);
      expect(icone.type).toBe('image/png');
      const [largura, altura] = tamanhoDoPng(caminho);
      expect(`${largura}x${altura}`, icone.src).toBe(icone.sizes);
    }
    const tamanhos = (finalidade: string) => manifesto.icons.filter((i) => (i.purpose ?? 'any') === finalidade).map((i) => i.sizes);
    expect(tamanhos('any')).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(tamanhos('maskable')).toContain('512x512');
  });

  test('o ícone do iPhone (tela inicial) tem 180x180', () => {
    expect(tamanhoDoPng('apple-touch-icon.png')).toEqual([180, 180]);
  });
});

describe('página offline', () => {
  const html = readFileSync(resolve(PUBLICO, 'offline.html'), 'utf8');

  test('é independente: sem script externo, sem folha de estilo externa e sem dado do usuário', () => {
    expect(html).not.toMatch(/<script[^>]*\ssrc=/i);
    expect(html).not.toMatch(/<link[^>]*rel=["']stylesheet/i);
    expect(html).toContain('lang="pt-BR"');
    expect(html).toContain('Você está sem internet');
  });
});
