import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { baseMargemCents, margemSimulada, taxasSobrePreco } from '@/lib/domain/finance';
import { computeTotals } from '@/lib/domain/pricing';
import {
  ENQUADRAMENTO_PADRAO,
  enquadramentoDaTela,
  enquadramentoValido,
  pontoNaImagem,
  pontoNoPalco,
  posicaoFotoDe,
  posicaoFotoValida,
  POSICAO_FOTO_PADRAO,
  transformDoEnquadramento,
  varsDoRecorte,
} from '@/lib/domain/framing';
import { restaurarVersaoLook, salvarLook, salvarVitrine } from '@/lib/services/admin-catalog';

// O seed compartilha arrays de módulo. Cada teste parte de uma cópia.
const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const ATOR = 'Gestão demonstração';
const AGORA = new Date('2026-12-23T12:00:00.000Z');

describe('enquadramento e foco da foto (HOM-13, 22.10)', () => {
  it('sem enquadramento, o ponto da imagem fica igual no palco', () => {
    expect(pontoNoPalco({ x: 0.3, y: 0.8 }, ENQUADRAMENTO_PADRAO)).toEqual({ x: 0.3, y: 0.8 });
  });

  it('pontoNaImagem desfaz pontoNoPalco para escala e deslocamento quaisquer', () => {
    const e = { scale: 2.5, offsetX: -0.2, offsetY: 0.35 };
    for (const p of [{ x: 0, y: 0 }, { x: 0.42, y: 0.3 }, { x: 1, y: 1 }]) {
      const ida = pontoNoPalco(p, e);
      const volta = pontoNaImagem(ida, e);
      expect(volta.x).toBeCloseTo(p.x, 10);
      expect(volta.y).toBeCloseTo(p.y, 10);
    }
  });

  it('a escala empurra o ponto a partir do centro da foto', () => {
    const p = pontoNoPalco({ x: 0.5, y: 0.5 }, { scale: 2, offsetX: 0.1, offsetY: 0 });
    expect(p).toEqual({ x: 0.6, y: 0.5 });
  });

  it('aceita só escala de 1 a 3 e deslocamento de -0,5 a 0,5', () => {
    expect(enquadramentoValido({ scale: 1, offsetX: 0, offsetY: 0 })).toBe(true);
    expect(enquadramentoValido({ scale: 3, offsetX: 0.5, offsetY: -0.5 })).toBe(true);
    expect(enquadramentoValido({ scale: 0.9, offsetX: 0, offsetY: 0 })).toBe(false);
    expect(enquadramentoValido({ scale: 3.1, offsetX: 0, offsetY: 0 })).toBe(false);
    expect(enquadramentoValido({ scale: 1, offsetX: 0.6, offsetY: 0 })).toBe(false);
    expect(enquadramentoValido({ scale: Number.NaN, offsetX: 0, offsetY: 0 })).toBe(false);
  });

  it('a tela do celular usa o enquadramento próprio quando existe, senão o do computador', () => {
    const comCelular = { frame: { scale: 1.5, offsetX: 0, offsetY: 0 }, frameMobile: { scale: 2, offsetX: 0.1, offsetY: 0 } };
    expect(enquadramentoDaTela(comCelular, true)).toEqual(comCelular.frameMobile);
    expect(enquadramentoDaTela(comCelular, false)).toEqual(comCelular.frame);
    const semCelular = { frame: { scale: 1.5, offsetX: 0, offsetY: 0 } };
    expect(enquadramentoDaTela(semCelular, true)).toEqual(semCelular.frame);
    expect(enquadramentoDaTela({}, true)).toEqual(ENQUADRAMENTO_PADRAO);
  });

  it('o transform do enquadramento usa deslocamento em porcentagem e escala', () => {
    expect(transformDoEnquadramento({ scale: 2, offsetX: 0.25, offsetY: -0.1 })).toBe('translate(25%, -10%) scale(2)');
  });

  it('foco da foto: valores de 0 a 100 por tela, centro quando não há valor salvo', () => {
    expect(posicaoFotoValida(POSICAO_FOTO_PADRAO)).toBe(true);
    expect(posicaoFotoValida({ desktop: { x: 101, y: 50 }, mobile: { x: 50, y: 50 } })).toBe(false);
    expect(posicaoFotoValida({ desktop: { x: 50, y: 50 }, mobile: { x: Number.NaN, y: 50 } })).toBe(false);
    expect(posicaoFotoDe(undefined)).toEqual(POSICAO_FOTO_PADRAO);
  });

  it('recorte da abertura: 50 deixa a peça no eixo e cada tela leva o seu deslocamento, limitado de 0 a 100', () => {
    expect(varsDoRecorte(POSICAO_FOTO_PADRAO)).toEqual({
      '--x-amplo': 0, '--sobe-amplo': 0, '--desce-amplo': 0, '--x-estreito': 0, '--sobe-estreito': 0, '--desce-estreito': 0,
    });
    expect(varsDoRecorte({ desktop: { x: 0, y: 25 }, mobile: { x: 100, y: 130 } })).toEqual({
      '--x-amplo': -1, '--sobe-amplo': 0.5, '--desce-amplo': 0, '--x-estreito': 1, '--sobe-estreito': 0, '--desce-estreito': 1,
    });
  });
});

describe('vitrine com foco por tela (HOM-13)', () => {
  function itensComFoco(state: StoreState, foco?: { desktop: { x: number; y: number }; mobile: { x: number; y: number } }) {
    return state.hero.map((h, i) => ({
      id: h.id,
      productId: h.productId,
      ordem: i + 1,
      alt: h.alt,
      publicado: true,
      ...(i === 0 && foco ? { enquadramento: foco } : {}),
    }));
  }

  it('grava o foco de cada tela no momento e mantém o último valor quando a entrada não traz foco', () => {
    const state = estadoLimpo();
    const foco = { desktop: { x: 40, y: 20 }, mobile: { x: 60, y: 35 } };
    expect(salvarVitrine(state, itensComFoco(state, foco), ATOR, AGORA).ok).toBe(true);
    expect(state.hero[0].objectPosition).toEqual(foco);

    expect(salvarVitrine(state, itensComFoco(state), ATOR, AGORA).ok).toBe(true);
    expect(state.hero[0].objectPosition).toEqual(foco);
  });

  it('recusa foco fora de 0 a 100% em qualquer tela', () => {
    const state = estadoLimpo();
    const r = salvarVitrine(state, itensComFoco(state, { desktop: { x: 50, y: 50 }, mobile: { x: 120, y: 50 } }), ATOR, AGORA);
    expect(r.ok).toBe(false);
    expect(state.hero[0].objectPosition).toBeUndefined();
  });
});

describe('look: versão móvel e coordenadas por formato (P-34, 22.10)', () => {
  const entradaBase = {
    id: 'look-linho',
    title: 'Linho ao sol',
    alt: 'Modelo de linho',
    hotspots: [
      { n: 1, productId: 'p-camisa-linho', x: 0.4, y: 0.3, mobile: { x: 0.45, y: 0.33 } },
      { n: 2, productId: 'p-calca-alfaiataria', x: 0.5, y: 0.6 },
    ],
  };

  it('não publica sem a confirmação da versão móvel, e o rascunho passa', () => {
    const state = estadoLimpo();
    const semConferencia = salvarLook(state, { ...entradaBase, published: true, versaoMovelConferida: false }, ATOR, AGORA);
    expect(semConferencia.ok).toBe(false);
    expect(semConferencia.ok === false && semConferencia.erro).toContain('versão móvel');
    expect(salvarLook(state, { ...entradaBase, published: false, versaoMovelConferida: false }, ATOR, AGORA).ok).toBe(true);
    expect(salvarLook(state, { ...entradaBase, published: true, versaoMovelConferida: true }, ATOR, AGORA).ok).toBe(true);
    expect(state.looks.find((l) => l.id === 'look-linho')!.mobileChecked).toBe(true);
  });

  it('guarda a posição do número no celular e o enquadramento por tela', () => {
    const state = estadoLimpo();
    const r = salvarLook(state, {
      ...entradaBase,
      published: false,
      enquadramento: { scale: 1.5, offsetX: 0.1, offsetY: 0 },
      enquadramentoMovel: { scale: 2, offsetX: 0, offsetY: -0.2 },
    }, ATOR, AGORA);
    expect(r.ok).toBe(true);
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    expect(look.hotspots[0].mobile).toEqual({ x: 0.45, y: 0.33 });
    expect(look.hotspots[1].mobile).toBeUndefined();
    expect(look.frame).toEqual({ scale: 1.5, offsetX: 0.1, offsetY: 0 });
    expect(look.frameMobile).toEqual({ scale: 2, offsetX: 0, offsetY: -0.2 });
  });

  it('enquadramento do celular null remove o próprio e volta a usar o do computador', () => {
    const state = estadoLimpo();
    salvarLook(state, { ...entradaBase, published: false, enquadramentoMovel: { scale: 2, offsetX: 0, offsetY: 0 } }, ATOR, AGORA);
    expect(state.looks.find((l) => l.id === 'look-linho')!.frameMobile).toBeDefined();
    salvarLook(state, { ...entradaBase, published: false, enquadramentoMovel: null }, ATOR, AGORA);
    expect(state.looks.find((l) => l.id === 'look-linho')!.frameMobile).toBeUndefined();
  });

  it('recusa posição do celular fora da imagem e enquadramento do celular fora do limite', () => {
    const state = estadoLimpo();
    const foraDaImagem = salvarLook(state, {
      ...entradaBase,
      published: false,
      hotspots: [{ n: 1, productId: 'p-camisa-linho', x: 0.4, y: 0.3, mobile: { x: 1.2, y: 0.3 } }],
    }, ATOR, AGORA);
    expect(foraDaImagem.ok).toBe(false);
    const foraDoLimite = salvarLook(state, { ...entradaBase, published: false, enquadramentoMovel: { scale: 4, offsetX: 0, offsetY: 0 } }, ATOR, AGORA);
    expect(foraDoLimite.ok).toBe(false);
  });

  it('restaurar uma versão publicada e conferida devolve o look publicado e conferido (P-34)', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const dados = { id: look.id, title: look.title, alt: look.alt, hotspots: look.hotspots };
    expect(salvarLook(state, { ...dados, published: true, versaoMovelConferida: true }, ATOR, AGORA).ok).toBe(true);
    expect(salvarLook(state, { ...dados, published: false, versaoMovelConferida: false }, ATOR, AGORA).ok).toBe(true);
    expect(state.looks.find((l) => l.id === look.id)!.published).toBe(false);
    const r = restaurarVersaoLook(state, look.id, ATOR, AGORA);
    expect(r.ok).toBe(true);
    const restaurado = state.looks.find((l) => l.id === look.id)!;
    expect(restaurado.published).toBe(true);
    expect(restaurado.mobileChecked).toBe(true);
  });

  it('restaurar uma versão publicada sem conferência móvel a deixa despublicada e avisa na resposta (P-34)', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    // Cenário explícito: o look está publicado, mas sem conferência móvel. Não depende do seed.
    look.published = true;
    look.mobileChecked = false;
    expect(look.published).toBe(true);
    expect(look.mobileChecked).toBeFalsy();
    expect(salvarLook(state, { id: look.id, title: look.title, alt: look.alt, published: false, hotspots: look.hotspots }, ATOR, AGORA).ok).toBe(true);
    const r = restaurarVersaoLook(state, look.id, ATOR, AGORA);
    expect(r.ok).toBe(true);
    expect(r.ok && r.mensagem).toContain('conferência móvel');
    const restaurado = state.looks.find((l) => l.id === look.id)!;
    expect(restaurado.published).toBe(false);
    expect(restaurado.mobileChecked).toBeFalsy();
  });
});

describe('margem da simulação de promoção (P-43)', () => {
  it('desconta as taxas configuradas sobre o total antes de chegar à margem', () => {
    expect(margemSimulada({ totalCents: 10000, custoCents: 4000, feesPercent: 0 })).toBe(6000);
    expect(margemSimulada({ totalCents: 10000, custoCents: 4000, feesPercent: 10 })).toBe(5000);
  });

  it('sem custo informado, a margem fica incompleta (null)', () => {
    expect(margemSimulada({ totalCents: 10000, custoCents: undefined, feesPercent: 10 })).toBeNull();
  });

  it('taxas são arredondadas em centavos inteiros', () => {
    expect(taxasSobrePreco(1999, 10)).toBe(200);
    expect(taxasSobrePreco(0, 15)).toBe(0);
  });

  it('a base da margem é subtotal menos desconto: o frete não entra no lucro', () => {
    const total = computeTotals({
      subtotalCents: 10000,
      shippingCents: 2000,
      method: 'cartao',
      settings: { pixDiscountPercent: 0, discountsAccumulate: false },
      now: AGORA,
    });
    expect(total.totalCents).toBe(12000);
    const base = baseMargemCents({ subtotalCents: total.subtotalCents, descontoCents: total.discountCents });
    expect(base).toBe(10000);
    expect(margemSimulada({ totalCents: base, custoCents: 4000, feesPercent: 0 })).toBe(6000);
  });

  it('com Pix, o desconto sai da base e as taxas incidem sobre a base, sem frete', () => {
    const total = computeTotals({
      subtotalCents: 10000,
      shippingCents: 2000,
      method: 'pix',
      settings: { pixDiscountPercent: 10, discountsAccumulate: false },
      now: AGORA,
    });
    expect(total.totalCents).toBe(11000);
    const base = baseMargemCents({ subtotalCents: total.subtotalCents, descontoCents: total.discountCents });
    expect(base).toBe(9000);
    expect(margemSimulada({ totalCents: base, custoCents: 4000, feesPercent: 10 })).toBe(4100);
  });
});
