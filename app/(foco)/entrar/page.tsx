import type { Metadata } from 'next';
import { safeNext } from '@/lib/auth/safe-next';
import { LoginForm } from '@/components/store/AuthForms';

export const metadata: Metadata = {
  title: 'Entrar',
  description: 'Entre na sua conta Bossa para acompanhar pedidos e finalizar compras.',
  robots: { index: false, follow: false },
};

/** Por que a pessoa voltou do segundo passo. */
const AVISOS: Record<string, string> = {
  tempo: 'O tempo para digitar o código acabou. Entre de novo com a sua senha.',
  tentativas: 'Foram cinco códigos errados. Entre de novo com a sua senha.',
};

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.next) ? params.next[0] : params.next;
  return <LoginForm next={safeNext(raw ?? null)} aviso={typeof params.aviso === 'string' ? AVISOS[params.aviso] : undefined} />;
}
