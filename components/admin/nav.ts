// Itens da barra lateral do painel, na ordem do guia. Expedição (papel 'expedicao') vê só Pedidos e Expedição.
import type { NomeIcone } from './icones';

export interface ItemNav {
  href: string;
  rotulo: string;
  icone: NomeIcone;
  /** true quando só a gestão enxerga o item. */
  so_gestao: boolean;
}

export const ITENS_NAV: ItemNav[] = [
  { href: '/admin', rotulo: 'Visão geral', icone: 'casa', so_gestao: true },
  { href: '/admin/pedidos', rotulo: 'Pedidos', icone: 'sacola', so_gestao: false },
  { href: '/admin/expedicao', rotulo: 'Expedição', icone: 'caixa', so_gestao: false },
  { href: '/admin/produtos', rotulo: 'Produtos', icone: 'etiqueta', so_gestao: true },
  { href: '/admin/estoque', rotulo: 'Estoque', icone: 'estoque', so_gestao: true },
  { href: '/admin/clientes', rotulo: 'Clientes', icone: 'pessoas', so_gestao: true },
  { href: '/admin/financeiro', rotulo: 'Financeiro', icone: 'barras', so_gestao: true },
  { href: '/admin/promocoes', rotulo: 'Promoções', icone: 'desconto', so_gestao: true },
  { href: '/admin/atendimento', rotulo: 'Atendimento', icone: 'conversa', so_gestao: true },
  { href: '/admin/vitrine', rotulo: 'Vitrine', icone: 'loja', so_gestao: true },
  { href: '/admin/relatorios', rotulo: 'Relatórios', icone: 'folha', so_gestao: true },
  { href: '/admin/qualidade', rotulo: 'Qualidade', icone: 'selo', so_gestao: true },
  { href: '/admin/configuracoes', rotulo: 'Configurações', icone: 'engrenagem', so_gestao: true },
];
