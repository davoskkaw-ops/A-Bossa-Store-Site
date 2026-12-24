import type { Metadata } from 'next';
import { safeNext } from '@/lib/auth/safe-next';
import { LoginForm } from '@/components/store/AuthForms';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Entrar',
  description: 'Entre na sua conta Bossa para acompanhar pedidos e finalizar compras.',
  robots: { index: false, follow: false },
};

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = safeNext(raw ?? null);
  return (
    <section className={`section container ${styles.authWrap}`} aria-labelledby="entrar-titulo">
      <p className="eyebrow">Conta</p>
      <h1 id="entrar-titulo" className="h1">
        Entrar
      </h1>
      <p className="muted">A conta é necessária para finalizar o pedido. Você pode montar a sacola antes.</p>
      <LoginForm next={next} />
    </section>
  );
}
