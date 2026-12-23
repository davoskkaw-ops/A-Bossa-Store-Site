import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { listActiveSessions } from '@/lib/domain/sessions';
import { NameForm, PasswordForm } from '@/components/store/AccountForms';
import { SessionsPanel } from '@/components/store/SessionsPanel';
import { PreferencesForm } from '@/components/store/PreferencesForm';
import { normalizarPreferencias } from '@/lib/domain/preferences';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = { title: 'Dados e segurança', robots: { index: false, follow: false } };

export default async function DadosPage() {
  const user = await requireUser('/conta/dados');
  const account = await read((s) => s.users.find((u) => u.id === user.id));
  const sessions = await read((s) => listActiveSessions(s.sessions ?? [], user.id));
  return (
    <div className={styles.stack}>
      <h1 className="h2">Dados e segurança</h1>
      <p className="muted">E-mail de acesso: {account?.email ?? user.email}. A troca de e-mail ainda não está disponível.</p>
      <NameForm initialName={account?.name ?? user.name} />
      <PreferencesForm inicial={normalizarPreferencias(account?.preferences)} />
      <PasswordForm />
      <SessionsPanel
        sessions={sessions.map((s) => ({ id: s.id, createdAt: s.createdAt }))}
        currentSessionId={user.sessionId}
      />
    </div>
  );
}
