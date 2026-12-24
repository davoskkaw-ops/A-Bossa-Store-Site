// Sacola da conta de quem está conectado. A conta vem sempre da sessão, nunca do pedido do navegador.
import { getSessionUser } from '@/lib/auth/session';
import { read, write } from '@/lib/data/repository';
import { guardarSacola } from '@/lib/services/sacola';

export const dynamic = 'force-dynamic';

const TAMANHO_MAXIMO = 20_000;

function responder(corpo: Record<string, unknown>, status = 200): Response {
  return Response.json(corpo, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return responder({ conta: null, linhas: [] });
  return responder({ conta: user.id, linhas: await read((s) => s.users.find((u) => u.id === user.id)?.cart ?? []) });
}

export async function PUT(request: Request): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return responder({ error: 'Entre na sua conta para guardar a sacola.' }, 401);
  const texto = await request.text();
  if (texto.length > TAMANHO_MAXIMO) return responder({ error: 'A sacola tem peças demais.' }, 413);
  let corpo: { conta?: unknown; linhas?: unknown; unir?: unknown };
  try {
    corpo = Object(JSON.parse(texto));
  } catch {
    return responder({ error: 'Não foi possível ler a sacola.' }, 400);
  }
  // Outra aba trocou de conta: a sacola de uma pessoa nunca é gravada na conta de outra.
  if (corpo.conta !== user.id) return responder({ error: 'A conta conectada mudou.' }, 409);
  return responder({
    conta: user.id,
    linhas: await write((s) => guardarSacola(s, s.users.find((u) => u.id === user.id)!, corpo.linhas, corpo.unir === true)),
  });
}
