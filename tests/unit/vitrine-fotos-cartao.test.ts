import { describe, expect, it } from 'vitest';
import { fotosDoCartao, QUADRO } from '@/components/store/fotos-cartao';
import { SEED_PRODUCTS } from '@/lib/data/seed';
import { FOTOS } from '@/lib/fotos.gen';

const peca = (slug: string) => {
  const p = SEED_PRODUCTS.find((x) => x.slug === slug);
  if (!p) throw new Error(`peça ${slug} não está no acervo de demonstração`);
  return p;
};
const fotos = (slug: string, cor?: string) => fotosDoCartao(peca(slug).images, peca(slug).name, cor);

describe('cartão de peça: escolha das fotografias', () => {
  it('toda peça publicada tem fotografia em repouso que existe no acervo', () => {
    const publicadas = SEED_PRODUCTS.filter((p) => p.status === 'publicado');
    expect(publicadas.length).toBeGreaterThan(0);
    for (const p of publicadas) {
      const { repouso, segunda } = fotosDoCartao(p.images, p.name);
      expect(repouso, p.slug).toBeDefined();
      expect(FOTOS[repouso!.src], `${p.slug}: ${repouso!.src}`).toBeDefined();
      expect(repouso!.alt.trim().length, p.slug).toBeGreaterThan(0);
      if (segunda) {
        expect(FOTOS[segunda.src], `${p.slug}: ${segunda.src}`).toBeDefined();
        expect(segunda.src, p.slug).not.toBe(repouso!.src);
      }
    }
  });

  it('nenhuma foto preenche o quadro 2 por 3 perdendo mais que um décimo sem ponto focal definido', () => {
    for (const p of SEED_PRODUCTS.filter((x) => x.status === 'publicado')) {
      const { repouso, segunda } = fotosDoCartao(p.images, p.name);
      for (const f of [repouso, segunda]) {
        if (!f || f.modo !== 'cobre' || f.foco) continue;
        const info = FOTOS[f.src];
        const razao = info.w / info.h;
        const perda = razao > QUADRO ? 1 - QUADRO / razao : 1 - razao / QUADRO;
        expect(perda, `${p.slug}: ${f.src}`).toBeLessThan(0.14);
      }
    }
  });

  it('roupa com as duas fotos: a peça sozinha em repouso e a mesma peça no corpo como segunda vista', () => {
    const camisa = fotos('camisa-de-linho');
    expect(camisa.repouso).toMatchObject({ src: '/fotos/camisa-de-linho/repouso', modo: 'cobre' });
    expect(camisa.segunda).toMatchObject({ src: '/fotos/camisa-de-linho/corpo', modo: 'cobre' });

    const vestido = fotos('vestido-midi');
    expect(vestido.repouso?.src).toBe('/fotos/vestido-midi/repouso');
    expect(vestido.segunda?.src).toBe('/fotos/vestido-midi/corpo');
  });

  it('recorte transparente fica inteiro sobre o fundo de estúdio; o retrato quase quadrado ganha ponto focal', () => {
    const blazer = fotos('blazer-de-linho');
    expect(blazer.repouso).toMatchObject({ src: '/fotos/blazer-de-linho/recorte', modo: 'recorte' });
    expect(blazer.segunda).toMatchObject({ src: '/fotos/blazer-de-linho/corpo', modo: 'cobre' });
    expect(blazer.segunda?.foco).toBeTruthy();
  });

  it('foto de estúdio fora da proporção aparece inteira, sem cortar a peça', () => {
    const blusa = fotos('blusa-de-seda');
    expect(blusa.repouso).toMatchObject({ src: '/fotos/blusa-de-seda/dobrada', modo: 'inteira', larga: true });
    expect(blusa.segunda).toBeUndefined();

    const polo = fotos('polo-de-algodao');
    expect(polo.repouso).toMatchObject({ modo: 'inteira', larga: true });
    expect(polo.segunda).toBeUndefined();

    // Mais alta que o quadro: encosta em cima e embaixo.
    const calca = fotos('calca-de-alfaiataria');
    expect(calca.repouso).toMatchObject({ src: '/fotos/calca-de-alfaiataria/corpo', modo: 'inteira', larga: false });
    expect(calca.segunda?.src).toBe('/fotos/calca-de-alfaiataria/detalhe');
  });

  it('complementos em formato paisagem usam o recorte da peça em repouso', () => {
    const relogio = fotos('relogio-aco');
    expect(relogio.repouso).toMatchObject({ src: '/fotos/relogio-aco/recorte', modo: 'recorte', naBase: true });
    expect(relogio.segunda).toMatchObject({ src: '/fotos/relogio-aco/pedra', modo: 'cobre' });

    const marfim = fotos('perfume-marfim-floral');
    expect(marfim.repouso).toMatchObject({ src: '/fotos/perfume-marfim-floral/recorte', modo: 'recorte' });
    expect(marfim.segunda).toBeUndefined();

    expect(fotos('perfume-cafe-amadeirado').repouso?.modo).toBe('recorte');
    expect(fotos('bolsa-de-couro').repouso).toMatchObject({ src: '/fotos/bolsa-de-couro/recorte', modo: 'recorte' });
  });

  it('cor filtrada: mostra a foto dessa cor e não mistura com a foto no corpo de outra cor', () => {
    const areia = fotos('camisa-de-linho', 'Areia');
    expect(areia.repouso?.src).toBe('/fotos/camisa-de-linho/areia');
    expect(areia.segunda).toBeUndefined();

    const cafe = fotos('camisa-de-linho', 'Café');
    expect(cafe.repouso).toMatchObject({ src: '/fotos/camisa-de-linho/recorte-cafe', modo: 'recorte' });
    expect(cafe.segunda).toBeUndefined();

    const bolsaCafe = fotos('bolsa-de-couro', 'Café');
    expect(bolsaCafe.repouso?.src).toBe('/fotos/bolsa-de-couro/recorte-cafe');
  });

  it('sem fotografia cadastrada devolve vazio; foto sem descrição usa o nome da peça', () => {
    expect(fotosDoCartao([], 'Peça sem foto')).toEqual({});
    expect(fotosDoCartao([{ kind: 'frente' }], 'Peça sem foto')).toEqual({});
    const uma = fotosDoCartao([{ src: '/fotos/vestido-midi/repouso', kind: 'frente' }], 'Vestido midi');
    expect(uma.repouso).toMatchObject({ alt: 'Vestido midi', modo: 'cobre' });
    expect(uma.segunda).toBeUndefined();
  });

  it('foto enviada pelo painel (sem medida conhecida) preenche o quadro', () => {
    const enviada = fotosDoCartao([{ src: '/api/midia/abc', kind: 'frente', alt: 'Peça nova' }], 'Peça nova');
    expect(enviada.repouso).toMatchObject({ src: '/api/midia/abc', modo: 'cobre', alt: 'Peça nova' });
  });
});
