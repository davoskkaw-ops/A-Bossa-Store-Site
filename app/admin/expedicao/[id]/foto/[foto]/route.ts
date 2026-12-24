// Miniatura privada do registro de expedição. Só gestão e expedição, conferido a cada pedido; nunca fica em cache público.
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { pacotesDoPedido } from '@/lib/domain/packing';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; foto: string }> }) {
  const { id, foto } = await params;
  const usuario = await getSessionUser();
  const autorizado = usuario?.roles.some((r) => r === 'gestao' || r === 'expedicao');
  const dataUrl = autorizado
    ? await read((s) => {
        const o = s.orders.find((x) => x.id === id);
        return o ? pacotesDoPedido(o).flatMap((p) => p.photos).find((f) => f.id === foto)?.dataUrl : undefined;
      })
    : undefined;
  const partes = dataUrl?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  // Sem função ou sem foto, a resposta é a mesma: não revela se o registro existe.
  if (!partes) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  return new Response(new Uint8Array(Buffer.from(partes[2], 'base64')), {
    headers: { 'Content-Type': partes[1], 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' },
  });
}
