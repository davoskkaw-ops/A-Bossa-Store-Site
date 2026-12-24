import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { isPolicySlug, POLITICAS_PADRAO, type PolicySlug } from '@/lib/domain/textos-padrao';
import styles from '@/components/store/institucional.module.css';

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return Object.keys(POLITICAS_PADRAO).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  if (!isPolicySlug(slug)) return { title: 'Página não encontrada', robots: { index: false } };
  const page = POLITICAS_PADRAO[slug];
  return {
    title: page.title,
    description: page.paragraphs[0].slice(0, 160),
    alternates: { canonical: `/politicas/${slug}` },
  };
}

export default async function PoliticaPage({ params }: { params: Params }) {
  const { slug } = await params;
  if (!isPolicySlug(slug)) notFound();
  const page = POLITICAS_PADRAO[slug];

  return (
    <div className={`${styles.pagina} ${styles.politica}`}>
      <h1 className={`h1 ${styles.tituloPolitica}`}>{page.title}</h1>
      <div className={styles.conteudo}>
        <div className={styles.texto}>
          {page.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <p className={styles.retorno}>
          Ficou com alguma dúvida?{' '}
          <Link href="/ajuda#contato" className={styles.link}>
            Fale conosco
          </Link>
        </p>
      </div>
      <nav className={styles.indice} aria-label="Ajuda e políticas">
        <ul>
          <li>
            <Link href="/ajuda">Perguntas frequentes</Link>
          </li>
          {(['entregas', 'trocas', 'privacidade', 'cookies', 'termos', 'reembolsos'] satisfies PolicySlug[]).map((s) => (
            <li key={s}>
              <Link href={`/politicas/${s}`} aria-current={s === slug ? 'page' : undefined}>
                {POLITICAS_PADRAO[s].title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
