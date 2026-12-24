// Aviso de reposição (guia, página 9; prompt, seção 10): quem encontra uma opção esgotada deixa o e-mail e autoriza
// o aviso. Quando a opção volta, a mensagem fica pronta na caixa de saída: a loja ainda não tem serviço de e-mail e
// nada é enviado.
import type { Product, RestockRequest, StoreState, Variant } from '@/lib/data/types';
import { normalizeText } from '@/lib/domain/catalog';
import { srcPrincipal } from '@/lib/domain/fotos';
import { paginar, type Pagina } from '@/lib/domain/paginacao';
import { availableOf } from '@/lib/domain/stock';
import { textosDeEmail } from '@/lib/domain/textos-email';
import { AVISOS_PADRAO } from '@/lib/domain/textos-padrao';
import { isValidEmail, normalizeEmail } from '@/lib/domain/validation';
import { modeloEmailReposicao } from './emails-reposicao';

/** Tamanho máximo de um endereço de e-mail. */
const EMAIL_MAX = 254;
/** Pedidos em espera por e-mail: contém o abuso e cabe em qualquer uso real. */
export const MAX_AVISOS_PENDENTES = 20;

export interface PedidoDeAviso {
  productId: string;
  sku: string;
  email: string;
  autorizado: boolean;
  /** Frase que a pessoa leu ao marcar. Diferente da publicada = a página estava aberta desde antes da mudança. */
  frase?: string;
  userId?: string;
}

export type RespostaDeAviso =
  | { ok: true; email: string }
  | { ok: false; campo: 'opcao' | 'email' | 'autorizacao'; erro: string; frase?: string };

const aguarda = (r: RestockRequest) => !r.emailPreparedAt;

function acharOpcao(state: StoreState, r: Pick<RestockRequest, 'productId' | 'variantId'>): { produto?: Product; variante?: Variant } {
  const produto = state.products.find((p) => p.id === r.productId);
  return { produto, variante: produto?.variants.find((v) => v.sku === r.variantId) };
}

const opcaoDe = (v: Variant | undefined, separador: string) => (v ? [v.color, v.size, v.volume].filter(Boolean).join(separador) : '');

/** Guarda o pedido. O mesmo e-mail não repete a mesma variação: o segundo pedido confirma o que já existe. */
export function pedirAvisoReposicao(state: StoreState, pedido: PedidoDeAviso, now: Date): RespostaDeAviso {
  const produto = state.products.find((p) => p.id === pedido.productId && p.status === 'publicado');
  const variante = produto?.variants.find((v) => v.sku === pedido.sku);
  if (!produto || !variante) return { ok: false, campo: 'opcao', erro: 'Esta opção não está mais na loja.' };
  if (availableOf(variante) > 0) {
    return { ok: false, campo: 'opcao', erro: 'Esta opção voltou ao estoque. Atualize a página para comprar.' };
  }
  const email = normalizeEmail(pedido.email);
  if (!isValidEmail(email) || email.length > EMAIL_MAX) {
    return { ok: false, campo: 'email', erro: 'Informe um e-mail válido, como nome@exemplo.com.' };
  }
  if (!pedido.autorizado) {
    return { ok: false, campo: 'autorizacao', erro: 'Marque a autorização para receber o aviso.' };
  }
  const { autorizacao } = state.textos?.avisos?.publicado ?? AVISOS_PADRAO;
  if (pedido.frase !== undefined && pedido.frase !== autorizacao) {
    return { ok: false, campo: 'autorizacao', erro: 'A frase de autorização mudou. Leia a nova e marque de novo.', frase: autorizacao };
  }
  const pedidos = (state.restockRequests ??= []);
  const emEspera = pedidos.filter((r) => r.email === email && aguarda(r));
  if (emEspera.some((r) => r.variantId === variante.sku)) return { ok: true, email };
  if (emEspera.length >= MAX_AVISOS_PENDENTES) {
    return { ok: false, campo: 'email', erro: `Você já pediu aviso para ${MAX_AVISOS_PENDENTES} peças. Quando uma delas voltar, você poderá pedir outro.` };
  }
  pedidos.push({
    id: `rep-${Math.random().toString(36).slice(2, 8)}${now.getTime().toString(36).slice(-4)}`,
    productId: produto.id,
    variantId: variante.sku,
    email,
    authorization: autorizacao,
    userId: pedido.userId,
    createdAt: now.toISOString(),
  });
  return { ok: true, email };
}

/** Variações da peça que este e-mail pediu e que ainda não voltaram. */
export function avisosPedidosPor(state: StoreState, email: string, productId: string): string[] {
  const alvo = normalizeEmail(email);
  return (state.restockRequests ?? []).filter((r) => r.email === alvo && r.productId === productId && aguarda(r)).map((r) => r.variantId);
}

/**
 * Deixa pronta a mensagem de cada pedido cuja opção voltou a ter unidade disponível, uma vez por pedido. Roda depois de
 * toda escrita e antes de toda leitura (lib/data/repository.ts): entrada, ajuste, devolução ou reserva vencida, tanto faz
 * por onde a unidade voltou.
 */
export function prepararAvisosDeReposicao(state: StoreState, now: Date): void {
  for (const r of state.restockRequests ?? []) {
    if (!aguarda(r)) continue;
    const { produto, variante } = acharOpcao(state, r);
    if (produto?.status !== 'publicado' || !variante || availableOf(variante) <= 0) continue;
    const m = modeloEmailReposicao(
      { nome: produto.name, opcao: opcaoDe(variante, ' · '), precoCents: produto.priceCents, slug: produto.slug },
      textosDeEmail(state).reposicao,
    );
    (state.restockEmails ??= []).push({
      requestId: r.id,
      productId: r.productId,
      variantId: r.variantId,
      to: r.email,
      subject: m.assunto,
      html: m.html,
      text: m.texto,
      status: 'nao_enviada',
      createdAt: now.toISOString(),
    });
    r.emailPreparedAt = now.toISOString();
  }
}

// ---------------------------------------------------------------- Lista da gestão

export type SituacaoDoAviso = 'aguardando' | 'preparado';

export interface LinhaDeAviso {
  /** Identifica a linha no endereço da página. */
  chave: string;
  productId: string;
  peca: string;
  src?: string;
  opcao: string;
  pedidos: number;
  primeiro: string;
  ultimo: string;
  situacao: SituacaoDoAviso;
}

const chaveDe = (r: RestockRequest) => `${r.variantId}:${aguarda(r) ? 'aguardando' : 'preparado'}`;

/** Uma linha por opção e situação, da mais recente à mais antiga. Não leva e-mail de ninguém. */
export function listarAvisos(
  state: StoreState,
  f: { q: string; situacao: SituacaoDoAviso | 'todas'; pagina?: number },
): Pagina<LinhaDeAviso> & { contagens: Record<SituacaoDoAviso | 'todas', number> } {
  const linhas = new Map<string, LinhaDeAviso>();
  for (const r of state.restockRequests ?? []) {
    const chave = chaveDe(r);
    const l = linhas.get(chave);
    if (l) {
      l.pedidos += 1;
      if (r.createdAt < l.primeiro) l.primeiro = r.createdAt;
      if (r.createdAt > l.ultimo) l.ultimo = r.createdAt;
      continue;
    }
    const { produto, variante } = acharOpcao(state, r);
    linhas.set(chave, {
      chave,
      productId: r.productId,
      peca: produto?.name ?? 'Peça removida',
      src: produto ? srcPrincipal(produto.images, variante?.color) : undefined,
      opcao: opcaoDe(variante, ', '),
      pedidos: 1,
      primeiro: r.createdAt,
      ultimo: r.createdAt,
      situacao: aguarda(r) ? 'aguardando' : 'preparado',
    });
  }
  const termo = normalizeText(f.q);
  const achadas = [...linhas.values()]
    .filter((l) => !termo || normalizeText(`${l.peca} ${l.opcao}`).includes(termo))
    .sort((a, b) => b.ultimo.localeCompare(a.ultimo));
  const de = (s: SituacaoDoAviso) => achadas.filter((l) => l.situacao === s);
  return {
    ...paginar(f.situacao === 'todas' ? achadas : de(f.situacao), f.pagina, 10),
    contagens: { todas: achadas.length, aguardando: de('aguardando').length, preparado: de('preparado').length },
  };
}

/** Quem pediu, da linha que a gestão abriu. */
export function pedidosDoAviso(state: StoreState, chave: string): Pick<RestockRequest, 'id' | 'email' | 'createdAt' | 'emailPreparedAt'>[] {
  return (state.restockRequests ?? [])
    .filter((r) => chaveDe(r) === chave)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, email, createdAt, emailPreparedAt }) => ({ id, email, createdAt, emailPreparedAt }));
}
