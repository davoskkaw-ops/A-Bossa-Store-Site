import { logoutAction } from '@/app/actions/auth';
import { StudioNav } from '@/components/studio/StudioNav';
import { requireRole } from '@/lib/auth/session';
import styles from './estudio.module.css';

// Estúdio de conteúdo (ADMIN 02). Só papel "estudio". Não usa a casca da vitrine e não lê pedidos nem expedição.
export default async function EstudioLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(['estudio'], '/estudio');
  return (
    <div className={styles.shell}>
      <a href="#estudio-conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <aside className={styles.sidebar} aria-label="Barra lateral do estúdio">
        <p className={styles.brand}>
          Bossa<span>Estúdio</span>
        </p>
        <StudioNav />
        <form action={logoutAction} className={styles.logout}>
          <button type="submit" className="btn btn--ghost">
            Sair
          </button>
        </form>
      </aside>
      <div className={styles.main}>
        <header className={styles.topbar}>
          <span>Sessão: {user.name}</span>
        </header>
        <main id="estudio-conteudo" className={styles.content}>
          {children}
        </main>
      </div>
    </div>
  );
}
