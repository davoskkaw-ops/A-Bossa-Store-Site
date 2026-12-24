import { getSessionUser } from '@/lib/auth/session';
import { AccountNav } from '@/components/store/AccountNav';
import styles from '@/components/store/conta.module.css';

// Área do cliente. Sem sessão, quem manda para a entrada é cada página, com o próprio endereço: assim a pessoa
// volta para onde queria ir. Toda página daqui chama requireUser e filtra os dados pelo próprio cliente.
export default async function ContaLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) return children;
  return (
    <div className={styles.conta}>
      <AccountNav nome={user.name.trim().split(/\s+/)[0] ?? ''} />
      <div className={styles.corpo}>{children}</div>
    </div>
  );
}
