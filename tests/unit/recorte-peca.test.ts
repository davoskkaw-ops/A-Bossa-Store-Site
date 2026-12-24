import { describe, expect, it, vi } from 'vitest';
import { montarVitrine } from '@/components/store/vitrine';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { fotoParaAbertura, medidasNaAbertura, recorteDaPeca } from '@/lib/domain/abertura';
import { RECORTE_COM_FUNDO } from '@/lib/domain/recorte';
import {
  duplicarProduto, historicoDe, publicarVitrine, restaurarVersaoProduto, restaurarVersaoVitrine, salvarProduto, salvarVitrine,
  type ConferirRecorte, type ProdutoInput,
} from '@/lib/services/admin-catalog';

// O componente da foto é JSX, fora do alcance dos testes de unidade: aqui só importam as medidas do conjunto da loja.
vi.mock('@/components/ui/Foto', async () => {
  const { FOTOS } = await import('@/lib/fotos.gen');
  return { fotoInfo: (src?: string) => (src ? FOTOS[src] : undefined) };
});

const ATOR = 'Gestão demonstração';
const em = (min: number) => new Date(Date.UTC(2026, 11, 24, 12, min));
const A = 'data:image/webp;base64,AAAA';
const B = 'data:image/webp;base64,BBBB';
const COM_FUNDO = 'data:image/png;base64,CCCC';
const conferir: ConferirRecorte = (src) => (src === COM_FUNDO ? { ok: false, erro: RECORTE_COM_FUNDO } : { ok: true, width: 600, height: 1200 });

const estado = (): StoreState => structuredClone(createSeedState());
const peca = (s: StoreState, id = 'p-vestido-midi') => s.products.find((p) => p.id === id)!;

function formulario(s: StoreState, extra: Partial<ProdutoInput> = {}, id = 'p-vestido-midi'): ProdutoInput {
  const p = peca(s, id);
  return {
    id, name: p.name, brand: p.brand, description: p.description, details: '', care: p.care, category: p.category as ProdutoInput['category'],
    department: p.department, unisex: p.unisex, isNew: p.isNew, tags: '', optionKeys: p.optionKeys, priceText: '259,00', costText: '', status: p.status,
    variants: p.variants.map((v) => ({ sku: v.sku, color: v.color ?? '', size: v.size ?? '', volume: v.volume ?? '', stock: v.stock, estoqueMostrado: v.stock })),
    images: p.images.filter((i) => !i.paraAbertura).map((i) => ({ ...i })),
    ...extra,
  };
}
const salvar = (s: StoreState, min: number, extra: Partial<ProdutoInput>, id?: string) => salvarProduto(s, formulario(s, extra, id), ATOR, em(min), conferir);
const itens = (s: StoreState, troca: Record<number, string> = {}) =>
  s.hero.map((h, i) => ({ id: h.id, productId: troca[i] ?? h.productId, ordem: i + 1, alt: h.alt }));

describe('foto recortada na ficha da peça', () => {
  it('guarda uma foto recortada por peça, separada das comuns, com as medidas lidas no servidor', () => {
    const s = estado();
    expect(salvar(s, 1, { recorte: { alt: 'Vestido midi café', src: A, color: 'Café', width: 9, height: 9 } }).ok).toBe(true);
    expect(peca(s).images).toHaveLength(3);
    expect(fotoParaAbertura(peca(s))).toMatchObject({ src: A, recorte: true, paraAbertura: true, width: 600, height: 1200, color: 'Café', placeholder: false });
    expect(peca(s).images.map((i) => i.id).slice(0, 2)).toEqual(['i-vestido-1', 'i-vestido-2']);
    salvar(s, 2, { recorte: { alt: 'Outra', src: B } });
    expect(peca(s).images.filter((i) => i.paraAbertura)).toHaveLength(1);
    expect(historicoDe(s, 'Produto p-vestido-midi:').map((h) => h.text)).toContain('foto recortada para a abertura trocada.');
  });

  it('salvar sem mexer na foto mantém o código dela; trocar dá código novo', () => {
    const s = estado();
    salvar(s, 1, { recorte: { alt: 'Vestido', src: A } });
    const codigo = fotoParaAbertura(peca(s))!.id;
    salvar(s, 2, {});
    salvar(s, 3, { recorte: { alt: 'Vestido, outro texto', src: A } });
    expect(fotoParaAbertura(peca(s))).toMatchObject({ id: codigo, alt: 'Vestido, outro texto' });
    salvar(s, 4, { recorte: { alt: 'Vestido', src: B } });
    expect(fotoParaAbertura(peca(s))!.id).not.toBe(codigo);
  });

  it('recusa foto com fundo, texto alternativo vazio e envio sem conferência, sem gravar nada', () => {
    const s = estado();
    const antes = structuredClone(peca(s));
    const r = salvar(s, 1, { recorte: { alt: ' ', src: COM_FUNDO } });
    expect(r.ok === false && r.erros).toMatchObject({ recorte: RECORTE_COM_FUNDO, 'recorte.alt': expect.any(String) });
    expect(salvarProduto(s, formulario(s, { recorte: { alt: 'x', src: A } }), ATOR, em(2)).ok).toBe(false);
    expect(peca(s)).toEqual(antes);
  });

  it('foto comum enviada pelo painel não vira recorte só porque o envio diz que é', () => {
    const s = estado();
    const [primeira] = formulario(s).images;
    salvar(s, 1, { images: [{ ...primeira, src: 'data:image/jpeg;base64,AAAA', recorte: true }] });
    expect(recorteDaPeca(s, peca(s))).toBeUndefined();
  });

  it('restaurar a versão devolve a foto anterior, e remover tira a foto', () => {
    const s = estado();
    salvar(s, 1, { recorte: { alt: 'Primeira', src: A } });
    salvar(s, 2, { recorte: { alt: 'Segunda', src: B } });
    expect(restaurarVersaoProduto(s, 'p-vestido-midi', ATOR, em(3)).ok).toBe(true);
    expect(fotoParaAbertura(peca(s))?.alt).toBe('Primeira');
    salvar(s, 4, { recorte: null });
    expect(fotoParaAbertura(peca(s))).toBeUndefined();
  });

  it('a cópia de uma peça leva a foto com outro código, para uma não abrir a foto da outra', () => {
    const s = estado();
    salvar(s, 1, { recorte: { alt: 'Vestido', src: A } });
    duplicarProduto(s, 'p-vestido-midi', ATOR, em(2));
    const copia = s.products.at(-1)!;
    expect(fotoParaAbertura(copia)?.src).toBe(A);
    expect(fotoParaAbertura(copia)?.id).not.toBe(fotoParaAbertura(peca(s))?.id);
  });
});

describe('peça com foto recortada enviada entra na abertura', () => {
  it('é escolhida, publicada e restaurada pelo fluxo da vitrine, sem a foto ser copiada para o destaque', () => {
    const s = estado();
    expect(publicarVitrine(s, itens(s, { 1: 'p-vestido-midi' }), ATOR, em(1)).ok).toBe(false);
    salvar(s, 2, { recorte: { alt: 'Vestido', src: A } });
    const endereco = `/api/recortes/${fotoParaAbertura(peca(s))!.id}`;

    salvarVitrine(s, itens(s, { 1: 'p-vestido-midi' }), ATOR, em(3));
    expect(montarVitrine(s).heroes[1].src).toBe('/fotos/relogio-aco/recorte');
    expect(montarVitrine(s, { rascunhos: true }).heroes[1]).toMatchObject({ src: endereco, proporcao: 0.5, escala: 1, fundeBase: false });

    expect(publicarVitrine(s, itens(s, { 1: 'p-vestido-midi' }), ATOR, em(4)).ok).toBe(true);
    expect(montarVitrine(s).heroes[1].src).toBe(endereco);
    expect(JSON.stringify([s.hero, s.heroCutouts])).not.toContain('data:');

    expect(restaurarVersaoVitrine(s, ATOR, em(5)).ok).toBe(true);
    expect(montarVitrine(s).heroes[1]).toMatchObject({ src: '/fotos/relogio-aco/recorte', fundeBase: true });
  });

  it('sem a foto, a peça some da abertura; a peça dos arquivos da loja volta ao recorte preparado', () => {
    const s = estado();
    salvar(s, 1, { recorte: { alt: 'Vestido', src: A } });
    publicarVitrine(s, itens(s, { 1: 'p-vestido-midi' }), ATOR, em(2));
    salvar(s, 3, { recorte: null });
    expect(montarVitrine(s).heroes.map((h) => h.slug)).not.toContain('vestido-midi');

    const t = estado();
    salvar(t, 1, { recorte: { alt: 'Relógio', src: A } }, 'p-relogio-aco');
    // A foto nova não herda a base dissolvida da foto antiga.
    expect(montarVitrine(t).heroes[1]).toMatchObject({ escala: 0.86, fundeBase: false });
    expect(montarVitrine(t).heroes[1].src).toMatch(/^\/api\/recortes\//);
    salvar(t, 2, { recorte: null }, 'p-relogio-aco');
    expect(montarVitrine(t).heroes[1]).toMatchObject({ src: '/fotos/relogio-aco/recorte', fundeBase: true });
  });

  it('as medidas seguem as outras peças: altura da categoria, sem passar da largura do blazer', () => {
    expect(medidasNaAbertura('vestido', 600, 1200)).toEqual({ proporcao: 0.5, escala: 1 });
    expect(medidasNaAbertura('perfume', 600, 900).escala).toBe(0.62);
    const cinto = medidasNaAbertura('cinto', 1500, 500);
    expect(cinto.escala * cinto.proporcao).toBeCloseTo(1200 / 1441, 6);
  });
});
