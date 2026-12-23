import type { Metadata } from 'next';
import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';
import { HOME_PNG } from '@/lib/config/media';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Sobre a Bossa',
  description: 'A Bossa vende roupas e complementos para vestir e combinar.',
  alternates: { canonical: '/sobre' },
};

export default function SobrePage() {
  return (
    <section className="section container" aria-labelledby="sobre-titulo">
      <h1 id="sobre-titulo" className="h1">
        Sobre a Bossa
      </h1>
      <div className={styles.sobreFaixa}>
        <div className={styles.sobreMidia}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HOME_PNG.sobre} alt="Blazer de linho em cenário de demonstração" width={1200} height={1500} />
        </div>
        <div className={styles.prose}>
          <p className="lead">{BRAND.tagline}</p>
          <p>
            A Bossa é uma loja de moda. Roupas femininas, masculinas e unissex aparecem primeiro. Relógios, perfumes e
            acessórios completam o look quando a pessoa quiser.
          </p>
          <p>Cada cor, tamanho e volume tem o próprio estoque. Preço e entrega são confirmados antes do pagamento.</p>
          <div className="row" style={{ marginTop: 24 }}>
            <Link href="/roupas" className="btn btn--primary">
              Ver peças
            </Link>
            <Link href="/ajuda" className="btn btn--ghost">
              Ajuda
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
