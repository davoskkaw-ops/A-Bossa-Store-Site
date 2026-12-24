import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Guia, p. 4: "Uma peça diante do nome da marca". Em pé, BOSSA vai de uma borda à outra e a peça fica na frente.
// Medido em 320, 390 e 768 px: com a peça acima de 60% da largura, o blazer cobre O, S e S inteiros e só sobram B e A;
// até 60% no celular e 52% no tablet, parte do O e do S continua à vista e o nome se lê atrás da peça.
const css = readFileSync(path.resolve('components/store/home.module.css'), 'utf8');
const hero = readFileSync(path.resolve('components/store/HeroSequence.tsx'), 'utf8');
const cena = readFileSync(path.resolve('components/admin/CenaDaAbertura.tsx'), 'utf8');

function numero(texto: string, regra: RegExp): number {
  const achado = texto.match(regra);
  if (!achado) throw new Error(`não encontrei ${regra}`);
  return Number(achado[1]);
}

const celular = numero(css, /\.abertura \{[^}]*?--larg-max: (\d+)vw/);
// Sem regra própria a partir de 600 px, o tablet em pé herda a medida do celular.
const regraDoTablet = css.match(/@media \(min-width: 600px\) \{\s*\.abertura \{\s*--larg-max: (\d+)vw/);
const tablet = regraDoTablet ? Number(regraDoTablet[1]) : celular;

describe('abertura em pé: o nome da marca continua legível atrás da peça', () => {
  it('a peça não passa de 60% da largura no celular nem de 52% a partir de 600 px', () => {
    expect(celular).toBeLessThanOrEqual(60);
    expect(tablet).toBeLessThanOrEqual(52);
  });

  it('a foto é pedida na mesma largura que a folha de estilo usa', () => {
    const sizes = hero.match(/LARGURA_DA_PECA = '([^']+)'/)?.[1] ?? '';
    expect(sizes).toMatch(new RegExp(`\\(min-width: 600px\\) ${tablet}vw, ${celular}vw$`));
  });

  it('a prévia da gestão representa o celular na mesma medida', () => {
    const largura = numero(cena, /mobile: \{ largura: (\d+)/);
    const peca = numero(cena, /mobile: \{[^}]*?larguraDaPeca: (\d+)/);
    expect(peca).toBe(Math.round((largura * celular) / 100));
  });
});
