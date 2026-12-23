import { requireUser } from '@/lib/auth/session';
import { AccountNav } from '@/components/store/AccountNav';
import styles from '@/components/store/store.module.css';

// Área do cliente: exige sessão. Cada página filtra os dados pelo próprio cliente.
export default async function ContaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/conta');
  return (
    <div className="container section">
      <header className={styles.accountHead}>
        <p className="eyebrow">Minha conta</p>
        <p className="h2" style={{ margin: 0 }}>
          Olá, {user.name.split(' ')[0]}
        </p>
      </header>
      <div className={styles.accountLayout}>
        <AccountNav />
        <div className={styles.accountBody}>{children}</div>
      </div>
    </div>
  );
}
