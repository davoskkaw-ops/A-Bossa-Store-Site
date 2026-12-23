// Página de catálogo compartilhada (feminino, masculino, complementos, novidades e busca).
// Filtros em GET: funcionam sem JavaScript, e a URL guarda o estado para voltar à mesma linha da grade.
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Department, Product } from '@/lib/data/types';
import { filterCatalog } from '@/lib/domain/catalog';
import { ProductCard } from './ProductCard';
import {
  activeFilterCount,
  catalogHref,
  catalogOptions,
  clearFilters,
  readCatalogQuery,
  removeFilter,
  toCatalogFilters,
  type CatalogQuery,
  type FilterKey,
} from './catalog-params';
import { PRICE_BANDS, SORT_OPTIONS, categoryLabel } from './labels';
import styles from './store.module.css';

interface CatalogPageProps {
  base: string;
  eyebrow: string;
  title: string;
  intro?: string;
  department?: Department | 'novidades';
  products: Product[];
  params: Record<string, string | string[] | undefined>;
  emptyExtra?: ReactNode;
}

interface Chip {
  key: string;
  label: string;
  href: string;
}

function buildChips(query: CatalogQuery, base: string): Chip[] {
  const chips: Chip[] = [];
  const multi: [FilterKey, string[], (v: string) => string][] = [
    ['categoria', query.categoria, categoryLabel],
    ['tamanho', query.tamanho, (v) => `Tamanho ${v}`],
    ['cor', query.cor, (v) => `Cor ${v}`],
    ['volume', query.volume, (v) => `Volume ${v}`],
  ];
  for (const [key, values, label] of multi) {
    for (const v of values) {
      chips.push({ key: `${key}-${v}`, label: label(v), href: catalogHref(base, removeFilter(query, key, v)) });
    }
  }
  if (query.preco) {
    const band = PRICE_BANDS.find((b) => b.id === query.preco);
    chips.push({ key: 'preco', label: band?.label ?? 'Faixa de preço', href: catalogHref(base, removeFilter(query, 'preco')) });
  }
  if (query.disponivel) {
    chips.push({ key: 'disponivel', label: 'Somente disponíveis', href: catalogHref(base, removeFilter(query, 'disponivel')) });
  }
  if (query.q) {
    chips.push({ key: 'q', label: `Busca: ${query.q}`, href: catalogHref(base, removeFilter(query, 'q')) });
  }
  return chips;
}

function FilterGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className={styles.filterGroup}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.filterOptions}>{children}</div>
    </fieldset>
  );
}

export function CatalogPage({ base, eyebrow, title, intro, department, products, params, emptyExtra }: CatalogPageProps) {
  const query = readCatalogQuery(params);
  const options = catalogOptions(products, department);
  const results = filterCatalog(products, toCatalogFilters(query, department));
  const active = activeFilterCount(query);
  const chips = buildChips(query, base);
  const clearHref = catalogHref(base, clearFilters(query));
  const count = results.length;

  return (
    <section className="section container" aria-labelledby="catalogo-titulo">
      <header className={styles.catalogHead}>
        <p className="eyebrow">{eyebrow}</p>
        <h1 id="catalogo-titulo" className="h1">
          {title}
        </h1>
        {intro ? <p className="lead">{intro}</p> : null}
      </header>

      <details className={styles.filters} open={active > 0 || undefined}>
        <summary className={styles.filtersSummary}>
          Filtros e ordenação{active > 0 ? ` (${active})` : ''}
        </summary>
        <form method="get" action={base} className={styles.filterForm} aria-label="Filtrar peças">
          {query.q ? <input type="hidden" name="q" value={query.q} /> : null}

          {options.categories.length > 0 ? (
            <FilterGroup legend="Tipo">
              {options.categories.map((c) => (
                <label key={c} className="checkbox">
                  <input type="checkbox" name="categoria" value={c} defaultChecked={query.categoria.includes(c)} />
                  {categoryLabel(c)}
                </label>
              ))}
            </FilterGroup>
          ) : null}

          {options.sizes.length > 0 ? (
            <FilterGroup legend="Tamanho">
              {options.sizes.map((s) => (
                <label key={s} className={styles.sizeOption}>
                  <input type="checkbox" name="tamanho" value={s} defaultChecked={query.tamanho.includes(s)} />
                  <span>{s}</span>
                </label>
              ))}
            </FilterGroup>
          ) : null}

          {options.colors.length > 0 ? (
            <FilterGroup legend="Cor">
              {options.colors.map((c) => (
                <label key={c} className="checkbox">
                  <input type="checkbox" name="cor" value={c} defaultChecked={query.cor.includes(c)} />
                  {c}
                </label>
              ))}
            </FilterGroup>
          ) : null}

          {options.volumes.length > 0 ? (
            <FilterGroup legend="Volume">
              {options.volumes.map((v) => (
                <label key={v} className="checkbox">
                  <input type="checkbox" name="volume" value={v} defaultChecked={query.volume.includes(v)} />
                  {v}
                </label>
              ))}
            </FilterGroup>
          ) : null}

          <FilterGroup legend="Faixa de preço">
            <label className="checkbox">
              <input type="radio" name="preco" value="" defaultChecked={query.preco === null} />
              Qualquer preço
            </label>
            {PRICE_BANDS.map((b) => (
              <label key={b.id} className="checkbox">
                <input type="radio" name="preco" value={b.id} defaultChecked={query.preco === b.id} />
                {b.label}
              </label>
            ))}
          </FilterGroup>

          <FilterGroup legend="Disponibilidade">
            <label className="checkbox">
              <input type="checkbox" name="disponivel" value="1" defaultChecked={query.disponivel} />
              Somente disponíveis
            </label>
          </FilterGroup>

          <div className={styles.field}>
            <label htmlFor="ordem" className="label">
              Ordenar por
            </label>
            <select id="ordem" name="ordem" className="select" defaultValue={query.ordem}>
              {SORT_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.filterActions}>
            <button type="submit" className="btn btn--primary">
              Aplicar filtros
            </button>
            <Link href={clearHref} className="btn btn--ghost">
              Limpar filtros
            </Link>
          </div>
        </form>
      </details>

      <div className={styles.resultsBar}>
        <p className="muted" role="status" aria-live="polite">
          {count} {count === 1 ? 'peça' : 'peças'}
        </p>
        {chips.length > 0 ? (
          <ul className={styles.activeChips} aria-label="Filtros aplicados">
            {chips.map((c) => (
              <li key={c.key}>
                <Link href={c.href} className="chip" aria-label={`Remover filtro: ${c.label}`}>
                  {c.label} <span aria-hidden="true">×</span>
                </Link>
              </li>
            ))}
            <li>
              <Link href={clearHref} className="btn btn--ghost btn--small">
                Limpar todos
              </Link>
            </li>
          </ul>
        ) : null}
      </div>

      {count === 0 ? (
        <div className="notice" role="status">
          <p>Nenhuma peça encontrada com estes filtros.</p>
          {emptyExtra}
        </div>
      ) : (
        <ul className="grid-products" role="list">
          {results.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </ul>
      )}
    </section>
  );
}
