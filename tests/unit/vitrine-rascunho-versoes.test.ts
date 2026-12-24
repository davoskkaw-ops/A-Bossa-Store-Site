// Rascunho, publicação, histórico e restauração da abertura e dos looks (prompt, seção 15; guia, páginas 16 e 17).
import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { arquivarProduto, restaurarVersaoLook, restaurarVersaoProduto, salvarLook, ultimaReposicao } from '@/lib/services/admin-catalog';

const estadoLimpo = (): StoreState => structuredClone(createSeedState());
const ATOR = 'Gestão demonstração';
const em = (minuto: number) => new Date(Date.UTC(2026, 11, 23, 12, minuto));

describe('reposição dos formulários depois de restaurar (A4-05)', () => {
  it('a marca do look muda ao restaurar e não muda ao salvar', () => {
    const state = estadoLimpo();
    const look = state.looks.find((l) => l.id === 'look-linho')!;
    const entrada = { id: look.id, title: 'Peça restaurada', alt: look.alt, published: false, hotspots: look.hotspots };
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe('');
    salvarLook(state, entrada, ATOR, em(1));
    expect(ultimaReposicao(state, `Look ${look.id}:`)).toBe('');
    restaurarVersaoLook(state, look.id, ATOR, em(2));
    const primeira = ultimaReposicao(state, `Look ${look.id}:`);
    expect(primeira).toBe(em(2).toISOString());
    expect(ultimaReposicao(state, 'Look look-vestido:')).toBe('');
    salvarLook(state, entrada, ATOR, em(3));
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
