'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { categoryLabel } from '@/components/store/labels';
import { normalizeText, searchScore, suggestedCorrection, suggestionsFor } from '@/lib/domain/catalog';
import { CloseButton } from './CloseButton';

// Busca rápida: produtos, marcas, categorias e termos próximos. Enter leva à página de resultados.
export function SearchPanel({ onClose }: { onClose: () => void }) {
  const { catalog, ready } = useCart();
  const [query, setQuery] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const hasQuery = normalizeText(query).length > 0;

  const results = useMemo(() => {
    if (!hasQuery) return [];
    return catalog
      .map((p) => ({ p, s: searchScore(p, query) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 8)
      .map((x) => x.p);
  }, [catalog, query, hasQuery]);

  const brands = useMemo(() => {
    const q = normalizeText(query);
    const all = Array.from(new Set(catalog.map((p) => p.brand)));
    return all.filter((b) => q && normalizeText(b).includes(q)).slice(0, 4);
  }, [catalog, query]);

  const categories = useMemo(() => {
    if (!hasQuery) return Array.from(new Set(catalog.map((p) => p.category))).slice(0, 6);
    const q = normalizeText(query);
    return Array.from(new Set(catalog.map((p) => p.category)))
      .filter((c) => normalizeText(categoryLabel(c)).includes(q))
      .slice(0, 4);
  }, [catalog, query, hasQuery]);

  const related = useMemo(() => (hasQuery ? suggestionsFor(catalog, query) : []), [catalog, query, hasQuery]);
  const correction = useMemo(() => (hasQuery ? suggestedCorrection(catalog, query) : null), [catalog, query, hasQuery]);

  const noResults = hasQuery && results.length === 0;
  // Falha de busca: o catálogo da sacola ainda não está pronto. Nova tentativa recalcula a lista.
  const falhou = hasQuery && !ready;

  return (
    <div className="search-panel" role="dialog" aria-modal="true" aria-label="Busca">
      <div className="search-panel__inner">
        <div className="row row--between" style={{ marginBottom: 16 }}>
          <span className="eyebrow">Buscar</span>
          <CloseButton onClick={onClose} label="Fechar busca" />
        </div>
        <form
          action="/busca"
          method="get"
          className="search-panel__row"
          role="search"
        >
          <label htmlFor="busca-input" className="sr-only">
            Buscar produtos
          </label>
          <input
            id="busca-input"
            name="q"
            className="search-panel__input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Camisa, perfume, relógio…"
            autoFocus
            autoComplete="off"
          />
          <button type="submit" className="btn btn--small">
            Buscar
          </button>
        </form>
        {hasQuery ? (
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setQuery('')}>
              Limpar filtros
            </button>
          </div>
        ) : null}

        {falhou ? (
          <div className="notice" style={{ marginTop: 16 }} role="alert" key={tentativa}>
            <p style={{ margin: '0 0 12px' }}>Não foi possível buscar agora. Verifique a conexão e tente de novo.</p>
            <button type="button" className="btn btn--small" onClick={() => setTentativa((t) => t + 1)}>
              Tentar de novo
            </button>
          </div>
        ) : null}

        {hasQuery && results.length > 0 ? (
          <ul className="search-panel__results" aria-label="Resultados rápidos">
            {results.map((p) => (
              <li key={p.id}>
                <Link href={`/produto/${p.slug}`} onClick={onClose}>
                  <span>{p.name}</span>
                  <span className="muted">
                    {p.brand} · {categoryLabel(p.category)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        {correction && correction !== normalizeText(query) ? (
          <p className="notice" role="status" style={{ marginTop: 16 }}>
            Você quis dizer{' '}
            <Link href={`/busca?q=${encodeURIComponent(correction)}`} onClick={onClose}>
              {correction}
            </Link>
            ? A busca continua com “{query}”.
          </p>
        ) : null}

        {hasQuery && brands.length > 0 ? (
          <div style={{ marginTop: 20 }}>
            <p className="eyebrow">Marcas</p>
            <div className="chips" style={{ marginTop: 10 }}>
              {brands.map((b) => (
                <Link key={b} href={`/busca?marca=${encodeURIComponent(b)}`} className="chip" onClick={onClose}>
                  {b}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {hasQuery && categories.length > 0 ? (
          <div style={{ marginTop: 20 }}>
            <p className="eyebrow">Categorias</p>
            <div className="chips" style={{ marginTop: 10 }}>
              {categories.map((c) => (
                <Link key={c} href={`/busca?q=${encodeURIComponent(categoryLabel(c))}`} className="chip" onClick={onClose}>
                  {categoryLabel(c)}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {noResults ? (
          <div className="notice" style={{ marginTop: 24 }} role="status">
            <p style={{ margin: '0 0 12px' }}>Nenhum resultado para “{query}”.</p>
            {related.length > 0 ? (
              <>
                <p className="hint" style={{ margin: '0 0 8px' }}>Você quis dizer:</p>
                <div className="chips" style={{ marginBottom: 12 }}>
                  {related.map((s) => (
                    <Link key={s} href={`/busca?q=${encodeURIComponent(s)}`} className="chip" onClick={onClose}>
                      {s}
                    </Link>
                  ))}
                </div>
              </>
            ) : null}
            <div className="chips">
              <button type="button" className="btn btn--small" onClick={() => setQuery('')}>
                Limpar busca
              </button>
              <Link href="/busca" className="btn btn--small" onClick={onClose}>
                Ver todas as peças
              </Link>
              <Link href="/roupas" className="btn btn--ghost" onClick={onClose}>
                Voltar ao catálogo
              </Link>
            </div>
          </div>
        ) : null}

        {!hasQuery ? (
          <div style={{ marginTop: 28 }}>
            <p className="eyebrow">Sugestões</p>
            <div className="chips" style={{ marginTop: 10 }}>
              {categories.map((s) => (
                <Link key={s} href={`/busca?q=${encodeURIComponent(categoryLabel(s))}`} className="chip" onClick={onClose}>
                  {categoryLabel(s)}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
