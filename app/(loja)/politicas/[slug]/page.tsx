import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isPolicySlug, POLICY_PAGES } from '@/components/store/institutional';
import styles from '@/components/store/store.module.css';

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return Object.keys(POLICY_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isPolicySlug(slug)) return { title: 'Página não encontrada', robots: { index: false } };
  const page = POLICY_PAGES[slug];
  return {
    title: page.title,
    description: page.paragraphs[0].slice(0, 160),
    alternates: { canonical: `/politicas/${slug}` },
  };
}

export default async function PoliticaPage({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isPolicySlug(slug)) notFound();
  const page = POLICY_PAGES[slug];

  return (
    <section className="section container" aria-labelledby="politica-titulo">
      <p className="eyebrow">Políticas</p>
      <h1 id="politica-titulo" className="h1">
        {page.title}
      </h1>
      <p className="notice notice--alerta" role="status">
        Rascunho para revisão jurídica. Este texto ainda não foi aprovado.
      </p>
      <div className={styles.prose}>
        {page.paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
    </section>
  );
}
