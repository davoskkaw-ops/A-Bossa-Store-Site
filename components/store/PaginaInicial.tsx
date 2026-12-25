// Página inicial: abertura, faixa "A Bossa" e look interativo. É a mesma na loja e na prévia da gestão.
import Link from 'next/link';
import { FotoDirigida } from '@/components/ui/Foto';
import { BRAND } from '@/lib/config/brand';
import { HeroSequence } from './HeroSequence';
import { LookExplorer } from './LookExplorer';
import { ManterSecaoAoGirar } from './ManterSecaoAoGirar';
import type { Vitrine } from './vitrine';
import styles from './home.module.css';

/** Seções cuja altura depende da janela, na ordem da página: abertura, faixa "A Bossa" e look. */
const SECOES_DA_PAGINA = ['abertura', 'a-bossa', 'looks'] as const;

export function PaginaInicial({ heroes, looks, reposicao, lookInicial }: Vitrine & { lookInicial?: string }) {
  return (
    <>
      <h1 className="sr-only">Bossa</h1>

      <HeroSequence items={heroes} />

      <section id="a-bossa" className={styles.faixa} aria-labelledby="titulo-a-bossa">
        <FotoDirigida
          estreita="/fotos/home/a-bossa-retrato"
          ampla="/fotos/home/a-bossa"
          corte={640}
          alt="Homem de camisa de linho clara, com relógio de pulseira de couro, apoia o rosto na mão"
          className={styles.faixaFoto}
        />
        <div className={styles.faixaTexto}>
          <h2 id="titulo-a-bossa" className={styles.faixaTitulo}>
            A Bossa
          </h2>
          <p className={styles.faixaLead}>{BRAND.tagline}</p>
          <Link href="/sobre" className={styles.faixaLink}>
            Sobre a marca
          </Link>
        </div>
      </section>

      {looks.length > 0 ? <LookExplorer looks={looks} reposicao={reposicao} inicial={lookInicial} /> : null}

      <ManterSecaoAoGirar ids={SECOES_DA_PAGINA} />
    </>
  );
}
