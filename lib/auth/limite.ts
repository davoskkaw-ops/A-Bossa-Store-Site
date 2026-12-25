// Endereço de quem faz o pedido e o limite dos pedidos de código, comum ao cadastro e à nova senha.
import 'server-only';
import { headers } from 'next/headers';
import { read, write } from '@/lib/data/repository';
import { recusaPorLimite, registrarTentativa } from '@/lib/services/limite-de-acesso';
import type { EmissaoCodigo } from '@/lib/services/verificacao-email';
import { enderecoValido } from './endereco';

/** A Cloudflare informa o endereço em cf-connecting-ip. Sem endereço em formato válido, todos dividem o mesmo limite. */
export function enderecoIp(h: Headers): string {
  const ip = (h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0])?.trim();
  return ip && enderecoValido(ip) ? ip : 'local';
}

export async function ipDoPedido(): Promise<string> {
  return enderecoIp(await headers());
}

/**
 * Pede um código se o endereço ainda pode. Conta o pedido aceito e o que respondeu sobre o e-mail (já existe conta);
 * não conta quem só precisa esperar o intervalo de reenvio.
 */
export async function pedirCodigoComLimite(pedir: () => Promise<EmissaoCodigo>): Promise<EmissaoCodigo> {
  const ip = await ipDoPedido();
  const recusa = await read((s) => recusaPorLimite(s, ip, 'codigo', new Date()));
  if (recusa) return { ok: false, error: recusa.error, reenvioEmSegundos: recusa.segundos };
  const emissao = await pedir();
  if (emissao.ok || emissao.reenvioEmSegundos === undefined) await write((s) => registrarTentativa(s, ip, 'codigo', new Date()));
  return emissao;
}
