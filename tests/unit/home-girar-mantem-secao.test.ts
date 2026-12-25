import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { marcar, rolagemPara, secaoEmVista, type Caixa } from '@/components/store/secao-ao-girar';

// Girar o celular não pode tirar da tela a seção que a pessoa via (prompt, seções 06 e 07).
const CABECALHO = 72;

/** Página de três seções empilhadas; devolve as caixas vistas com a rolagem dada. */
function pagina(alturas: number[], rolagem: number): Caixa[] {
  let topo = CABECALHO;
  return alturas.map((altura) => {
    const caixa = { topo: topo - rolagem, altura };
    topo += altura;
    return caixa;
  });
}

describe('seção em vista', () => {
  it('é a que ocupa a área abaixo do cabeçalho', () => {
    // Celular em pé, 390 × 844: abertura de 2.007 px, faixa de 640 px e look de 900 px.
    expect(secaoEmVista(pagina([2007, 640, 900], 0), CABECALHO, 844)).toBe(0);
    expect(secaoEmVista(pagina([2007, 640, 900], 2100), CABECALHO, 844)).toBe(1);
    expect(secaoEmVista(pagina([2007, 640, 900], 2647), CABECALHO, 844)).toBe(2);
  });

  it('com a faixa e o look inteiros na tela (tablet em pé), vale a que está no alto', () => {
    // 768 × 1024: abertura de 3.165 px, faixa de 252 px e look de 586 px.
    const alturas = [3165, 252, 586];
    expect(secaoEmVista(pagina(alturas, 3165), CABECALHO, 1024)).toBe(1);
    expect(secaoEmVista(pagina(alturas, 3065), CABECALHO, 1024)).toBe(1);
    // Com mais da metade da faixa já passada, vale o look.
    expect(secaoEmVista(pagina(alturas, 3310), CABECALHO, 1024)).toBe(2);
  });

  it('no fim da página, com só a ponta do look à vista, ainda vale o look', () => {
    expect(secaoEmVista(pagina([2007, 640, 900], 3500), CABECALHO, 844)).toBe(2);
  });

  it('o look com o painel aberto vence enquanto tiver alguma parte na tela', () => {
    const caixas = pagina([2007, 640, 900], 2100);
    expect(secaoEmVista(caixas, CABECALHO, 844)).toBe(1);
    expect(secaoEmVista(caixas, CABECALHO, 844, 2)).toBe(2);
    // Fora da tela, a preferência não vale.
    expect(secaoEmVista(pagina([2007, 640, 900], 0), CABECALHO, 844, 2)).toBe(0);
  });

  it('nenhuma das seções na tela (rodapé) não guarda nada', () => {
    expect(secaoEmVista(pagina([2007, 640, 900], 5000), CABECALHO, 844)).toBeNull();
    expect(secaoEmVista([null, null], CABECALHO, 844)).toBeNull();
  });
});

describe('posição guardada e reposta', () => {
  /** Guarda com as alturas de antes, muda as alturas e devolve a rolagem nova. */
  function girar(antes: number[], rolagem: number, depois: number[], preferida?: number) {
    const caixas = pagina(antes, rolagem);
    const indice = secaoEmVista(caixas, CABECALHO, 844, preferida);
    if (indice === null) throw new Error('nenhuma seção em vista');
    const fracao = marcar(caixas[indice], CABECALHO);
    // O navegador mantém a rolagem em pixels (ou a limita): a conta parte de onde a página estiver.
    const perdida = Math.min(rolagem, depois.reduce((a, b) => a + b, 0));
    const nova = rolagemPara(pagina(depois, perdida)[indice], fracao, CABECALHO, perdida);
    return { indice, fracao, nova, caixa: pagina(depois, nova)[indice] };
  }

  it('look aberto junto do cabeçalho continua junto do cabeçalho depois do giro', () => {
    // Em pé: abertura 2.007, faixa 640, look 900. Deitado (844 × 390): abertura 936, faixa 318, look 318.
    const r = girar([2007, 640, 900], 2647, [936, 318, 318], 2);
    expect(r.indice).toBe(2);
    expect(r.fracao).toBeCloseTo(0, 5);
    expect(r.caixa.topo).toBe(CABECALHO);
    // E na volta para a posição em pé.
    const volta = girar([936, 318, 318], r.nova, [2007, 640, 900], 2);
    expect(volta.caixa.topo).toBe(CABECALHO);
    expect(volta.nova).toBe(2647);
  });

  it('celular pequeno: o look encosta um pouco acima da base do cabeçalho e, deitado, volta a encostar nela', () => {
    // 375 × 667: a página para com o look a 26 px do alto; em 667 × 375, a 72 px.
    const fracao = marcar({ topo: 26, altura: 506 }, 26);
    expect(fracao).toBe(0);
    const nova = rolagemPara({ topo: -300, altura: 303 }, fracao, CABECALHO, 2000);
    expect(-300 - (nova - 2000)).toBe(CABECALHO);
  });

  it('no meio da abertura, a mesma fração da abertura continua no topo: a peça em cena não muda', () => {
    const r = girar([2007, 640, 900], 1000, [936, 318, 318]);
    expect(r.indice).toBe(0);
    expect(r.fracao).toBeCloseTo(1000 / 2007, 5);
    expect(marcar(r.caixa, CABECALHO)).toBeCloseTo(1000 / 2007, 2);
  });

  it('seção que começa abaixo do cabeçalho continua começando abaixo, na mesma proporção', () => {
    const caixa: Caixa = { topo: CABECALHO + 300, altura: 900 };
    const fracao = marcar(caixa, CABECALHO);
    expect(fracao).toBeCloseTo(-1 / 3, 5);
    const nova = rolagemPara({ topo: 900, altura: 318 }, fracao, CABECALHO, 4000);
    expect(nova).toBe(4000 + 900 - CABECALHO - 106);
  });

  it('a rolagem nunca fica negativa', () => {
    expect(rolagemPara({ topo: CABECALHO + 200, altura: 500 }, -0.9, CABECALHO, 0)).toBe(0);
  });
});

describe('a página inicial usa a guarda nas três seções', () => {
  const ler = (arquivo: string) => readFileSync(join(process.cwd(), 'components/store', arquivo), 'utf8');

  it('abertura, faixa e look têm os identificadores que a guarda procura', () => {
    const paginaInicial = ler('PaginaInicial.tsx');
    expect(paginaInicial).toContain("['abertura', 'a-bossa', 'looks']");
    expect(paginaInicial).toContain('<ManterSecaoAoGirar ids={SECOES_DA_PAGINA} />');
    expect(paginaInicial).toContain('id="a-bossa"');
    expect(ler('HeroSequence.tsx')).toContain('id="abertura"');
    expect(ler('LookExplorer.tsx')).toMatch(/data-aberto=\{aberto \? 'true' : 'false'\} id="looks"/);
  });
});
