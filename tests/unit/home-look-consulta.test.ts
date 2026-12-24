import { describe, expect, it } from 'vitest';
import {
  SELECAO_VAZIA,
  confirmarPecas,
  escolherNaPeca,
  focarPeca,
  incluirPeca,
  tocarPeca,
  type PecaDoLook,
  type SelecaoDoLook,
} from '@/components/store/look-selecao';
import { toProductView } from '@/components/store/product-options';
import { createSeedState } from '@/lib/data/seed';

const produtos = createSeedState().products;
const peca = (n: number, id: string): PecaDoLook => ({ n, product: toProductView(produtos.find((p) => p.id === id)!) });
const camisa = peca(1, 'p-camisa-linho');
const calca = peca(2, 'p-calca-alfaiataria');
const bolsa = peca(3, 'p-bolsa-couro');
const semEstoque = (p: PecaDoLook): PecaDoLook => ({
  ...p,
  product: { ...p.product, variants: p.product.variants.map((v) => ({ ...v, available: 0 })) },
});

/** Toca no número com o painel fechado (primeiro toque, ou depois de fechar). */
const abrir = (s: SelecaoDoLook, p: PecaDoLook) => tocarPeca(s, p, false);
/** Toca no número ou no nome com o painel já aberto. */
const mudar = (s: SelecaoDoLook, p: PecaDoLook) => tocarPeca(s, p, true);

describe('look: peça só consultada não fica incluída', () => {
  it('fechar e tocar em outro número não vai somando o look', () => {
    const s = abrir(abrir(abrir(SELECAO_VAZIA, camisa), calca), bolsa);
    expect(s.emEdicao).toBe(3);
    expect(s.incluidas).toEqual([3]);
  });

  it('com o painel aberto, abrir outra peça também solta a que foi só consultada', () => {
    const s = mudar(mudar(abrir(SELECAO_VAZIA, camisa), calca), bolsa);
    expect(s).toMatchObject({ emEdicao: 3, incluidas: [3] });
  });

  it('peça com tamanho escolhido continua incluída, com o tamanho, e a segunda entra como consultada', () => {
    let s = escolherNaPeca(abrir(SELECAO_VAZIA, camisa), 1, { color: 'Marfim', size: 'M' });
    s = abrir(s, calca);
    expect(s.incluidas).toEqual([1, 2]);
    expect(s.selecoes[1]).toEqual({ color: 'Marfim', size: 'M' });
    expect(abrir(s, bolsa).incluidas).toEqual([1, 3]);
  });

  it('com escolha já feita, mudar o foco no painel aberto não adiciona a peça consultada', () => {
    const s = escolherNaPeca(abrir(SELECAO_VAZIA, camisa), 1, { color: 'Marfim', size: 'M' });
    expect(mudar(s, bolsa)).toMatchObject({ emEdicao: 3, incluidas: [1] });
  });

  it('peça incluída pelo "+" continua depois de fechar e abrir outra, e a consultada sai', () => {
    const s = incluirPeca(abrir(SELECAO_VAZIA, calca), bolsa);
    expect(s.incluidas).toEqual([2, 3]);
    expect(abrir(s, camisa).incluidas).toEqual([3, 1]);
  });

  it('tocar de novo na mesma peça não muda nada, e "+" em peça consultada confirma a inclusão', () => {
    const s = abrir(SELECAO_VAZIA, bolsa);
    expect(abrir(s, bolsa).incluidas).toEqual([3]);
    expect(abrir(incluirPeca(s, bolsa), camisa).incluidas).toEqual([3, 1]);
  });

  it('consultar uma peça esgotada não inclui nada, e a seguinte volta a abrir como escolha ativa', () => {
    const s = mudar(abrir(SELECAO_VAZIA, camisa), semEstoque(bolsa));
    expect(s).toMatchObject({ emEdicao: 3, incluidas: [] });
    expect(mudar(s, camisa).incluidas).toEqual([1]);
  });

  it('pedir a escolha que falta só muda a linha aberta: ninguém sai da seleção', () => {
    const s = incluirPeca(abrir(SELECAO_VAZIA, bolsa), camisa);
    expect(focarPeca(s, camisa).incluidas).toEqual([3, 1]);
  });

  it('peça que foi para a sacola deixa de ser consulta', () => {
    const s = confirmarPecas(abrir(SELECAO_VAZIA, bolsa));
    expect(abrir(s, camisa).incluidas).toEqual([3, 1]);
  });
});
