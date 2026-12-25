// Página da busca.
// Com termo ou filtro (/busca?q=linho, /busca?categoria=camisa, /busca?marca=Bossa): a mesma página de
// catálogo das outras listas, com título, contagem, ordenação, filtros e a grade de peças (prompt, seção 10).
// Sem nada: o campo de busca, as categorias e as novidades, para a página nunca ser um beco sem saída.
import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchIcon } from '@/components/site/Icons';
import { atalhoDaCategoria, atalhoDoTermo, atalhosDeSecao, atalhosProximos, type Atalho } from '@/components/site/busca-atalhos';
import s from '@/components/site/busca.module.css';
import { CatalogPage } from '@/components/store/CatalogPage';
import { GradeDePecas } from '@/components/store/GradeDePecas';
import { ProductCard } from '@/components/store/ProductCard';
import { activeFilterCount, catalogOptions, readCatalogQuery, type CatalogQuery } from '@/components/store/catalog-params';
import { loadPublishedProducts } from '@/components/store/data';
import { categoryLabel } from '@/components/store/labels';
import { correcaoDaBusca, filterCatalog } from '@/lib/domain/catalog';

export const metadata: Metadata = {
  title: 'Busca',
  description: 'Busque peças, marcas e categorias na Bossa.',
  robots: { index: false, follow: true },
};

/** Título da lista: o termo buscado; sem termo, o único filtro aplicado; senão, a loja inteira. */
function tituloDaLista(query: CatalogQuery, filtros: number): string {
  if (query.q) return `Resultados para “${query.q}”`;
  if (filtros === 1 && query.categoria.length === 1) return categoryLabel(query.categoria[0]);
  if (filtros === 1 && query.marca.length === 1) return `Marca ${query.marca[0]}`;
  return 'Todas as peças';
}

/** Campo de busca da página: formulário GET, funciona sem JavaScript. */
function CampoDeBusca({ id, rotulo, className }: { id: string; rotulo: string; className?: string }) {
  return (
    <form action="/busca" method="get" role="search" className={className}>
      <label htmlFor={id} className={s.rotulo}>
        {rotulo}
      </label>
      <div className={s.campo}>
        <input
          id={id}
          name="q"
          type="text"
          className={s.entrada}
          placeholder="Camisa, perfume, relógio…"
          maxLength={80}
          required
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        <button type="submit" className={s.enviar}>
          <SearchIcon />
          <span>Buscar</span>
        </button>
      </div>
    </form>
  );
}

function ListaDeAtalhos({ itens }: { itens: Atalho[] }) {
  return (
    <ul className={s.links} data-fluxo="linha">
      {itens.map((a) => (
        <li key={a.chave}>
          <Link href={a.href} className={s.link}>
            {a.rotulo}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function BuscaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, products] = await Promise.all([searchParams, loadPublishedProducts()]);
  const query = readCatalogQuery(params);
  const filtros = activeFilterCount(query);
  const categorias = catalogOptions(products).categories.map(atalhoDaCategoria);

  if (!query.q && filtros === 0) {
    const novidades = filterCatalog(products, { department: 'novidades', sort: 'novidades' }).slice(0, 4);
    return (
      <section className={s.pagina} aria-labelledby="busca-titulo">
        <h1 id="busca-titulo" className={s.paginaTitulo}>
          Busca
        </h1>
        <CampoDeBusca id="busca-pagina" rotulo="O que você procura?" className={s.paginaCampo} />

        {categorias.length > 0 ? (
          <nav className={s.paginaGrupo} aria-labelledby="busca-pagina-categorias">
            <h2 id="busca-pagina-categorias" className={s.grupoTitulo}>
              Categorias
            </h2>
            <ListaDeAtalhos itens={categorias} />
          </nav>
        ) : null}

        {novidades.length > 0 ? (
          <div className={s.paginaSecao}>
            <div className={s.paginaSecaoTopo}>
              <h2 className={s.paginaSubtitulo}>Novidades</h2>
              <Link href="/novidades" className={s.discreto}>
                Ver todas as novidades
              </Link>
            </div>
            <GradeDePecas rotulo="Novidades">
              {novidades.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </GradeDePecas>
          </div>
        ) : null}
      </section>
    );
  }

  // Sem resultado: termos próximos do que foi digitado (ou as categorias, quando não há termo parecido) e um
  // campo para tentar de novo. Só com termo, "Limpar busca" recomeça; "Limpar filtros" e "Voltar ao catálogo" já vêm da página de catálogo.
  const proximos = query.q ? atalhosProximos(products, query.q) : [];
  const semResultado = (
    <div className={s.extra}>
      {proximos.length > 0 ? (
        <section aria-labelledby="busca-quis-dizer">
          <h3 id="busca-quis-dizer" className={s.grupoTitulo}>
            Você quis dizer
          </h3>
          <ListaDeAtalhos itens={proximos} />
        </section>
      ) : categorias.length > 0 ? (
        <section aria-labelledby="busca-ver-categorias">
          <h3 id="busca-ver-categorias" className={s.grupoTitulo}>
            Ver por categoria
          </h3>
          <ListaDeAtalhos itens={categorias} />
        </section>
      ) : null}
      <CampoDeBusca id="busca-outra" rotulo="Buscar outro termo" className={s.extraCampo} />
      {query.q && filtros === 0 ? (
        <Link href="/busca" className={s.discreto}>
          Limpar busca
        </Link>
      ) : null}
    </div>
  );

  // Parte do que foi digitado existe e parte não ("camisa de lino"): a grade aparece e a grafia certa fica à mão.
  const correcao = query.q ? correcaoDaBusca(products, query.q) : null;
  // O termo cita uma seção ("masculino", "novidades"): além das peças achadas, o link da própria seção.
  const secoes = query.q ? atalhosDeSecao(query.q) : [];

  return (
    <CatalogPage
      base="/busca"
      backHref="/feminino"
      title={tituloDaLista(query, filtros)}
      products={products}
      params={params}
      emptyExtra={semResultado}
      aviso={
        correcao || secoes.length > 0 ? (
          <>
            {correcao ? (
              <p className={s.quisDizer}>
                Você quis dizer{' '}
                <Link href={atalhoDoTermo(correcao).href} className={s.discreto}>
                  {correcao}
                </Link>
                ?
              </p>
            ) : null}
            {secoes.length > 0 ? (
              <p className={s.quisDizer}>
                {secoes.length === 1 ? 'Veja também a seção ' : 'Veja também as seções '}
                {secoes.map((a, i) => (
                  <span key={a.chave}>
                    {i === 0 ? '' : i === secoes.length - 1 ? ' e ' : ', '}
                    <Link href={a.href} className={s.discreto}>
                      {a.rotulo}
                    </Link>
                  </span>
                ))}
                .
              </p>
            ) : null}
          </>
        ) : null
      }
    />
  );
}
