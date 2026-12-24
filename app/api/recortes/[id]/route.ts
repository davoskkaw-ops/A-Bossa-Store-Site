// Foto recortada que a gestão enviou para a abertura. Pública quando a peça está na loja; antes disso, só a gestão abre.
// O código muda a cada troca de foto: por isso o navegador pode guardar a resposta.
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { fotoParaAbertura } from '@/lib/domain/abertura';
import { lerImagemEnviada } from '@/lib/domain/imagem';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const achada = await read((s) => {
    const peca = s.products.find((p) => fotoParaAbertura(p)?.id === id);
    return peca ? { src: fotoParaAbertura(peca)?.src ?? '', naLoja: peca.status === 'publicado' } : null;
  });
  const podeVer = achada && (achada.naLoja || (await getSessionUser())?.roles.includes('gestao'));
  // O tipo da resposta vem dos bytes: o que não for imagem não é servido.
  const imagem = podeVer ? lerImagemEnviada(achada.src) : null;
  if (!achada || !imagem) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
  return new Response(new Uint8Array(imagem.bytes), {
    headers: {
      'Content-Type': imagem.tipo,
      'Cache-Control': achada.naLoja ? 'public, max-age=31536000, immutable' : 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
