// Itens da barra lateral do Admin da Loja. Expedição vê só Pedidos e Expedição.
export interface ItemNav {
  href: string;
  rotulo: string;
  so_gestao: boolean;
}

export const ITENS_NAV: ItemNav[] = [
  { href: '/admin', rotulo: 'Início', so_gestao: true },
  { href: '/admin/produtos', rotulo: 'Produtos', so_gestao: true },
  { href: '/admin/variantes', rotulo: 'Variantes', so_gestao: true },
  { href: '/admin/pedidos', rotulo: 'Pedidos', so_gestao: false },
  { href: '/admin/expedicao', rotulo: 'Expedição', so_gestao: false },
  { href: '/admin/clientes', rotulo: 'Clientes', so_gestao: true },
  { href: '/admin/promocoes', rotulo: 'Promoções', so_gestao: true },
  { href: '/admin/financeiro', rotulo: 'Financeiro', so_gestao: true },
  { href: '/admin/configuracoes', rotulo: 'Configurações', so_gestao: true },
];
