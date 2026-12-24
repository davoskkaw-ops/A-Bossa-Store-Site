import type { Metadata } from 'next';
import { safeNext } from '@/lib/auth/safe-next';
import { RegisterForm } from '@/components/store/AuthForms';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Criar conta',
  description: 'Crie sua conta Bossa com e-mail e senha.',
  robots: { index: false, follow: false },
};

export default async function CadastroPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = safeNext(raw ?? null);
  return (
    <section className={`section container ${styles.authWrap}`} aria-labelledby="cadastro-titulo">
      <p className="eyebrow">Conta</p>
      <h1 id="cadastro-titulo" className="h1">
        Criar conta
      </h1>
      <p className="muted">Com a conta, você acompanha pedidos, salva endereços e finaliza a compra.</p>
      <RegisterForm next={next} />
    </section>
  );
}
