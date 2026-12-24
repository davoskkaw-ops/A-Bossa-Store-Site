// "Para resolver hoje" guarda as três linhas do guia (pedidos para enviar, estoque baixo e mensagens).
// O que mais pede ação vira uma só linha de apoio embaixo delas, para o quadro manter a altura do guia.
// As pendências de cadastro (canal sem endereço, lista de meios de pagamento) ficam em Avisos e no sino.

export type OutrasPendencias = { conciliacao: number; contestacoes: number; verbas: number; acesso: number };

const plural = (n: number, um: string, varios: string) => `Mais ${n} ${n === 1 ? um : varios}`;

/** Linha de apoio da Visão geral: um tipo só leva à fila dele; mais de um leva a Avisos. Nada pendente, nada aparece. */
export function outrasPendencias(p: OutrasPendencias, periodo: string): { total: number; texto: string; href: string } | null {
  const tipos = [
    { n: p.conciliacao, texto: plural(p.conciliacao, 'pagamento em conciliação', 'pagamentos em conciliação'), href: '/admin/pedidos?pagamento=conciliacao' },
    { n: p.contestacoes, texto: plural(p.contestacoes, 'cobrança em contestação', 'cobranças em contestação'), href: '/admin/pedidos?pagamento=contestacao' },
    { n: p.verbas, texto: plural(p.verbas, 'verba de campanha à espera', 'verbas de campanha à espera'), href: `/admin/financeiro/verbas?periodo=${periodo}` },
    { n: p.acesso, texto: plural(p.acesso, 'alerta de acesso', 'alertas de acesso'), href: '/admin/avisos#avisos-acesso' },
  ].filter((t) => t.n > 0);
  if (tipos.length === 0) return null;
  const total = tipos.reduce((soma, t) => soma + t.n, 0);
  if (tipos.length === 1) return { total, texto: tipos[0].texto, href: tipos[0].href };
  return { total, texto: `Mais ${total} pendências em Avisos`, href: '/admin/avisos' };
}
