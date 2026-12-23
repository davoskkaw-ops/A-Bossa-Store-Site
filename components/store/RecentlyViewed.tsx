'use client';

// Vistos recentemente: guarda só os slugs no navegador (localStorage). Nenhum dado pessoal vai ao servidor.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ProductArt } from '@/components/ui/ProductArt';
import type { ArtKind } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import styles from './store.module.css';

export interface RecentItem {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  art: ArtKind;
  categoryLabel: string;
}

const STORAGE_KEY = 'bossa:vistos';
const SHOW = 4;
const KEEP = 9;

function readStored(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function RecentlyViewed({ currentSlug, items }: { currentSlug: string; items: RecentItem[] }) {
  const [others, setOthers] = useState<string[]>([]);

  useEffect(() => {
    const stored = readStored().filter((s) => s !== currentSlug);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([currentSlug, ...stored].slice(0, KEEP)));
    } catch {
      // Armazenamento indisponível (modo privado, por exemplo): a página segue sem histórico.
    }
    setOthers(stored);
  }, [currentSlug]);

  const shown = others
    .map((slug) => items.find((i) => i.slug === slug))
    .filter((i): i is RecentItem => i !== undefined)
    .slice(0, SHOW);

  if (shown.length === 0) return null;

  return (
    <section className={styles.related} aria-labelledby="vistos-recentemente">
      <h2 id="vistos-recentemente" className="h3">
        Vistos recentemente
      </h2>
      <ul className="grid-products" role="list">
        {shown.map((p) => (
          <li key={p.id}>
            <Link href={`/produto/${p.slug}`} className="product-card">
              <div className="product-card__media">
                <ProductArt art={p.art} />
              </div>
              <h3 className="product-card__name">{p.name}</h3>
              <p className="product-card__price price">{formatBRL(p.priceCents)}</p>
              <p className="product-card__cat muted">{p.categoryLabel}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
