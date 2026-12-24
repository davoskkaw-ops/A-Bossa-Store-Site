// Histórico recente de Configurações, histórico de cada peça e o que cada papel lê de um pedido. A auditoria guarda códigos internos; a tela mostra os nomes que a equipe reconhece.
import type { AuditEntry, Exchange, Order, OrderEvent, StoreState } from '@/lib/data/types';
import { formatBRL } from '@/lib/domain/money';
import { textoAuditoria } from './admin-catalog';
import { FORMAT_LABEL } from './content';

/** Troca só o começo do registro, onde fica o código: o motivo escrito pela equipe não é tocado. */
function porExtenso(state: StoreState, texto: string): string {
  const opcao = (sku: string) => {
    for (const p of state.products) {
      const v = p.variants.find((x) => x.sku === sku);
      if (v) return [p.name, v.color, v.size, v.volume].filter(Boolean).join(', ');
    }
    return null;
  };
  const peca = (id: string) => {
    const job = state.contentJobs.find((j) => j.id === id);
    const produto = job && state.products.find((p) => p.id === job.productId);
    return produto ? `de ${produto.name} (${FORMAT_LABEL[job.format]})` : 'removida';
  };
  return texto
    .replace(/^Produto (p-[\w-]+)/, (_, id) => `Produto ${state.products.find((p) => p.id === id)?.name || 'removido'}`)
    .replace(/^Look (look-[\w-]+)/, (_, id) => `Look ${state.looks.find((l) => l.id === id)?.title || 'removido'}`)
    .replace(/^Campanha (camp-[\w-]+)/, (_, id) => `Campanha ${state.campaigns.find((c) => c.id === id)?.name || 'removida'}`)
    .replace(/^Tarefa job-[\w-]+/, 'Tarefa')
    .replace(/^(Peça|Agendamento da peça|Publicação da peça) (job-[\w-]+)/, (_, inicio, id) => `${inicio} ${peca(id)}`)
    .replace(/^(Estoque |Lote )?([^\s:]+)(?=: )/, (tudo, tipo, sku) => {
      const nome = opcao(sku);
      if (!nome) return tudo;
      return tipo === 'Lote ' ? `Estoque em lote de ${nome}` : tipo ? `Estoque de ${nome}` : nome;
    })
    .replace(/^Resposta ao atendimento (\S+)\.$/, (_, id) => {
      const protocolo = state.messages.find((m) => m.id === id)?.protocolo;
      return protocolo ? `Resposta ao atendimento ${protocolo}.` : 'Resposta ao atendimento.';
    })
    // Lançamentos anteriores ao registro em reais.
    .replace(/^(Lançamento financeiro: .*), (\d+) centavos em (\d{4})-(\d\d)-(\d\d)\.$/, (_, inicio, valor, ano, mes, dia) => `${inicio}, ${formatBRL(Number(valor))} em ${dia}/${mes}/${ano}.`);
}

function quem(state: StoreState, actor: string): string {
  if (!actor.startsWith('cliente:')) return actor;
  return state.users.find((u) => `cliente:${u.id}` === actor)?.name ?? 'Cliente';
}

const legivel = (state: StoreState) => (e: AuditEntry): AuditEntry => ({ ...e, actor: quem(state, e.actor), text: porExtenso(state, textoAuditoria(e.text)) });

export function historicoRecente(state: StoreState, limite = 40): AuditEntry[] {
  return state.audit.slice(-limite).reverse().map(legivel(state));
}

/** Mudanças da peça e do estoque de cada variação dela, da mais nova para a mais antiga. */
export function historicoDaPeca(state: StoreState, id: string, limite = 15): AuditEntry[] {
  const skus = state.products.find((p) => p.id === id)?.variants.map((v) => v.sku) ?? [];
  const daPeca = (e: AuditEntry) =>
    e.text.startsWith(`Produto ${id}:`) || (e.area === 'estoque' && skus.some((sku) => ['', 'Estoque ', 'Lote '].some((tipo) => e.text.startsWith(`${tipo}${sku}:`))));
  return state.audit.filter(daPeca).slice(-limite).reverse().map(legivel(state));
}

/** Troca cada valor em dinheiro de um texto escrito à mão. Quem não é da gestão entende que ali havia um valor. */
export function semValores(texto: string): string {
  return texto.replace(/R\$\s*\d[\d.]*(,\d+)?/g, '(valor visto só pela gestão)');
}

/** Histórico do pedido conforme o papel. A gestão lê tudo; os outros não recebem anotações da gestão, avisos de pagamento nem valores. */
export function historicoDoPedido(o: Pick<Order, 'events'>, gestao: boolean): Pick<OrderEvent, 'at' | 'actor' | 'text'>[] {
  return o.events
    .filter((e) => gestao || (e.actor !== 'pagamento' && !e.soGestao))
    .map((e) => ({ at: e.at, actor: e.actor, text: gestao ? e.text : e.semValor ?? semValores(e.text) }));
}

/** Protocolo de troca ou devolução conforme o papel: fora da gestão, sem o valor a devolver. */
export function protocoloPorPapel(t: Exchange, gestao: boolean): Exchange {
  if (gestao) return t;
  const { refundCents: _valor, ...resto } = t;
  return { ...resto, motivo: semValores(t.motivo), updates: t.updates?.map((u) => ({ ...u, text: u.text && semValores(u.text) })) };
}
