import type { Metadata } from 'next';
import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';
import { ProductArt } from '@/components/ui/ProductArt';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Sobre a marca',
  description: 'A Bossa: moda, relógios, perfumes e acessórios para completar o look. EST. 2026, Recife.',
  alternates: { canonical: '/sobre' },
};

// Faixa editorial 55/45 (guia, página "Sobre"): a imagem ocupa a esquerda e o texto a direita, sem metade vazia.
export default function SobrePage() {
  return (
    <section className="section container" aria-labelledby="sobre-titulo">
      <p className="eyebrow">{BRAND.established}</p>
      <h1 id="sobre-titulo" className="h1">
        Sobre a Bossa
      </h1>
      <div className={styles.sobreFaixa}>
        <div className={styles.sobreMidia} aria-hidden="true">
          <ProductArt art="blazer" tone="linho" />
        </div>
        <div className={styles.prose}>
          <p className="lead">{BRAND.tagline}</p>
          <p>
            A Bossa é uma loja de moda feminina, masculina e unissex, com relógios, perfumes e acessórios. A marca
            começou em 2026 e opera a partir do Recife.
          </p>
          <p>
            As peças são pensadas para compor um look inteiro. Cada variação de cor, tamanho e volume tem o seu próprio
            estoque, e o preço e o frete são confirmados antes do pagamento.
          </p>
          <div className="row" style={{ marginTop: 24 }}>
            <Link href="/novidades" className="btn btn--primary">
              Ver novidades
            </Link>
            <Link href="/ajuda" className="btn btn--ghost">
              Fale conosco
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
