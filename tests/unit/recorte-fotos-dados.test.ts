import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { mediaWarnings } from '@/lib/services/content';
import { restaurarVersaoProduto, salvarProduto, type ConferirRecorte, type ProdutoImagemInput, type ProdutoInput } from '@/lib/services/admin-catalog';
import { fotoParaAbertura } from '@/lib/domain/abertura';

const ATOR = 'Gestão demonstração';
const em = (min: number) => new Date(Date.UTC(2026, 11, 24, 12, min));
const estado = (): StoreState => structuredClone(createSeedState());
const conferir: ConferirRecorte = () => ({ ok: true, width: 700, height: 1500 });
const ID = 'p-vestido-midi';
const peca = (s: StoreState) => s.products.find((p) => p.id === ID)!;

/** JPEG só com o cabeçalho que traz as medidas. */
const jpeg = (w: number, h: number) =>
  `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 1, 1, 1, 1, 1, 1]).toString('base64')}`;

const imagens = (s: StoreState): ProdutoImagemInput[] => peca(s).images.filter((i) => !i.paraAbertura).map((i) => ({ ...i }));
function salvar(s: StoreState, min: number, extra: Partial<ProdutoInput>) {
  const p = peca(s);
  return salvarProduto(s, {
    id: ID, name: p.name, brand: p.brand, description: p.description, details: '', care: p.care, category: 'vestido', department: p.department,
    unisex: false, isNew: false, tags: '', optionKeys: p.optionKeys, priceText: '259,00', costText: '', status: p.status,
    variants: p.variants.map((v) => ({ sku: v.sku, color: v.color ?? '', size: v.size ?? '', volume: '', stock: v.stock, estoqueMostrado: v.stock })),
    images: imagens(s), ...extra,
  }, ATOR, em(min), conferir);
}

describe('autorização e medidas de cada foto (guia, página 19)', () => {
  it('guarda as medidas lidas do arquivo, e não as que o envio declara', () => {
    const s = estado();
    const [a, b] = imagens(s);
    expect(salvar(s, 1, { images: [{ ...a, src: jpeg(600, 900), width: 5000, height: 5000 }, b] }).ok).toBe(true);
    expect(peca(s).images[0]).toMatchObject({ width: 600, height: 900 });
    // A foto do exemplo continua sem medida declarada.
    expect(peca(s).images[1].width).toBeUndefined();
  });

  it('salvar a peça sem mexer nas fotos não descarta medida nem autorização', () => {
    const s = estado();
    Object.assign(peca(s).images[1], { autorizada: true, width: 1360, height: 2044 });
    // Um envio que não conhece esses campos também não apaga nada.
    expect(salvar(s, 1, { images: imagens(s).map(({ autorizada: _a, width: _w, height: _h, ...im }) => im) }).ok).toBe(true);
    expect(peca(s).images[1]).toMatchObject({ autorizada: true, width: 1360, height: 2044 });
  });

  it('marca e desmarca a autorização, com registro de quem fez', () => {
    const s = estado();
    const [a, b] = imagens(s);
    salvar(s, 1, { images: [{ ...a, autorizada: true }, b], recorte: { alt: 'Vestido', src: 'data:image/webp;base64,AAAA', autorizada: true } });
    expect(peca(s).images.map((i) => i.autorizada)).toEqual([true, undefined, true]);
    expect(s.audit.at(-1)).toMatchObject({ actor: ATOR, text: `Produto ${ID}: uso em conteúdo autorizado em 2 fotos.` });
    salvar(s, 2, { images: [{ ...a, autorizada: false }, b] });
    expect(fotoParaAbertura(peca(s))?.autorizada).toBe(true);
    expect(s.audit.at(-1)?.text).toBe(`Produto ${ID}: autorização de uso em conteúdo retirada de 1 foto.`);
    const registros = s.audit.length;
    salvar(s, 3, {});
    expect(s.audit).toHaveLength(registros + 1);
    restaurarVersaoProduto(s, ID, ATOR, em(4));
    expect(peca(s).images[0].autorizada).toBeUndefined();
  });

  it('mudar a ordem das fotos leva a autorização e as medidas junto', () => {
    const s = estado();
    const [a, b] = imagens(s);
    salvar(s, 1, { images: [{ ...a, src: jpeg(900, 1300), autorizada: true }, b] });
    const [x, y] = imagens(s);
    salvar(s, 2, { images: [y, x] });
    expect(peca(s).images[1]).toMatchObject({ width: 900, height: 1300, autorizada: true });
    expect(peca(s).images[0].autorizada).toBeUndefined();
  });

  it('recusa foto cujo conteúdo não é o tipo que ela declara', () => {
    const s = estado();
    const [a, b] = imagens(s);
    const r = salvar(s, 1, { images: [{ ...a, src: jpeg(600, 900).replace('image/jpeg', 'image/png') }, b] });
    expect(r.ok === false && r.erros?.['images.0.src']).toContain('Foto inválida');
  });

  it('o aviso de baixa resolução do estúdio passa a valer para a foto enviada pelo painel', () => {
    const s = estado();
    const [a] = imagens(s);
    salvar(s, 1, { images: [{ ...a, alt: 'Foto pequena', placeholder: false, src: jpeg(600, 900) }] });
    expect(mediaWarnings(peca(s))[0]).toContain('"Foto pequena" com baixa resolução (600×900 px)');
    salvar(s, 2, { images: [{ ...a, alt: 'Foto boa', placeholder: false, src: jpeg(1200, 1600) }] });
    expect(mediaWarnings(peca(s))).toEqual([]);
  });
});
