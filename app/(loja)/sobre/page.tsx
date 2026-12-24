import type { Metadata } from 'next';
import Link from 'next/link';
import { BRAND } from '@/lib/config/brand';
import { Foto, FotoDirigida } from '@/components/ui/Foto';
import styles from '@/components/store/institucional.module.css';

export const metadata: Metadata = {
  title: 'Sobre a marca',
  description: 'A Bossa: moda, relógios, perfumes e acessórios para completar o look. EST. 2026, Recife.',
  alternates: { canonical: '/sobre' },
};

// Retrato editorial com título e texto curto ao lado (celular: empilhados), e a roupa logo abaixo.
export default function SobrePage() {
  return (
    <>
      <section className={styles.sobreFaixa} aria-labelledby="sobre-titulo">
        <FotoDirigida
          estreita="/fotos/home/a-bossa-retrato"
          ampla="/fotos/home/a-bossa"
          corte={640}
          alt="Homem de camisa de linho clara, com relógio de pulseira de couro, apoia o rosto na mão"
          className={styles.sobreFoto}
          priority
        />
        <div className={styles.sobreTexto}>
          <h1 id="sobre-titulo" className={`h1 ${styles.sobreTitulo}`}>
            Sobre a Bossa
          </h1>
          <p>{BRAND.tagline}</p>
        </div>
      </section>
      <section className={`${styles.pagina} ${styles.sobreHistoria}`} aria-label="A loja">
        <div className={styles.texto}>
          <p>
            A Bossa é uma loja de moda feminina, masculina e unissex, com relógios, perfumes e acessórios. A marca começou
            em 2026, no Recife.
          </p>
          <p>As peças são pensadas para compor um look inteiro.</p>
          <div className={styles.acoes}>
            <Link href="/novidades" className="btn btn--primary">
              Ver novidades
            </Link>
            <Link href="/ajuda#contato" className={styles.link}>
              Fale conosco
            </Link>
          </div>
        </div>
        <Foto
          src="/fotos/blazer-de-linho/cadeira"
          alt="Blazer de linho apoiado no encosto de uma cadeira"
          className={styles.sobrePeca}
          sizes="(min-width: 860px) 54vw, 92vw"
        />
      </section>
    </>
  );
}
