import { normalizeText } from '@/lib/domain/catalog';
import { restanteADevolver } from '@/lib/domain/reembolso';
import type { StoreState } from '@/lib/data/types';

export interface ClienteLinha { id: string; nome: string; email: string; pedidos: number; pagoCents: number; ultimo: string }

/** Clientes com conta ou com pedido. Só a gestão chama: traz nome, e-mail e totais, sem endereço. */
export function listarClientes(s: StoreState, q = ''): ClienteLinha[] {
  const mapa = new Map<string, ClienteLinha>();
  for (const u of s.users) {
    if (u.roles.includes('cliente')) mapa.set(u.id, { id: u.id, nome: u.name, email: u.email, pedidos: 0, pagoCents: 0, ultimo: '' });
  }
  for (const o of s.orders) {
    const c = mapa.get(o.customerId) ?? {
      id: o.customerId, nome: o.customerName, email: s.users.find((u) => u.id === o.customerId)?.email ?? '', pedidos: 0, pagoCents: 0, ultimo: '',
    };
    c.pedidos += 1;
    if (o.payment.status === 'aprovado') c.pagoCents += restanteADevolver(o);
    if (o.createdAt > c.ultimo) c.ultimo = o.createdAt;
    mapa.set(o.customerId, c);
  }
  const termo = normalizeText(q);
  return [...mapa.values()]
    .filter((c) => !termo || normalizeText(`${c.nome} ${c.email}`).includes(termo))
    .sort((a, b) => b.ultimo.localeCompare(a.ultimo) || a.nome.localeCompare(b.nome, 'pt-BR'));
}
