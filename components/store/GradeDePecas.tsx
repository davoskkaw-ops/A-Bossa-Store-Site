// Grade de peças: o mesmo quadro no catálogo, na busca, nos favoritos e nas sugestões da página da peça.
// Duas colunas no celular, três em larguras intermediárias e quatro no computador; sem marcadores nem recuo.
// Uso: <GradeDePecas>{pecas.map((p) => <ProductCard key={p.id} product={p} />)}</GradeDePecas>
import type { ReactNode } from 'react';
import styles from './catalogo.module.css';

export interface GradeDePecasProps {
  children: ReactNode;
  /** Nome acessível da lista, quando não houver título visível logo acima. */
  rotulo?: string;
  className?: string;
}

export function GradeDePecas({ children, rotulo, className }: GradeDePecasProps) {
  return (
    <ul className={[styles.grade, className].filter(Boolean).join(' ')} role="list" aria-label={rotulo}>
      {children}
    </ul>
  );
}
