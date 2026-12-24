import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Um loading.tsx na raiz da loja põe a página inicial atrás de "Carregando…": a abertura chega escondida no HTML
// e só aparece depois de um script. O aviso de espera fica em cada seção.
const LOJA = path.resolve('app/(loja)');

describe('abertura pronta no HTML do servidor', () => {
  it('a raiz da loja não tem estado de espera, para não cobrir a página inicial', () => {
    expect(existsSync(path.join(LOJA, 'loading.tsx'))).toBe(false);
  });

  it('cada seção da loja continua com o seu estado de espera', () => {
    const semEspera = readdirSync(LOJA, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !existsSync(path.join(LOJA, d.name, 'loading.tsx')))
      .map((d) => d.name);
    expect(semEspera).toEqual([]);
  });

  it('o aviso de espera não traz folha própria, para a navegação levar a página nova ao topo', () => {
    expect(readFileSync(path.resolve('components/store/LojaCarregando.tsx'), 'utf8')).not.toMatch(/import .*\.css/);
  });
});
