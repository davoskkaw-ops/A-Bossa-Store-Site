// Arquivo anexado pelo cliente. Só o dono e a gestão abrem, conferido a cada pedido; nunca fica em cache público.
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const usuario = await getSessionUser();
  const arquivo = usuario
    ? await read((s) => s.customerFiles?.find((f) => f.id === id && (f.userId === usuario.id || usuario.roles.includes('gestao'))))
    : undefined;
  // Sem permissão ou sem arquivo, a resposta é a mesma: não revela se ele existe.
  if (!arquivo) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  return new Response(new Uint8Array(Buffer.from(arquivo.base64, 'base64')), {
    headers: {
      'Content-Type': arquivo.type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(arquivo.name)}`,
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}
