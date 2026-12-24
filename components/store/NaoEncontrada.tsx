import Link from 'next/link';
import { Foto } from '@/components/ui/Foto';
import styles from './institucional.module.css';

const DESTINOS = [
  { rotulo: 'Feminino', href: '/feminino' },
  { rotulo: 'Masculino', href: '/masculino' },
  { rotulo: 'Complementos', href: '/complementos' },
  { rotulo: 'Buscar', href: '/busca' },
  { rotulo: 'Ajuda', href: '/ajuda' },
];

/** Conteúdo da página 404, igual dentro e fora da casca da loja. */
export function NaoEncontrada() {
  return (
    <section className={styles.estado} aria-labelledby="nao-encontrada">
      <div>
        <h1 id="nao-encontrada" className="h1">
          Página não encontrada
        </h1>
        <p>O endereço pode ter mudado ou a peça não está mais disponível.</p>
        <div className={styles.acoes}>
          <Link href="/novidades" className="btn btn--primary">
            Ver novidades
          </Link>
          <Link href="/" className={styles.link}>
            Voltar ao início
          </Link>
        </div>
        <nav aria-label="Outros caminhos">
          <ul className={styles.destinos}>
            {DESTINOS.map((d) => (
              <li key={d.href}>
                <Link href={d.href} className={styles.link}>
                  {d.rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <Foto
        src="/fotos/blazer-de-linho/cadeira"
        alt=""
        className={styles.sobrePeca}
        sizes="(min-width: 860px) 54vw, 92vw"
      />
    </section>
  );
}
