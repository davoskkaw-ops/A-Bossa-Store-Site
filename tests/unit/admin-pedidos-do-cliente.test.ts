import { describe, expect, it } from 'vitest';
import { listarClientes, pedidosDaConta } from '@/components/admin/clientes';
import { createSeedState } from '@/lib/data/seed';
import type { StoreState } from '@/lib/data/types';
import { filtrarPedidos } from '@/lib/services/fulfillment';

/** Duas contas com o mesmo nome, cada uma com os seus pedidos. */
function comHomonimas(): StoreState {
  const s = structuredClone(createSeedState());
  const lucas = s.users.find((u) => u.id === 'u-lucas')!;
  lucas.name = 'Ana Lima';
  for (const o of s.orders) if (o.customerId === 'u-lucas') o.customerName = 'Ana Lima';
  return s;
}

describe('pedidos de uma conta', () => {
  it('homônimos não se misturam, e a lista tem a quantidade mostrada em Clientes', () => {
    const s = comHomonimas();
    expect(filtrarPedidos(s.orders, { q: 'Ana Lima' }).total).toBe(2);
    const linhas = listarClientes(s, 'ana lima');
    expect(linhas).toHaveLength(2);
    for (const c of linhas) {
      const conta = pedidosDaConta(s, c.id)!;
      expect(conta.nome).toBe('Ana Lima');
      expect(conta.pedidos.map((o) => o.customerId)).toEqual(Array(c.pedidos).fill(c.id));
    }
  });

  it('conta sem pedido tem nome e lista vazia; código desconhecido não abre nada', () => {
    const s = comHomonimas();
    s.orders = s.orders.filter((o) => o.customerId !== 'u-ana');
    expect(pedidosDaConta(s, 'u-ana')).toEqual({ nome: 'Ana Lima', email: 'ana.lima@demo.bossa.local', pedidos: [] });
    expect(pedidosDaConta(s, 'nao-existe')).toBeNull();
  });

  it('pedido de conta removida ainda abre, com o nome guardado no pedido', () => {
    const s = comHomonimas();
    s.users = s.users.filter((u) => u.id !== 'u-ana');
    expect(pedidosDaConta(s, 'u-ana')).toMatchObject({ nome: 'Ana Lima', pedidos: [expect.objectContaining({ customerId: 'u-ana' })] });
  });
});
