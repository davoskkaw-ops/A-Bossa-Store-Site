import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { situacaoDoSegundoPasso } from '@/lib/auth/entrada';
import { safeNext } from '@/lib/auth/safe-next';
import { getSessionUser } from '@/lib/auth/session';
import { SegundoPasso } from '@/components/store/Verificacao';

export const metadata: Metadata = {
  title: 'Confirme a entrada',
  robots: { index: false, follow: false },
};

// Segundo passo da entrada. Só existe para quem acabou de acertar a senha neste navegador.
export default async function SegundoPassoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNext((Array.isArray(params.next) ? params.next[0] : params.next) ?? null);
  const situacao = await situacaoDoSegundoPasso();
  if (situacao !== 'aberta') {
    // Voltar do navegador depois de entrar: a pessoa já está dentro.
    if (await getSessionUser()) redirect(next);
    redirect(`/entrar?${new URLSearchParams({ next, ...(situacao === 'vencida' ? { aviso: 'tempo' } : {}) })}`);
  }
  return <SegundoPasso next={next} />;
}
