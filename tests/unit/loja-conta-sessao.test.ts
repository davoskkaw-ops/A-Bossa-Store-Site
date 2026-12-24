// O layout da conta não barra ninguém: quem exige sessão é cada página, com o próprio endereço de volta.
// Este teste impede que entre uma página da conta sem essa exigência ou voltando para o endereço errado.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve('app/(loja)/conta');
const paginas = (readdirSync(RAIZ, { recursive: true }) as string[]).filter((f) => path.basename(f) === 'page.tsx');

describe('páginas da conta', () => {
  it('encontra as oito páginas', () => expect(paginas).toHaveLength(8));

  it.each(paginas)('%s exige sessão e volta para o próprio endereço', (arquivo) => {
    const endereco = ['/conta', ...path.dirname(arquivo).split(path.sep).filter((p) => p !== '.')].join('/');
    const chamada = /await requireUser\([`'](.+?)[`']\)/.exec(readFileSync(path.join(RAIZ, arquivo), 'utf8'));
    expect(chamada?.[1].replace(/\$\{(\w+)\}/g, '[$1]')).toBe(endereco);
  });
});
