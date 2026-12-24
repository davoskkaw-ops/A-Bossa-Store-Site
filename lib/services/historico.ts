// Histórico recente de Configurações. A auditoria guarda códigos internos; a tela mostra os nomes que a equipe reconhece.
import type { AuditEntry, StoreState } from '@/lib/data/types';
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
    .replace(/^(Lançamento financeiro: .*), (\d+) centavos em (\d{4})-(\d\d)-(\d\d)\.$/, (_, inicio, valor, ano, mes, dia) => `${inicio}, ${formatBRL(Number(valor))} em ${dia}/${mes}/${ano}.`);
}

function quem(state: StoreState, actor: string): string {
  if (!actor.startsWith('cliente:')) return actor;
  return state.users.find((u) => `cliente:${u.id}` === actor)?.name ?? 'Cliente';
}

export function historicoRecente(state: StoreState, limite = 40): AuditEntry[] {
  return state.audit.slice(-limite).reverse().map((e) => ({ ...e, actor: quem(state, e.actor), text: porExtenso(state, textoAuditoria(e.text)) }));
}
