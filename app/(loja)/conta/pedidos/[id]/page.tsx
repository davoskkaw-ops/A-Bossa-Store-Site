import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { loadOwnOrder } from '@/components/store/data';
import { OrderDetails, formatDateTime } from '@/components/store/OrderDetails';
import { CancelOrderForm } from '@/components/store/CancelOrderForm';
import { DetalhesDoProtocolo } from '@/components/store/DetalhesDoProtocolo';
import { ExchangeForm, type ItemTrocavel } from '@/components/store/ExchangeForm';
import { RebuyButton } from '@/components/store/RebuyButton';
import { pedidoDoCliente } from '@/lib/services/atendimento';
import { opcoesDaPeca, quantidadeTrocavel, SITUACAO_PROTOCOLO, SITUACOES_TROCA, TIPO_PROTOCOLO, valorDaDevolucao } from '@/lib/domain/atendimento';
import { srcPrincipal } from '@/lib/domain/fotos';
import { DEPOIS_DA_CONFERENCIA } from '@/lib/domain/recebimento';
import styles from '@/components/store/conta.module.css';
import { Andamento, Destaque } from '../../Andamento';
import { eventosParaCliente, formatarDia, situacaoDoPedido } from '../../situacao';

export const metadata: Metadata = { title: 'Detalhes do pedido', robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;

export default async function PedidoDetalhePage({ params }: { params: Params }) {
  const { id } = await params;
  const user = await requireUser(`/conta/pedidos/${id}`);
  // Só o próprio cliente vê o pedido. Para outro id, responde como não encontrado.
  const order = await loadOwnOrder(user.id, id);
  if (!order) notFound();
  const own = await read((s) => {
    const o = pedidoDoCliente(s, user.id, id);
    if (!o) return null;
    const trocas = s.exchanges.filter((t) => t.orderId === o.id && t.userId === user.id);
    const trocaveis: ItemTrocavel[] = Array.from(new Set(o.items.map((i) => i.sku)))
      .map((sku) => {
        const item = o.items.find((i) => i.sku === sku);
        const peca = s.products.find((p) => p.id === item?.productId);
        const cor = peca?.variants.find((v) => v.sku === sku)?.color;
        const maximo = quantidadeTrocavel(o, sku, trocas);
        return {
          sku,
          nome: item?.name ?? sku,
          opcoes: item?.optionsLabel || undefined,
          // Quantas unidades há de cada opção é dado da loja: a pessoa só precisa saber se está esgotada.
          variacoes: opcoesDaPeca(s.products, item?.productId).map((v) => ({ sku: v.sku, rotulo: v.rotulo, esgotada: v.disponivel === 0 })),
          src: peca ? srcPrincipal(peca.images, cor) : undefined,
          maximo,
          devolucaoCents: Array.from({ length: maximo }, (_, n) => valorDaDevolucao(o, sku, n + 1, trocas)),
        };
      })
      .filter((i) => i.maximo > 0);
    const nomes = Object.fromEntries(o.items.map((i) => [i.sku, i.name]));
    return {
      trocas,
      trocaveis,
      nomes,
      fulfillment: o.fulfillment,
      pagoEAguardandoSeparacao: o.payment.status === 'aprovado' && o.fulfillment === 'a_separar',
    };
  });
  const situacao = situacaoDoPedido(order, new Date());
  // Pagamento em conferência: cancelar e comprar de novo esperam a decisão da loja.
  const emConferencia = !!order.recebidoDiferente;
  const podeCancelar = !emConferencia && order.paymentStatus === 'pendente' && order.fulfillment === 'a_separar';
  const podeTrocar = !!own && SITUACOES_TROCA.includes(own.fulfillment);

  return (
    <>
      <Link href="/conta/pedidos" className={`${styles.link} ${styles.voltar}`}>
        Voltar a Meus pedidos
      </Link>
      <h1 className={`h1 ${styles.tituloPedido}`}>Pedido #{order.number}</h1>
      <p className={styles.pedidoLinha}>
        <Destaque situacao={situacao} />
        <span className={styles.data}>Realizado em {formatDateTime(order.createdAt)}</span>
      </p>

      <section className={`${styles.pedido} ${styles.pedidoSo}`} aria-label="Acompanhamento">
        <Andamento order={order} situacao={situacao} semRastreio>
          {situacao.aguardaPagamento ? (
            <Link href={`/pedido/${order.id}`} className="btn btn--primary">
              {order.paymentMethod === 'pix' ? 'Abrir o código Pix' : 'Ver o pagamento'}
            </Link>
          ) : emConferencia ? (
            <p className={styles.texto}>{DEPOIS_DA_CONFERENCIA}</p>
          ) : (
            <>
              {order.podeTentarDeNovo ? (
                <Link href={`/checkout?retomar=${encodeURIComponent(order.id)}`} className="btn btn--primary">
                  Tentar de novo
                </Link>
              ) : null}
              <RebuyButton orderId={order.id} />
            </>
          )}
        </Andamento>
      </section>

      <OrderDetails order={{ ...order, events: eventosParaCliente(order.events, own?.nomes ?? {}) }} />

      {own && own.trocas.length > 0 ? (
        <section aria-labelledby="trocas-pedido" className={styles.secao}>
          <h2 id="trocas-pedido" className="h3">
            Trocas e devoluções deste pedido
          </h2>
          <ul className={styles.lista}>
            {own.trocas.map((t) => (
              <li key={t.id} className={styles.linhaDupla}>
                <div>
                  <span className={styles.protocolo}>
                    {TIPO_PROTOCOLO[t.kind ?? 'troca']}, protocolo {t.protocolo}
                  </span>
                  <p>
                    {own.nomes[t.sku] ?? t.sku}, {t.qty === 1 ? '1 unidade' : `${t.qty} unidades`}
                  </p>
                  <p className={styles.data}>
                    Pedida em {formatarDia(t.createdAt)}. Motivo: {t.motivo}
                  </p>
                  <DetalhesDoProtocolo protocolo={t} />
                </div>
                <span className="badge">{SITUACAO_PROTOCOLO[t.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div id="troca" className={styles.secao} data-sem-traco={!!own && own.trocas.length > 0}>
        {podeTrocar ? (
          <ExchangeForm orderId={order.id} itens={own!.trocaveis} />
        ) : (
          <>
            <h2 className="h3">Trocas e devoluções</h2>
            <p className={styles.texto}>Ficam disponíveis depois da entrega do pedido.</p>
          </>
        )}
      </div>

      {podeCancelar ? (
        <div className={styles.secao}>
          <CancelOrderForm orderId={order.id} />
        </div>
      ) : order.isOpen && own?.pagoEAguardandoSeparacao ? (
        <section className={styles.secao} aria-labelledby="cancelar-pago">
          <h2 id="cancelar-pago" className="h3">
            Cancelar pedido
          </h2>
          <p className={styles.texto}>
            Este pedido já foi pago. Para cancelar e receber o valor de volta, fale com o{' '}
            <Link href="/ajuda">atendimento</Link>.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="ajuda-pedido" className={styles.secao}>
        <h2 id="ajuda-pedido" className="h3">
          Precisa de ajuda?
        </h2>
        <p className={styles.texto}>
          Trocas e devoluções seguem as regras publicadas. Para dúvidas sobre este pedido, fale com o atendimento.
        </p>
        <div className={styles.acoes}>
          <Link href="/ajuda" className={styles.link}>
            Falar com o atendimento
          </Link>
          <Link href="/politicas/trocas" className={styles.link}>
            Regras de troca e devolução
          </Link>
        </div>
      </section>
    </>
  );
}
