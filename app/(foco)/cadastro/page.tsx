import type { Metadata } from 'next';
import { safeNext } from '@/lib/auth/safe-next';
import { RegisterForm } from '@/components/store/AuthForms';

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
  return <RegisterForm next={safeNext(raw ?? null)} />;
}
