import Link from 'next/link';
import type { PoliticasEAjuda } from '@/lib/data/types';
import { PAGINAS_DE_POLITICA } from '@/lib/domain/textos';
import type { PolicySlug } from '@/lib/domain/textos-padrao';
import styles from './institucional.module.css';

/** Página de política. Recebe os textos prontos; na prévia da gestão, o índice leva às outras prévias. */
export function PaginaPolitica({ slug, politicas, base = '/politicas', ajuda = '/ajuda' }: {
  slug: PolicySlug;
  politicas: PoliticasEAjuda['politicas'];
  base?: string;
  ajuda?: string;
}) {
  const page = politicas[slug];
  return (
    <div className={`${styles.pagina} ${styles.politica}`}>
      <h1 className={`h1 ${styles.tituloPolitica}`}>{page.title}</h1>
      <div className={styles.conteudo}>
        <div className={styles.texto}>
          {page.paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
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
            <Link href={ajuda}>Perguntas frequentes</Link>
          </li>
          {PAGINAS_DE_POLITICA.map((s) => (
            <li key={s}>
              <Link href={`${base}/${s}`} aria-current={s === slug ? 'page' : undefined}>
                {politicas[s].title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
