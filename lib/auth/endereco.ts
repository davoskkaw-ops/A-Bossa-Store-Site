// Formato do endereço de quem faz o pedido. O cabeçalho é escrito por quem está do outro lado: texto livre não passa.
import { isIP } from 'node:net';

/** IPv4 ou IPv6. O sufixo de zona (%...) aceita qualquer texto e não existe em endereço público: fica de fora. */
export function enderecoValido(ip: string): boolean {
  return !ip.includes('%') && isIP(ip) !== 0;
}
