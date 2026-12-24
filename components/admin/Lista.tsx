// Filtro e páginas de uma lista que pode dividir a tela com outras: cada uma tem os seus parâmetros e a sua âncora.
import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from '@/app/admin/admin.module.css';
import { enderecoDaLista, type Escolhas } from '@/lib/domain/listas';

/** Formulário GET. "manter" leva junto o que foi escolhido nas outras listas da mesma tela. */
export function FiltrosDaLista({ base, ancora, rotulo, manter = {}, children }: { base: string; ancora?: string; rotulo: string; manter?: Escolhas; children: ReactNode }) {
  return (
    <form method="get" action={enderecoDaLista(base, {}, ancora)} role="search" className={styles.toolbar} data-colunas="" aria-label={rotulo}>
      {children}
      {Object.entries(manter).map(([nome, valor]) => (valor ? <input key={nome} type="hidden" name={nome} value={valor} /> : null))}
      <button type="submit" className="btn">Filtrar</button>
    </form>
  );
}

/** Mesmo desenho de Paginacao. "nome" é o parâmetro da página desta lista; "escolhas" é tudo o que a tela tem escolhido. */
export function PaginasDaLista({ base, ancora, rotulo, nome = 'pagina', escolhas, pagina, paginas }: { base: string; ancora?: string; rotulo: string; nome?: string; escolhas: Escolhas; pagina: number; paginas: number }) {
  if (paginas <= 1) return null;
  const href = (n: number) => enderecoDaLista(base, { ...escolhas, [nome]: n > 1 ? String(n) : undefined }, ancora);
  return (
    <nav aria-label={rotulo} className={styles.pager}>
      {pagina > 1 ? <Link className="btn btn--small" href={href(pagina - 1)}>Página anterior</Link> : <span />}
      <span aria-current="page">Página {pagina} de {paginas}</span>
      {pagina < paginas ? <Link className="btn btn--small" href={href(pagina + 1)}>Próxima página</Link> : <span />}
    </nav>
  );
}
