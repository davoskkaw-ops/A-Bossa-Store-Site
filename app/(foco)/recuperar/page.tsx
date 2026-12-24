import type { Metadata } from 'next';
import { safeNext } from '@/lib/auth/safe-next';
import { RecoverForm } from '@/components/store/AuthForms';
import { read } from '@/lib/data/repository';
import { LINKS, publicado } from '@/lib/services/textos';

export const metadata: Metadata = {
  title: 'Recuperar acesso',
  description: 'Receba um código por e-mail e crie uma nova senha para a sua conta Bossa.',
  robots: { index: false, follow: false },
};

export default async function RecuperarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.next) ? params.next[0] : params.next;
  const { email } = await read((s) => publicado(s, LINKS));
  return <RecoverForm next={safeNext(raw ?? null)} emailDeAtendimento={email} />;
}
