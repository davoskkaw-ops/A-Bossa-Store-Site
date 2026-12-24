'use client';

// Vistos recentemente: guarda só os slugs no navegador (localStorage). Nenhum dado pessoal vai ao servidor.
// Mostra o mesmo cartão do catálogo, com a fotografia da peça.
import { useEffect, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import type { ArtKind } from '@/lib/data/types';
import { CartaoPeca } from './CartaoPeca';
import { GradeDePecas } from './GradeDePecas';
import { fotosDoCartao, type FotosCartao } from './fotos-cartao';
import styles from './catalogo.module.css';

export interface RecentItem {
  id: string;
  slug: string;
  name: string;
  priceCents: number;
  /**
   * Fotos do cartão, calculadas no servidor com `fotosDoCartao(p.images, p.name)` (em `./fotos-cartao`).
   * Sem elas, o cartão usa a foto principal que a sacola já conhece (sem a segunda vista).
   */
  fotos?: FotosCartao;
  /** Sem estoque em nenhuma variação. Ausente = lido do recorte do catálogo que a sacola já tem. */
  esgotado?: boolean;
  /** Campos antigos (desenho e categoria): não são mais exibidos; seguem aceitos para quem ainda os envia. */
  art?: ArtKind;
  categoryLabel?: string;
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
  const { catalog } = useCart();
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
    <section className={styles.secao} aria-labelledby="vistos-recentemente">
      <h2 id="vistos-recentemente" className="h3">
        Vistos recentemente
      </h2>
      <GradeDePecas>
        {shown.map((p) => {
          const vitrine = catalog.find((c) => c.id === p.id);
          // Sem as fotos vindas do servidor, vale a foto principal do recorte do catálogo. Ela não traz descrição,
          // e o nome da peça vem logo abaixo no mesmo link: o texto alternativo fica vazio para não repetir.
          const fotos = p.fotos ?? fotosDoCartao(vitrine?.src ? [{ src: vitrine.src, kind: 'frente' }] : [], '');
          const esgotado = p.esgotado ?? (vitrine ? vitrine.variants.every((v) => v.available <= 0) : false);
          return (
            <CartaoPeca
              key={p.id}
              href={`/produto/${p.slug}`}
              nome={p.name}
              precoCents={p.priceCents}
              fotos={fotos}
              esgotado={esgotado}
            />
          );
        })}
      </GradeDePecas>
    </section>
  );
}
