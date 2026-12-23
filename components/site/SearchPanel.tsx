'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { normalizeText } from '@/lib/domain/catalog';
import { CloseButton } from './CloseButton';

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const { catalog, ready } = useCart();
  const [query, setQuery] = useState('');
  const [tentativa, setTentativa] = useState(0);

  const results = useMemo(() => {
    const q = normalizeText(query);
    if (!q) return [];
    return catalog
      .filter((p) => normalizeText(`${p.name} ${p.category} ${p.department}`).includes(q))
      .slice(0, 8);
  }, [catalog, query]);

  const suggestions = useMemo(() => {
    const pool = Array.from(new Set(catalog.map((p) => p.category)));
    return pool.slice(0, 6);
  }, [catalog]);

  const hasQuery = normalizeText(query).length > 0;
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
          onSubmit={onClose}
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
                  <span className="muted">{p.category}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}

        {hasQuery && results.length === 0 ? (
          <div className="notice" style={{ marginTop: 24 }} role="status">
            <p style={{ margin: '0 0 12px' }}>Nenhum resultado para “{query}”.</p>
            <div className="row" style={{ marginBottom: 12 }}>
              <button type="button" className="btn btn--small" onClick={() => setQuery('')}>
                Limpar filtros
              </button>
              <Link href="/feminino" className="btn btn--small btn--ghost" onClick={onClose}>
                Voltar ao catálogo
              </Link>
            </div>
            <div className="chips">
              {suggestions.map((s) => (
                <Link key={s} href={`/busca?q=${encodeURIComponent(s)}`} className="chip" onClick={onClose}>
                  {s}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {!hasQuery ? (
          <div style={{ marginTop: 28 }}>
            <p className="eyebrow">Sugestões</p>
            <div className="chips" style={{ marginTop: 10 }}>
              {suggestions.map((s) => (
                <Link key={s} href={`/busca?q=${encodeURIComponent(s)}`} className="chip" onClick={onClose}>
                  {s}
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
