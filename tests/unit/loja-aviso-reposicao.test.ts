import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { esgotamento, toProductView } from '@/components/store/product-options';
import { avisosPedidosPor, pedirAvisoReposicao } from '@/lib/services/reposicao';

// O seed compartilha arrays de módulo. Cada teste parte de uma cópia.
const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const AGORA = new Date('2026-12-23T12:00:00.000Z');
const GG = { productId: 'p-camisa-linho', sku: 'CAM-LIN-MAR-GG', email: 'ana@exemplo.com', autorizado: true };

function zerar(s: StoreState, ...skus: string[]) {
  for (const v of s.products.flatMap((p) => p.variants)) if (skus.includes(v.sku)) v.stock = v.reserved;
}

describe('aviso de reposição autorizado', () => {
  it('guarda peça, variação, e-mail, autorização e data', () => {
    const s = estadoLimpo();
    expect(pedirAvisoReposicao(s, { ...GG, email: ' Ana@Exemplo.com ', userId: 'u-ana' }, AGORA)).toEqual({ ok: true, email: 'ana@exemplo.com' });
    expect(s.restockRequests).toHaveLength(1);
    expect(s.restockRequests![0]).toMatchObject({
      productId: 'p-camisa-linho',
      variantId: 'CAM-LIN-MAR-GG',
      email: 'ana@exemplo.com',
      userId: 'u-ana',
      createdAt: AGORA.toISOString(),
    });
    expect(s.restockRequests![0].authorization).toMatch(/autorizo/i);
  });

  it('funciona em estado antigo, sem o campo', () => {
    const s = estadoLimpo();
    delete s.restockRequests;
    expect(pedirAvisoReposicao(s, GG, AGORA).ok).toBe(true);
    expect(s.restockRequests).toHaveLength(1);
  });

  it('sem autorização ou com e-mail inválido, nada é guardado', () => {
    const s = estadoLimpo();
    expect(pedirAvisoReposicao(s, { ...GG, autorizado: false }, AGORA)).toMatchObject({ ok: false, campo: 'autorizacao' });
    expect(pedirAvisoReposicao(s, { ...GG, email: 'ana@' }, AGORA)).toMatchObject({ ok: false, campo: 'email' });
    expect(pedirAvisoReposicao(s, { ...GG, email: `${'a'.repeat(300)}@exemplo.com` }, AGORA)).toMatchObject({ ok: false, campo: 'email' });
    expect(s.restockRequests ?? []).toHaveLength(0);
  });

  it('o mesmo e-mail não repete a mesma variação, mas pode pedir outra', () => {
    const s = estadoLimpo();
    zerar(s, 'CAM-LIN-ARE-M');
    pedirAvisoReposicao(s, GG, AGORA);
    expect(pedirAvisoReposicao(s, { ...GG, email: 'ANA@exemplo.com' }, AGORA).ok).toBe(true);
    expect(s.restockRequests).toHaveLength(1);
    pedirAvisoReposicao(s, { ...GG, sku: 'CAM-LIN-ARE-M' }, AGORA);
    pedirAvisoReposicao(s, { ...GG, email: 'lucas@exemplo.com' }, AGORA);
    expect(s.restockRequests).toHaveLength(3);
  });

  it('recusa peça fora da vitrine, variação de outra peça e opção com estoque', () => {
    const s = estadoLimpo();
    expect(pedirAvisoReposicao(s, { ...GG, sku: 'CAM-LIN-MAR-M' }, AGORA)).toMatchObject({ ok: false, campo: 'opcao' });
    expect(pedirAvisoReposicao(s, { ...GG, sku: 'BLU-SED-MAR-P' }, AGORA).ok).toBe(false);
    s.products.find((p) => p.id === GG.productId)!.status = 'rascunho';
    expect(pedirAvisoReposicao(s, GG, AGORA).ok).toBe(false);
    expect(s.restockRequests ?? []).toHaveLength(0);
  });

  it('lista só as variações pedidas pelo e-mail naquela peça', () => {
    const s = estadoLimpo();
    pedirAvisoReposicao(s, GG, AGORA);
    expect(avisosPedidosPor(s, 'Ana@exemplo.com', GG.productId)).toEqual(['CAM-LIN-MAR-GG']);
    expect(avisosPedidosPor(s, 'outra@exemplo.com', GG.productId)).toEqual([]);
    expect(avisosPedidosPor(s, GG.email, 'p-blusa-seda')).toEqual([]);
  });
});

describe('o que está esgotado na escolha atual', () => {
  const ver = (s: StoreState, id: string) => toProductView(s.products.find((p) => p.id === id)!);

  it('separa a peça inteira, a cor e a opção', () => {
    const s = estadoLimpo();
    zerar(s, 'CAM-LIN-ARE-P', 'CAM-LIN-ARE-M', 'CAM-LIN-ARE-G', 'BLU-SED-MAR-P', 'BLU-SED-MAR-M');
    const camisa = ver(s, 'p-camisa-linho');
    expect(esgotamento(camisa, { color: 'Marfim' })).toBeNull();
    expect(esgotamento(camisa, { color: 'Marfim', size: 'M' })).toBeNull();
    expect(esgotamento(camisa, { color: 'Marfim', size: 'GG' })).toBe('opcao');
    expect(esgotamento(camisa, { color: 'Areia' })).toBe('cor');
    expect(esgotamento(ver(s, 'p-blusa-seda'), { color: 'Marfim' })).toBe('peca');
  });
});
