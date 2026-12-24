// Original de uma foto da expedição. A função é conferida a cada pedido, cada abertura fica registrada com quem e
// quando (inclusive a das versões anteriores, que são só da gestão), e nada fica em cache público.
import { getSessionUser } from '@/lib/auth/session';
import { write } from '@/lib/data/repository';
import { abrirOriginal } from '@/lib/services/fulfillment';

export async function GET(req: Request, { params }: { params: Promise<{ id: string; foto: string }> }) {
  const { id, foto } = await params;
  const usuario = await getSessionUser();
  const de = new URL(req.url).searchParams.get('de');
  const dataUrl = usuario ? await write((s) => abrirOriginal(s, id, foto, usuario, de, new Date())) : null;
  const partes = dataUrl?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  // Sem função ou sem foto, a resposta é a mesma: não revela se o registro existe.
  if (!partes) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  return new Response(new Uint8Array(Buffer.from(partes[2], 'base64')), {
    headers: { 'Content-Type': partes[1], 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' },
  });
}
