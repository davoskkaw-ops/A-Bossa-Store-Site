// Qualidade e alertas da gestão (P-52, P-54). Função pura sobre o estado: lista achados, sem alterar nada.
import type { Look, Order, Product, StoreState } from '@/lib/data/types';
import { avisosDaAbertura } from './abertura';
import { campoDosLinks, NOME_DO_CANAL, pendenciasDosLinks } from './textos';
import { LINKS_PADRAO } from './textos-padrao';

export type AreaQualidade = 'catalogo' | 'vitrine' | 'seo' | 'pedidos' | 'textos';
export type SeveridadeQualidade = 'alta' | 'media' | 'baixa';

export interface AchadoQualidade {
  area: AreaQualidade;
  severidade: SeveridadeQualidade;
  item: string;
  detalhe: string;
  /** Tela onde a correção é feita. */
  href: string;
}

const DIA_MS = 86_400_000;
const SITUACOES_FILA: Order['fulfillment'][] = ['a_separar', 'em_separacao', 'embalado'];

/** Pago, sem conciliação pendente e ainda não enviado (mesma regra da fila de expedição). */
function emFilaExpedicao(o: Order): boolean {
  return o.payment.status === 'aprovado' && !o.reconciliationNeeded && SITUACOES_FILA.includes(o.fulfillment);
}
/** Distância relativa abaixo da qual dois marcadores de um look são considerados sobrepostos. */
const LIMIAR_SOBREPOSICAO = 0.04;

function produtoAchados(p: Product): AchadoQualidade[] {
  const out: AchadoQualidade[] = [];
  const href = `/admin/produtos/${p.id}`;
  const base = { area: 'catalogo' as const, item: p.name || p.id, href };
  if (!p.name.trim()) out.push({ ...base, severidade: 'alta', detalhe: 'Título vazio.' });
  if (!p.description.trim()) out.push({ ...base, severidade: 'media', detalhe: 'Descrição vazia.' });
  if (p.images.length === 0) out.push({ ...base, severidade: 'alta', detalhe: 'Sem fotos.' });
  if (p.images.some((i) => i.placeholder)) out.push({ ...base, severidade: 'media', detalhe: 'Foto provisória ainda sem substituição.' });
  if (p.images.some((i) => !i.placeholder && !i.alt.trim())) {
    out.push({ ...base, severidade: 'media', detalhe: 'Foto sem texto alternativo.' });
  }
  if (p.costCents === undefined) out.push({ ...base, severidade: 'media', detalhe: 'Custo ausente: lucro estimado incompleto.' });
  if (p.variants.some((v) => v.weightGrams === undefined || !v.dimensionsCm)) {
    out.push({ ...base, severidade: 'baixa', detalhe: 'Peso ou dimensões ausentes em uma ou mais variações.' });
  }
  return out;
}

function lookAchados(look: Look, produtos: Product[]): AchadoQualidade[] {
  const out: AchadoQualidade[] = [];
  const href = `/admin/vitrine/looks/${look.id}`;
  const base = { area: 'vitrine' as const, item: look.title || look.id, href };
  for (const h of look.hotspots) {
    const p = produtos.find((x) => x.id === h.productId);
    if (!p || p.status !== 'publicado') {
      out.push({ ...base, severidade: 'alta', detalhe: `Marcador ${h.n} aponta para produto inativo ou inexistente.` });
    }
    if (p && h.color && !p.variants.some((v) => v.color === h.color)) {
      out.push({ ...base, severidade: 'media', detalhe: `Número ${h.n}: a cor ${h.color} não existe mais em ${p.name}. Escolha outra cor.` });
    }
  }
  for (let i = 0; i < look.hotspots.length; i++) {
    for (let j = i + 1; j < look.hotspots.length; j++) {
      const a = look.hotspots[i];
      const b = look.hotspots[j];
      if (Math.abs(a.x - b.x) < LIMIAR_SOBREPOSICAO && Math.abs(a.y - b.y) < LIMIAR_SOBREPOSICAO) {
        out.push({ ...base, severidade: 'media', detalhe: `Marcadores ${a.n} e ${b.n} estão sobrepostos.` });
      }
    }
  }
  if (look.published && !look.mobileChecked) {
    out.push({ ...base, severidade: 'media', detalhe: 'Publicado sem conferência da versão móvel.' });
  }
  return out;
}

/** Vale o que está publicado: a loja leva ao Fale conosco enquanto falta um endereço, e a pendência só aparece aqui. */
function textosAchados(textos: StoreState['textos']): AchadoQualidade[] {
  const { semEndereco, meiosSemConferencia } = pendenciasDosLinks(textos?.links?.publicado ?? LINKS_PADRAO);
  const out: AchadoQualidade[] = semEndereco.map((c) => ({
    area: 'textos',
    severidade: 'media',
    item: NOME_DO_CANAL[c],
    detalhe: 'Sem endereço: o link do rodapé leva ao Fale conosco.',
    href: campoDosLinks(c),
  }));
  if (meiosSemConferencia) {
    out.push({
      area: 'textos',
      severidade: 'alta',
      item: 'Meios de pagamento',
      detalhe: 'Lista de meios de pagamento ainda não conferida com a conta do Mercado Pago.',
      href: campoDosLinks('meios-de-pagamento'),
    });
  }
  return out;
}

export interface OpcoesQualidade {
  /** Dias sem avanço para um pedido pago ser considerado parado. */
  diasPedidoParado?: number;
}

/** Varredura completa. Cada achado aponta a tela onde a correção acontece. */
export function auditarQualidade(
  state: Pick<StoreState, 'products' | 'looks' | 'orders' | 'textos' | 'hero' | 'heroDraft' | 'heroCutouts'>,
  now: Date,
  opts: OpcoesQualidade = {},
): AchadoQualidade[] {
  const diasParado = opts.diasPedidoParado ?? 3;
  const achados: AchadoQualidade[] = [];
  const publicados = state.products.filter((p) => p.status === 'publicado');

  for (const p of publicados) {
    achados.push(...produtoAchados(p));
    if (!p.slug.trim()) {
      achados.push({
        area: 'seo',
        severidade: 'alta',
        item: p.name || p.id,
        detalhe: 'Produto publicado sem endereço (slug), fora do mapa do site.',
        href: `/admin/produtos/${p.id}`,
      });
    }
  }
  for (const { item, detalhe, severidade, href } of avisosDaAbertura(state)) achados.push({ area: 'vitrine', item, detalhe, severidade, href });
  for (const look of state.looks) achados.push(...lookAchados(look, state.products));

  achados.push(...textosAchados(state.textos));

  const limite = now.getTime() - diasParado * DIA_MS;
  for (const o of state.orders) {
    if (o.reconciliationNeeded) {
      achados.push(pedidoAchado(o, 'alta', 'Pagamento em conciliação.'));
    } else if (emFilaExpedicao(o) && new Date(o.updatedAt).getTime() < limite) {
      achados.push(pedidoAchado(o, 'alta', `Parado há mais de ${diasParado} dias na expedição.`));
    }
  }
  return achados;
}

function pedidoAchado(o: Order, severidade: AchadoQualidade['severidade'], detalhe: string): AchadoQualidade {
  return {
    area: 'pedidos',
    severidade,
    item: `Pedido #${o.number}`,
    detalhe,
    href: `/admin/pedidos/${o.id}`,
  };
}

export const ORDEM_SEVERIDADE: Record<SeveridadeQualidade, number> = { alta: 0, media: 1, baixa: 2 };
