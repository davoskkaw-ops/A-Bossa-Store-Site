import { requireUser } from '@/lib/auth/session';
import { AccountNav } from '@/components/store/AccountNav';
import styles from '@/components/store/conta.module.css';

// Área do cliente: exige sessão. Cada página filtra os dados pelo próprio cliente.
export default async function ContaLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/conta');
  return (
    <div className={styles.conta}>
      <AccountNav nome={user.name.trim().split(/\s+/)[0] ?? ''} />
      <div className={styles.corpo}>{children}</div>
    </div>
  );
}
