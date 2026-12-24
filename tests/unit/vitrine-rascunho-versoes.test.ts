// Rascunho, publicação, histórico e restauração da abertura e dos looks (prompt, seção 15; guia, páginas 16 e 17).
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { pendenciasDaAbertura, recorteDaPeca } from '@/lib/domain/abertura';
import { FOTOS } from '@/lib/fotos.gen';
import {
  arquivarProduto,
  avisosLook,
  descartarRascunhoLook,
  descartarRascunhoVitrine,
  excluirRascunho,
  historicoDe,
  publicarLook,
  publicarVitrine,
  restaurarVersaoLook,
  restaurarVersaoProduto,
  restaurarVersaoVitrine,
  salvarLook,
  salvarVitrine,
  tirarLookDaLoja,
  ultimaReposicao,
  type MomentoInput,
} from '@/lib/services/admin-catalog';

const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const ATOR = 'Gestão demonstração';
const em = (minuto: number) => new Date(Date.UTC(2026, 11, 23, 12, minuto));

/** Os quatro destaques como o editor envia, com as mudanças de cada posição. */
const itens = (state: StoreState, mudancas: Record<number, Partial<MomentoInput>> = {}): MomentoInput[] =>
  state.hero.map((h, i) => ({ id: h.id, productId: h.productId, ordem: i + 1, alt: h.alt, ...mudancas[i] }));

describe('reposição dos formulários depois de restaurar (A4-05)', () => {
  it('a marca do look muda ao restaurar e não muda ao salvar', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const entrada = { id: look.id, title: 'Peça restaurada', alt: look.alt, versaoMovelConferida: true, hotspots: look.hotspots };
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe('');
    publicarLook(state, entrada, ATOR, em(1));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe('');
    restaurarVersaoLook(state, look.id, ATOR, em(2));
    const primeira = ultimaReposicao(state, `Look ${look.id}:`);
    expect(primeira).toBe(em(2).toISOString());
    expect(ultimaReposicao(state, 'Look look-vestido:')).toBe('');
    publicarLook(state, entrada, ATOR, em(3));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe(primeira);
    restaurarVersaoLook(state, look.id, ATOR, em(4));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe(em(4).toISOString());
  });

  it('no produto, restaurar e arquivar também repõem o formulário', () => {
    const state = estadoLimpo();
    const prefixo = 'Produto p-camisa-linho:';
    arquivarProduto(state, 'p-camisa-linho', ATOR, em(1));
    expect(ultimaReposicao(state, prefixo)).toBe(em(1).toISOString());
    state.audit.push({ at: em(2).toISOString(), actor: ATOR, area: 'produtos', text: `${prefixo} editado (Camisa). ##v=${JSON.stringify(state.products[0])}` });
    expect(ultimaReposicao(state, prefixo)).toBe(em(1).toISOString());
    expect(restaurarVersaoProduto(state, 'p-camisa-linho', ATOR, em(3)).ok).toBe(true);
    expect(ultimaReposicao(state, prefixo)).toBe(em(3).toISOString());
  });
});

describe('abertura só com foto recortada (A4-07)', () => {
  it('recusa peça sem foto recortada e deixa a abertura como estava', () => {
    const state = estadoLimpo();
    const antes = structuredClone(state.hero);
    const r = publicarVitrine(state, itens(state, { 0: { productId: 'p-vestido-midi' } }), ATOR, em(1));
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.erro).toContain('Vestido midi não tem foto recortada');
    expect(state.hero).toEqual(antes);
  });

  it('usa o recorte preparado para a peça e, sem ele, o do cadastro com a altura da categoria', () => {
    const state = estadoLimpo();
    const peca = (id: string) => state.products.find((p) => p.id === id)!;
    expect(recorteDaPeca(state, peca('p-relogio-aco'))).toEqual({ src: '/fotos/relogio-aco/recorte', escala: 0.86, fundeBase: true });
    expect(recorteDaPeca(state, peca('p-perfume-marfim'))).toEqual({ src: '/fotos/perfume-marfim-floral/recorte', escala: 0.62 });
    expect(recorteDaPeca(state, peca('p-vestido-midi'))).toBeUndefined();
  });

  it('todo recorte usado na abertura tem transparência real', () => {
    const state = estadoLimpo();
    for (const p of state.products) {
      const recorte = recorteDaPeca(state, p);
      if (recorte) expect(FOTOS[recorte.src]?.alfa, recorte.src).toBe(true);
    }
  });
});

describe('restaurar um look devolve o enquadramento (A4-EXTRA1)', () => {
  it('volta o enquadramento do computador e o do celular', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const entrada = { id: look.id, title: look.title, alt: look.alt, versaoMovelConferida: true, hotspots: look.hotspots };
    publicarLook(state, {
      ...entrada,
      enquadramento: { scale: 1.5, offsetX: 0.1, offsetY: 0 },
      enquadramentoMovel: { scale: 2, offsetX: 0, offsetY: 0 },
    }, ATOR, em(1));
    restaurarVersaoLook(state, look.id, ATOR, em(2));
    const atual = () => state.looks.find((l) => l.id === look.id)!;
    expect(atual().frame).toBeUndefined();
    expect(atual().frameMobile).toBeUndefined();
    restaurarVersaoLook(state, look.id, ATOR, em(3));
    expect(atual().frame).toEqual({ scale: 1.5, offsetX: 0.1, offsetY: 0 });
    expect(atual().frameMobile).toEqual({ scale: 2, offsetX: 0, offsetY: 0 });
  });
});

describe('abertura: rascunho, publicação, histórico e restauração (A4-06)', () => {
  const pecas = (state: StoreState) => state.hero.map((h) => h.productId);

  it('salvar guarda o rascunho sem mudar a loja, e descartar volta à versão publicada', () => {
    const state = estadoLimpo();
    const antes = structuredClone(state.hero);
    expect(salvarVitrine(state, itens(state, { 2: { productId: 'p-perfume-marfim' } }), ATOR, em(1)).ok).toBe(true);
    expect(state.hero).toEqual(antes);
    expect(state.heroDraft?.[2].productId).toBe('p-perfume-marfim');
    expect(descartarRascunhoVitrine(state, ATOR, em(2)).ok).toBe(true);
    expect(state.heroDraft).toBeUndefined();
    expect(ultimaReposicao(state, 'Vitrine:')).toBe(em(2).toISOString());
  });

  it('publicar leva à loja, e restaurar devolve a versão anterior inteira e descarta o rascunho', () => {
    const state = estadoLimpo();
    const antes = structuredClone(state.hero);
    const nova = itens(state, {
      0: { enquadramento: { desktop: { x: 60, y: 50 }, mobile: { x: 40, y: 50 } } },
      1: { productId: 'p-camisa-linho', alt: 'Camisa de linho' },
    });
    expect(publicarVitrine(state, nova, ATOR, em(1)).ok).toBe(true);
    expect(pecas(state)[1]).toBe('p-camisa-linho');
    salvarVitrine(state, itens(state, { 3: { alt: 'Outro texto' } }), ATOR, em(2));
    expect(restaurarVersaoVitrine(state, ATOR, em(3)).ok).toBe(true);
    // O relógio volta com recorte próprio, escala e base dissolvida (A4-EXTRA2).
    expect(state.hero).toEqual(antes);
    expect(state.hero[1]).toMatchObject({ src: '/fotos/relogio-aco/recorte', escala: 0.86, fundeBase: true });
    expect(state.heroDraft).toBeUndefined();
    const historico = historicoDe(state, 'Vitrine:').map((h) => h.text);
    expect(historico[0]).toBe('versão anterior restaurada (Blazer de linho, Relógio de aço, Perfume café amadeirado, Bolsa de couro).');
    expect(historico[1]).toContain('rascunho da abertura salvo');
    expect(historico[2]).toContain('abertura publicada');
    expect(historico.join()).not.toContain('##v=');
  });

  it('só publica com quatro destaques diferentes, publicados e com recorte, e diz o que falta', () => {
    const state = estadoLimpo();
    const antes = structuredClone(state.hero);
    state.products.find((p) => p.id === 'p-bolsa-couro')!.status = 'arquivado';
    const r = publicarVitrine(state, itens(state, { 1: { productId: 'p-blazer-linho' }, 2: { productId: 'p-vestido-midi' } }), ATOR, em(1));
    expect(r.ok).toBe(false);
    const erro = r.ok ? '' : r.erro;
    expect(erro).toContain('Destaque 2: Blazer de linho já está em outro destaque.');
    expect(erro).toContain('Destaque 3: Vestido midi não tem foto recortada');
    expect(erro).toContain('Destaque 4: Bolsa de couro não está publicada na loja.');
    expect(state.hero).toEqual(antes);
    expect(pendenciasDaAbertura(state.hero.slice(0, 3), [])[0]).toBe('A abertura tem 4 destaques, e aqui há 3.');
  });

  it('publicar sem mudança não cria versão: a anterior continua ao alcance da restauração', () => {
    const state = estadoLimpo();
    publicarVitrine(state, itens(state, { 1: { productId: 'p-camisa-linho' } }), ATOR, em(1));
    const registros = state.audit.length;
    const r = publicarVitrine(state, itens(state), ATOR, em(2));
    expect(r.ok && r.mensagem).toContain('Nada mudou');
    expect(state.audit).toHaveLength(registros);
    restaurarVersaoVitrine(state, ATOR, em(3));
    expect(pecas(state)[1]).toBe('p-relogio-aco');
  });

  it('versão anterior que não pode mais ir à loja volta como rascunho', () => {
    const state = estadoLimpo();
    publicarVitrine(state, itens(state, { 3: { productId: 'p-perfume-marfim' } }), ATOR, em(1));
    state.products.find((p) => p.id === 'p-bolsa-couro')!.status = 'arquivado';
    const r = restaurarVersaoVitrine(state, ATOR, em(2));
    expect(r.ok && r.mensagem).toContain('Bolsa de couro não está publicada');
    expect(pecas(state)[3]).toBe('p-perfume-marfim');
    expect(state.heroDraft?.[3].productId).toBe('p-bolsa-couro');
    expect(ultimaReposicao(state, 'Vitrine:')).toBe(em(2).toISOString());
  });

  it('peça usada só no rascunho da abertura não pode ser apagada', () => {
    const state = estadoLimpo();
    salvarVitrine(state, itens(state, { 0: { productId: 'p-calca-chino' } }), ATOR, em(1));
    expect(excluirRascunho(state, 'p-calca-chino', ATOR, em(2)).ok).toBe(false);
  });
});

describe('trocar a peça de um destaque não perde o recorte dela (A4-EXTRA2)', () => {
  it('depois de outras publicações, a peça volta a ser escolhida com recorte, escala e base', () => {
    const state = estadoLimpo();
    const relogio = state.hero[1];
    publicarVitrine(state, itens(state, { 1: { productId: 'p-camisa-linho' } }), ATOR, em(1));
    publicarVitrine(state, itens(state, { 1: { productId: 'p-perfume-marfim' } }), ATOR, em(2));
    expect(publicarVitrine(state, itens(state, { 1: { productId: 'p-relogio-aco', alt: relogio.alt } }), ATOR, em(3)).ok).toBe(true);
    expect(state.hero[1]).toEqual(relogio);
  });
});

describe('looks: rascunho separado da versão publicada (A4-06)', () => {
  const linho = (state: StoreState) => state.looks.find((l) => l.id === 'look-linho')!;
  const entrada = (state: StoreState, x: number) => {
    const { id, title, alt, hotspots } = linho(state);
    return { id, title, alt, versaoMovelConferida: true, hotspots: hotspots.map((h) => (h.n === 2 ? { ...h, x } : h)) };
  };

  it('salvar um look publicado guarda rascunho; a loja só muda ao publicar', () => {
    const state = estadoLimpo();
    expect(salvarLook(state, entrada(state, 0.8), ATOR, em(1)).ok).toBe(true);
    expect(linho(state).hotspots[1].x).toBe(0.266);
    expect(linho(state).published).toBe(true);
    expect(linho(state).draft?.hotspots[1].x).toBe(0.8);
    expect(linho(state).draft?.hotspots[1].thumb).toBe('/fotos/looks/linho-2');
    expect(publicarLook(state, entrada(state, 0.8), ATOR, em(2)).ok).toBe(true);
    expect(linho(state).hotspots[1].x).toBe(0.8);
    expect(linho(state).draft).toBeUndefined();
  });

  it('descartar o rascunho deixa o look como está na loja', () => {
    const state = estadoLimpo();
    const antes = structuredClone(linho(state));
    salvarLook(state, entrada(state, 0.8), ATOR, em(1));
    expect(descartarRascunhoLook(state, 'look-linho', ATOR, em(2)).ok).toBe(true);
    expect(linho(state)).toEqual(antes);
    expect(ultimaReposicao(state, 'Look look-linho:')).toBe(em(2).toISOString());
  });

  it('restaurar devolve à loja a versão publicada antes e descarta o rascunho pendente', () => {
    const state = estadoLimpo();
    publicarLook(state, entrada(state, 0.8), ATOR, em(1));
    salvarLook(state, entrada(state, 0.9), ATOR, em(2));
    const r = restaurarVersaoLook(state, 'look-linho', ATOR, em(3));
    expect(r.ok && r.mensagem).toBe('Versão anterior restaurada e publicada na loja.');
    expect(linho(state)).toMatchObject({ published: true, mobileChecked: true });
    expect(linho(state).hotspots[1].x).toBe(0.266);
    expect(linho(state).draft).toBeUndefined();
  });

  it('versão anterior com vínculo inativo volta como rascunho, sem tirar da loja o look atual', () => {
    const state = estadoLimpo();
    const semBolsa = entrada(state, 0.8);
    publicarLook(state, { ...semBolsa, hotspots: semBolsa.hotspots.slice(0, 2) }, ATOR, em(1));
    state.products.find((p) => p.id === 'p-bolsa-couro')!.status = 'arquivado';
    const r = restaurarVersaoLook(state, 'look-linho', ATOR, em(2));
    expect(r.ok && r.mensagem).toContain('Bolsa de couro não está publicado');
    expect(linho(state)).toMatchObject({ published: true });
    expect(linho(state).hotspots).toHaveLength(2);
    expect(linho(state).draft?.hotspots).toHaveLength(3);
  });

  it('tirar da loja guarda o rascunho pendente como conteúdo, e publicar sem mudança não cria versão', () => {
    const state = estadoLimpo();
    const registros = state.audit.length;
    const r = publicarLook(state, entrada(state, 0.266), ATOR, em(1));
    expect(r.ok && r.mensagem).toContain('Nada mudou');
    expect(state.audit).toHaveLength(registros);
    salvarLook(state, entrada(state, 0.8), ATOR, em(2));
    expect(tirarLookDaLoja(state, 'look-linho', ATOR, em(3)).ok).toBe(true);
    expect(linho(state)).toMatchObject({ published: false });
    expect(linho(state).hotspots[1].x).toBe(0.8);
    expect(linho(state).draft).toBeUndefined();
  });
});

describe('cor da peça em cada número do look (A4-08)', () => {
  const linho = (state: StoreState) => state.looks.find((l) => l.id === 'look-linho')!;
  const comCor = (state: StoreState, color?: string) => {
    const { id, title, alt, hotspots } = linho(state);
    return { id, title, alt, versaoMovelConferida: true, hotspots: hotspots.map((h) => (h.n === 1 ? { ...h, color } : h)) };
  };

  it('a cor é opcional e vai à loja na publicação', () => {
    const state = estadoLimpo();
    expect(publicarLook(state, comCor(state, 'Café'), ATOR, em(1)).ok).toBe(true);
    expect(linho(state).hotspots[0].color).toBe('Café');
    expect(publicarLook(state, comCor(state), ATOR, em(2)).ok).toBe(true);
    expect(linho(state).hotspots[0].color).toBeUndefined();
    restaurarVersaoLook(state, 'look-linho', ATOR, em(3));
    expect(linho(state).hotspots[0].color).toBe('Café');
  });

  it('o servidor recusa cor que a peça não tem', () => {
    const state = estadoLimpo();
    const r = salvarLook(state, comCor(state, 'Verde'), ATOR, em(1));
    expect(r.ok === false && r.erros?.['hotspots.0.color']).toBe('Escolha uma cor de Camisa de linho.');
    expect(linho(state).draft).toBeUndefined();
  });

  it('cor que sai do catálogo vira aviso, não prende o rascunho e impede a publicação', () => {
    const state = estadoLimpo();
    publicarLook(state, comCor(state, 'Café'), ATOR, em(1));
    const camisa = state.products.find((p) => p.id === 'p-camisa-linho')!;
    camisa.variants = camisa.variants.filter((v) => v.color !== 'Café');
    const aviso = 'Número 1: a cor Café não existe mais em Camisa de linho. Escolha outra cor.';
    expect(avisosLook(linho(state).hotspots, state.products)).toEqual([aviso]);
    expect(salvarLook(state, comCor(state, 'Café'), ATOR, em(2)).ok).toBe(true);
    const r = publicarLook(state, comCor(state, 'Café'), ATOR, em(3));
    expect(r.ok === false && r.erro).toContain(aviso);
    expect(publicarLook(state, comCor(state, 'Areia'), ATOR, em(4)).ok).toBe(true);
  });
});
