// Página de catálogo compartilhada (feminino, masculino, complementos, novidades e busca).
// Filtros em GET: funcionam sem JavaScript, e a URL guarda o estado para voltar à mesma linha da grade.
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Department, Product } from '@/lib/data/types';
import { PUBLICOS, filterCatalog } from '@/lib/domain/catalog';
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
import { PUBLICO_LABEL } from './publico';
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
  banner?: ReactNode;
  /** Para onde "Voltar ao catálogo" leva quando a busca não tem resultado. */
  backHref?: string;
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
    ['publico', query.publico, (v) => PUBLICO_LABEL[v as keyof typeof PUBLICO_LABEL] ?? v],
    ['marca', query.marca, (v) => `Marca ${v}`],
    ['tamanho', query.tamanho, (v) => `Tamanho ${v}`],
    ['cor', query.cor, (v) => `Cor ${v}`],
    ['volume', query.volume, (v) => `Volume ${v}`],
    ['familia', query.familia, (v) => `Família ${v}`],
    ['material', query.material, (v) => `Material ${v}`],
    ['diametro', query.diametro, (v) => `Diâmetro ${v} mm`],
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

export function CatalogPage({
  base,
  eyebrow,
  title,
  intro,
  department,
  products,
  params,
  emptyExtra,
  banner,
  backHref,
}: CatalogPageProps) {
  const query = readCatalogQuery(params);
  const options = catalogOptions(products, department);
  const results = filterCatalog(products, toCatalogFilters(query, department));
  const active = activeFilterCount(query);
  const chips = buildChips(query, base);
  const clearHref = catalogHref(base, clearFilters(query));
  const count = results.length;

  return (
    <section className={`section container ${styles.catalogo}`} aria-labelledby="catalogo-titulo">
      <header className={styles.catalogHead}>
        <p className="eyebrow">{eyebrow}</p>
        <h1 id="catalogo-titulo" className="h1">
          {title}
        </h1>
        {intro ? <p className="lead">{intro}</p> : null}
        {banner}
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

          <FilterGroup legend="Público">
            {PUBLICOS.map((pb) => (
              <label key={pb} className="checkbox">
                <input type="checkbox" name="publico" value={pb} defaultChecked={query.publico.includes(pb)} />
                {PUBLICO_LABEL[pb]}
              </label>
            ))}
          </FilterGroup>

          {options.brands.length > 0 ? (
            <FilterGroup legend="Marca">
              {options.brands.map((m) => (
                <label key={m} className="checkbox">
                  <input type="checkbox" name="marca" value={m} defaultChecked={query.marca.includes(m)} />
                  {m}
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

          {options.olfactoryFamilies.length > 0 ? (
            <FilterGroup legend="Família olfativa">
              {options.olfactoryFamilies.map((f) => (
                <label key={f} className="checkbox">
                  <input type="checkbox" name="familia" value={f} defaultChecked={query.familia.includes(f)} />
                  {f}
                </label>
              ))}
            </FilterGroup>
          ) : null}

          {options.materials.length > 0 ? (
            <FilterGroup legend="Material">
              {options.materials.map((m) => (
                <label key={m} className="checkbox">
                  <input type="checkbox" name="material" value={m} defaultChecked={query.material.includes(m)} />
                  {m}
                </label>
              ))}
            </FilterGroup>
          ) : null}

          {options.diameters.length > 0 ? (
            <FilterGroup legend="Diâmetro">
              {options.diameters.map((d) => (
                <label key={d} className="checkbox">
                  <input type="checkbox" name="diametro" value={d} defaultChecked={query.diametro.includes(d)} />
                  {d} mm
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
          <div className={styles.filterActions} style={{ marginBottom: 12 }}>
            {active > 0 || query.q ? (
              <Link href={clearHref} className="btn btn--small">
                Limpar filtros
              </Link>
            ) : null}
            <Link href={backHref ?? base} className="btn btn--ghost">
              Voltar ao catálogo
            </Link>
          </div>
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
