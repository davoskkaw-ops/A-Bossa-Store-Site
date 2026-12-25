import { describe, expect, it } from 'vitest';
import { comVolta, enderecoDaLista, enderecoDeVolta, opcaoDoFiltro, temEscolha, textoDaContagem, textoDoFiltro } from '@/lib/domain/listas';

describe('filtros no endereço', () => {
  it('lê texto e opção sem confiar no que veio', () => {
    expect(textoDoFiltro('  camisa ')).toBe('camisa');
    expect(textoDoFiltro(['a', 'b'])).toBe('a');
    expect(textoDoFiltro(undefined)).toBe('');
    expect(textoDoFiltro('x'.repeat(200))).toHaveLength(80);
    expect(opcaoDoFiltro('alta', ['alta', 'media'] as const)).toBe('alta');
    expect(opcaoDoFiltro('qualquer', ['alta', 'media'] as const)).toBe('');
  });

  it('o endereço leva só o que foi escolhido, com a âncora da seção', () => {
    expect(enderecoDaLista('/admin/financeiro', { tipo: 'saida', periodo: '', pagina: undefined }, 'lancamentos-titulo')).toBe('/admin/financeiro?tipo=saida#lancamentos-titulo');
    expect(enderecoDaLista('/admin/financeiro')).toBe('/admin/financeiro');
    expect(temEscolha({ q: '', tipo: undefined })).toBe(false);
    expect(temEscolha({ q: 'a' })).toBe(true);
  });

  it('a contagem diz quantas de quantas só quando há filtro', () => {
    expect(textoDaContagem(27, 27, 'lançamento', 'lançamentos')).toBe('27 lançamentos');
    expect(textoDaContagem(1, 1, 'lançamento', 'lançamentos')).toBe('1 lançamento');
    expect(textoDaContagem(3, 27, 'lançamento', 'lançamentos')).toBe('3 de 27 lançamentos');
    expect(textoDaContagem(0, 27, 'lançamento', 'lançamentos')).toBe('0 de 27 lançamentos');
  });
});

describe('voltar da ficha para a lista', () => {
  it('ida e volta guardam filtro e página', () => {
    const ficha = comVolta('/admin/produtos/p-1', { q: 'linho & seda', status: '', pagina: '3' });
    const volta = new URL(ficha, 'http://x').searchParams.get('volta')!;
    expect(enderecoDeVolta('/admin/produtos', volta)).toBe('/admin/produtos?q=linho+%26+seda&pagina=3');
    expect(comVolta('/admin/produtos/p-1', { q: '' })).toBe('/admin/produtos/p-1');
    expect(comVolta('/estudio/aprovacoes/j?versao=v', { pagina: '2' })).toBe('/estudio/aprovacoes/j?versao=v&volta=pagina%3D2');
  });

  it('nunca sai da lista, seja qual for o valor', () => {
    for (const ruim of ['//fora.com', 'https://fora.com', '/\\fora.com', '/admin/configuracoes', 'javascript:alert(1)', '../configuracoes', '\t//fora.com', '#//fora.com', '@fora.com']) {
      expect(enderecoDeVolta('/admin/produtos', ruim)).toBe('/admin/produtos');
    }
    expect(enderecoDeVolta('/admin/produtos', undefined)).toBe('/admin/produtos');
    expect(enderecoDeVolta('/admin/produtos', 'q=//fora.com')).toBe('/admin/produtos?q=%2F%2Ffora.com');
  });
});
