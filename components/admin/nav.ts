// Itens da barra lateral do painel. Expedição (papel 'expedicao') vê só Pedidos e Expedição.
export interface ItemNav {
  href: string;
  rotulo: string;
  /** true quando só a gestão enxerga o item. */
  so_gestao: boolean;
}

export const ITENS_NAV: ItemNav[] = [
  { href: '/admin', rotulo: 'Visão geral', so_gestao: true },
  { href: '/admin/pedidos', rotulo: 'Pedidos', so_gestao: false },
  { href: '/admin/expedicao', rotulo: 'Expedição', so_gestao: false },
  { href: '/admin/produtos', rotulo: 'Produtos', so_gestao: true },
  { href: '/admin/estoque', rotulo: 'Estoque', so_gestao: true },
  { href: '/admin/vitrine', rotulo: 'Vitrine e looks', so_gestao: true },
  { href: '/admin/promocoes', rotulo: 'Promoções', so_gestao: true },
  { href: '/admin/financeiro', rotulo: 'Financeiro', so_gestao: true },
  { href: '/admin/relatorios', rotulo: 'Relatórios', so_gestao: true },
  { href: '/admin/atendimento', rotulo: 'Atendimento', so_gestao: true },
  { href: '/admin/qualidade', rotulo: 'Qualidade', so_gestao: true },
  { href: '/admin/configuracoes', rotulo: 'Configurações', so_gestao: true },
];

