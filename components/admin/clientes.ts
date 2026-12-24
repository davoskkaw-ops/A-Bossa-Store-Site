import { contemPalavras } from '@/lib/domain/busca';
import { valorDaVendaCents } from '@/lib/domain/finance';
import { totalDevolvido } from '@/lib/domain/reembolso';
import type { Order, StoreState } from '@/lib/data/types';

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
    if (o.payment.status === 'aprovado') c.pagoCents += Math.max(0, valorDaVendaCents(o) - totalDevolvido(o));
    if (o.createdAt > c.ultimo) c.ultimo = o.createdAt;
    mapa.set(o.customerId, c);
  }
  return [...mapa.values()]
    .filter((c) => contemPalavras(`${c.nome} ${c.email}`, q))
    .sort((a, b) => b.ultimo.localeCompare(a.ultimo) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Pedidos de uma conta, pelo código dela: pessoas com o mesmo nome não se misturam. null = conta desconhecida. */
export function pedidosDaConta(s: StoreState, id: string): { nome: string; email?: string; pedidos: Order[] } | null {
  const pedidos = s.orders.filter((o) => o.customerId === id);
  const usuario = s.users.find((u) => u.id === id);
  const nome = usuario?.name ?? pedidos[0]?.customerName;
  return nome ? { nome, email: usuario?.email, pedidos } : null;
}
