// Guardas de página do painel. Quem não tem papel é mandado para a entrada, sem revelar o painel.
import 'server-only';
import { redirect } from 'next/navigation';
import { enderecoPedido, getSessionUser, resolverPendencia } from '@/lib/auth/session';

/** Página só da gestão. Expedição é levada para Pedidos (o que ela pode ver). */
export async function exigirGestao() {
  const usuario = await getSessionUser();
  if (!usuario) redirect(`/entrar?next=${encodeURIComponent(await enderecoPedido('/admin'))}`);
  await resolverPendencia(usuario, '/admin');
  if (!usuario.roles.includes('gestao')) redirect('/admin/pedidos');
  return usuario;
}
