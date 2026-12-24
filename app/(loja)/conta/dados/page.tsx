import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { isInternalAccount, sessoesVigentes } from '@/lib/domain/sessions';
import { NameForm, PasswordForm } from '@/components/store/AccountForms';
import { SessionsPanel } from '@/components/store/SessionsPanel';
import { PreferencesForm } from '@/components/store/PreferencesForm';
import { normalizarPreferencias } from '@/lib/domain/preferences';
import styles from '@/components/store/conta.module.css';

export const metadata: Metadata = { title: 'Dados e segurança', robots: { index: false, follow: false } };

export default async function DadosPage() {
  const user = await requireUser('/conta/dados');
  const account = await read((s) => s.users.find((u) => u.id === user.id));
  const sessions = await read((s) => (account ? sessoesVigentes(s.sessions, account, new Date()) : []));
  const interna = !!account && isInternalAccount(account.roles);
  return (
    <>
      <h1 className={`h1 ${styles.titulo}`}>Dados e segurança</h1>
      <p className={styles.apoio}>
        E-mail de acesso: <span className={styles.email}>{account?.email ?? user.email}</span>. A troca de e-mail ainda não
        está disponível.
      </p>
      <NameForm initialName={account?.name ?? user.name} />
      <div className={styles.secao}>
        <PreferencesForm inicial={normalizarPreferencias(account?.preferences)} />
      </div>
      <div className={styles.secao}>
        <PasswordForm />
      </div>
      {interna ? (
        <div className={styles.secao}>
          <h2 className="h3">Verificação em duas etapas</h2>
          <p className={styles.texto}>
            {account.twoFactor
              ? 'Ligada. A entrada pede a senha e um código do aplicativo autenticador.'
              : 'Desligada. Com ela, a entrada pede também um código do aplicativo autenticador.'}
          </p>
          <Link href="/verificacao?next=/conta/dados" className={styles.link}>
            {account.twoFactor ? 'Trocar o aplicativo ou gerar códigos' : 'Ligar a verificação'}
          </Link>
        </div>
      ) : null}
      <div className={styles.secao}>
        <SessionsPanel
          sessions={sessions.map((s) => ({ id: s.id, createdAt: s.createdAt, verificada: interna ? !!s.verifiedAt : undefined }))}
          currentSessionId={user.sessionId}
        />
      </div>
    </>
  );
}
