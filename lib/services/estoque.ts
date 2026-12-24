// Lista do estoque no painel: uma linha por variação, com busca, situação e páginas.
import type { ProductStatus, StoreState } from '@/lib/data/types';
import { normalizeText } from '@/lib/domain/catalog';
import { srcPrincipal } from '@/lib/domain/fotos';
import { paginar, type Pagina } from '@/lib/domain/paginacao';
import { availableOf } from '@/lib/domain/stock';
import { estoqueVendido } from '@/lib/services/admin-catalog';

export type FiltroEstoque = 'todas' | 'baixo' | 'esgotado';

export interface LinhaEstoque {
  produto: string;
  src?: string;
  status: ProductStatus;
  sku: string;
  opcoes: string;
  fisico: number;
  reservado: number;
  disponivel: number;
  vendido: number;
  baixo: boolean;
  esgotado: boolean;
}

export interface FiltrosEstoque {
  /** Nome do produto, opções ou código da variação. */
  q?: string;
  filtro?: FiltroEstoque;
  pagina?: number;
  porPagina?: number;
}

/** As contagens de cada situação consideram a busca, para o número do filtro bater com a lista que ele abre. */
export function filtrarEstoque(state: StoreState, f: FiltrosEstoque = {}): Pagina<LinhaEstoque> & { contagens: Record<FiltroEstoque, number> } {
  const termo = normalizeText(f.q ?? '');
  const encontradas = state.products.flatMap((p) =>
    p.variants.flatMap((v) => {
      const opcoes = [v.color, v.size, v.volume].filter(Boolean).join(', ');
      if (termo && !normalizeText(`${p.name} ${opcoes} ${v.sku}`).includes(termo)) return [];
      const disponivel = availableOf(v);
      // Rascunho e arquivado não estão à venda: não pedem reposição.
      const aVenda = p.status === 'publicado';
      return [{
        produto: p.name,
        src: srcPrincipal(p.images, v.color),
        status: p.status,
        sku: v.sku,
        opcoes,
        fisico: v.stock,
        reservado: v.reserved,
        disponivel,
        baixo: aVenda && disponivel <= (v.minStock ?? state.settings.lowStockThreshold),
        esgotado: aVenda && disponivel <= 0,
      }];
    }),
  );
  const listas = { todas: encontradas, baixo: encontradas.filter((l) => l.baixo), esgotado: encontradas.filter((l) => l.esgotado) };
  const pag = paginar(listas[f.filtro ?? 'todas'], f.pagina, f.porPagina ?? 10);
  return {
    ...pag,
    itens: pag.itens.map((l) => ({ ...l, vendido: estoqueVendido(state, l.sku) })),
    contagens: { todas: listas.todas.length, baixo: listas.baixo.length, esgotado: listas.esgotado.length },
  };
}
