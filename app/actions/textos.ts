'use server';

// Textos, links e avisos da loja (Configurações). Só a gestão edita e publica: o papel é conferido aqui, em cada chamada.
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth/session';
import { write } from '@/lib/data/repository';
import type { Resultado } from '@/lib/services/fulfillment';
import { operar, type Operacao } from '@/lib/services/textos';

/** versaoVista: marca do texto que a tela mostrava. Sem ela, vale como tela antiga, e nada é gravado por cima. */
export async function operarTextoAction(chave: string, operacao: Operacao, valor?: unknown, versaoVista?: string): Promise<Resultado> {
  const usuario = await requireRole(['gestao'], '/admin/configuracoes/textos');
  try {
    const r = await write((s) => operar(s, String(chave), operacao, valor, usuario.name, new Date(), String(versaoVista ?? '')));
    // Rodapé, políticas e Ajuda aparecem em toda a loja.
    if (r.ok) revalidatePath('/', 'layout');
    return r;
  } catch {
    return { ok: false, erro: 'Não foi possível gravar agora. O que você preencheu continua na tela; tente de novo.' };
  }
}
