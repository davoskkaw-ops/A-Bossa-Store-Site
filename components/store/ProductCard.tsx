// Cartão de produto: a peça em repouso no quadro 2 por 3, nome e preço sempre visíveis logo abaixo.
// No cursor ou no foco, revela a foto no corpo (quando houver). O desenho do cartão fica em CartaoPeca.
import type { Product } from '@/lib/data/types';
import { availableCount } from '@/lib/domain/catalog';
import { CartaoPeca } from './CartaoPeca';
import { fotosDoCartao } from './fotos-cartao';

export interface ProductCardProps {
  product: Product;
  /** Cor filtrada no catálogo: o cartão mostra a foto dessa cor, quando a peça tiver. */
  cor?: string;
  /** Primeira fileira da tela: as fotos carregam com prioridade. */
  prioridade?: boolean;
  /** Nível do título do nome (padrão 3; 2 quando a grade vem logo abaixo do título da página). */
  nivel?: 2 | 3;
}

export function ProductCard({ product: p, cor, prioridade, nivel }: ProductCardProps) {
  return (
    <CartaoPeca
      href={`/produto/${p.slug}`}
      nome={p.name}
      precoCents={p.priceCents}
      fotos={fotosDoCartao(p.images, p.name, cor)}
      esgotado={availableCount(p) === 0}
      prioridade={prioridade}
      nivel={nivel}
    />
  );
}
