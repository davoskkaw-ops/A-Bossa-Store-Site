// Lista com filtro, contagem, páginas e estados vazios. Pode dividir a tela com outras: cada uma tem os seus parâmetros e a sua âncora.
import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from '@/app/admin/admin.module.css';
import { enderecoDaLista, semEstas, textoDaContagem, type Escolhas, type ListaFiltrada } from '@/lib/domain/listas';

/** Mesmo desenho de Paginacao. "nome" é o parâmetro da página desta lista; "escolhas" é tudo o que a tela tem escolhido. */
export function PaginasDaLista({ base, ancora, rotulo, nome = 'pagina', escolhas, pagina, paginas }: { base: string; ancora?: string; rotulo: string; nome?: string; escolhas: Escolhas; pagina: number; paginas: number }) {
  if (paginas <= 1) return null;
  const href = (n: number) => enderecoDaLista(base, { ...escolhas, [nome]: String(n) }, ancora);
  return (
    <nav aria-label={rotulo} className={styles.pager}>
      {pagina > 1 ? <Link className="btn btn--small" href={href(pagina - 1)}>Página anterior</Link> : <span />}
      <span aria-current="page">Página {pagina} de {paginas}</span>
      {pagina < paginas ? <Link className="btn btn--small" href={href(pagina + 1)}>Próxima página</Link> : <span />}
    </nav>
  );
}

/** O filtro no endereço. "campos" vêm preenchidos com as escolhas; o primeiro, de texto, ocupa a linha inteira em tela média. */
export function FormDoFiltro({ base, ancora, escolhas, filtros, paginas, rotulo, campos }: { base: string; ancora?: string; escolhas: Escolhas; filtros: string[]; paginas: string[]; rotulo: string; campos: ReactNode }) {
  return (
    // A chave refaz os campos quando o filtro muda por um atalho: sem ela, a lista de opções guardaria a escolha antiga.
    <form key={filtros.map((nome) => escolhas[nome]).join('|')} method="get" action={enderecoDaLista(base, {}, ancora)} role="search" className={styles.toolbar} data-colunas="" aria-label={rotulo}>
      {campos}
      {Object.entries(semEstas(escolhas, ...filtros, ...paginas)).map(([nome, valor]) => (valor ? <input key={nome} type="hidden" name={nome} value={valor} /> : null))}
      <button type="submit" className="btn">Filtrar</button>
    </form>
  );
}

export function ListaComFiltros({
  base,
  ancora,
  lista,
  escolhas,
  filtros,
  nomePagina = 'pagina',
  unidade: [um, varios],
  campos,
  semDados,
  semResultado,
  verTodos,
  classeVazio = styles.vazio,
  children,
}: {
  base: string;
  /** Título da seção: filtrar ou trocar de página volta para ele, e não para o alto da tela. */
  ancora?: string;
  lista: Pick<ListaFiltrada<unknown>, 'total' | 'deTotal' | 'pagina' | 'paginas'>;
  /** Tudo o que a tela tem escolhido, desta lista e das outras. */
  escolhas: Escolhas;
  /** Os parâmetros dos campos desta lista: são eles que "ver todos" limpa. */
  filtros: string[];
  nomePagina?: string;
  unidade: [um: string, varios: string];
  /** Ausente quando o filtro é um só para as listas da tela e já está no alto dela. */
  campos?: ReactNode;
  /** Mostrado quando não há nada para listar, com ou sem filtro. */
  semDados: ReactNode;
  semResultado: string;
  verTodos: string;
  classeVazio?: string;
  children: ReactNode;
}) {
  if (lista.deTotal === 0) return <p className={classeVazio}>{semDados}</p>;
  const outras = semEstas(escolhas, ...filtros, nomePagina);
  return (
    <>
      {campos ? <FormDoFiltro base={base} ancora={ancora} escolhas={escolhas} filtros={filtros} paginas={[nomePagina]} rotulo={`Filtrar ${varios}`} campos={campos} /> : null}
      <p className={styles.contagem} aria-live="polite">{textoDaContagem(lista.total, lista.deTotal, um, varios)}</p>
      {lista.total === 0 ? (
        <p className={classeVazio}>{semResultado} <Link href={enderecoDaLista(base, outras, ancora)}>{verTodos}</Link></p>
      ) : (
        children
      )}
      <PaginasDaLista base={base} ancora={ancora} rotulo={`Páginas de ${varios}`} nome={nomePagina} escolhas={escolhas} pagina={lista.pagina} paginas={lista.paginas} />
    </>
  );
}
