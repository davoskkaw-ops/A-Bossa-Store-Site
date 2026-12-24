import type { Metadata } from 'next';
import { safeNext } from '@/lib/auth/safe-next';
import { LoginForm } from '@/components/store/AuthForms';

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
  return <LoginForm next={safeNext(raw ?? null)} />;
}
