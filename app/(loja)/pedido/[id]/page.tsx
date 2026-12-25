import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { formatBRL } from '@/lib/domain/money';
import { DEPOIS_DA_CONFERENCIA, fraseDoRecebimento } from '@/lib/domain/recebimento';
import { toSnapshot, variantLabel } from '@/lib/domain/snapshot';
import { canSimulatePayment } from '@/lib/integrations/payment-preview';
import { expireOverduePix } from '@/lib/services/payments';
import { fotosNoCorpoPorSku, miniaturaDoResumo } from '@/components/cart/miniatura';
import { ClearCartWhenPaid } from '@/components/store/ClearCartWhenPaid';
import { CopyButton } from '@/components/store/CopyButton';
import { loadOwnOrder, loadPublishedProducts } from '@/components/store/data';
import {
  EntregaDoPedido,
  HistoricoDoPedido,
  ItensDoPedido,
  TotaisDoPedido,
  formatDateTime,
} from '@/components/store/OrderDetails';
import { SimularPagamento } from '@/components/store/SimularPagamento';
import s from '@/components/store/checkout.module.css';
import { AcompanharPagamento } from './AcompanharPagamento';
import { andamentoDoPago, fraseDoCancelado, situacaoDoPedido } from '../../conta/situacao';

export const metadata: Metadata = {
  title: 'Pedido',
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

// Página do pedido logo depois da compra (prompt, seção 13; guia, página 13, "Resposta").
// A situação vem sempre do servidor: nada aqui declara o pagamento aprovado antes da confirmação real.
export default async function PedidoPage({ params, searchParams }: { params: Params; searchParams: Busca }) {
  const { id } = await params;
  const { aberto } = await searchParams;
  const user = await requireUser(`/pedido/${id}`);
  // Consulta: Pix que passou do prazo vira expirado antes de a tela mostrar a situação.
  await expireOverduePix(new Date());
  const [order, produtos] = await Promise.all([loadOwnOrder(user.id, id), loadPublishedProducts()]);
  if (!order) notFound();

  const recebido = order.recebidoDiferente;
  const pendente = order.paymentStatus === 'pendente' && !recebido;
  const pixVencido = !!order.pixExpiresAt && new Date(order.pixExpiresAt).getTime() < Date.now();
  const pixAberto = pendente && order.paymentMethod === 'pix' && !!order.pixCopyPaste && !pixVencido;
  const encerradoSemPagar = order.paymentStatus === 'expirado' || (pendente && order.paymentMethod === 'pix' && pixVencido);
  // Pedido cancelado antes de pagar também fica com o pagamento "expirado".
  const { podeTentarDeNovo, cancelado } = order;

  // Miniaturas no mesmo desenho do resumo do checkout: a peça na cor comprada.
  const noCorpo = fotosNoCorpoPorSku(produtos);
  const miniaturas = order.items.map((i) => {
    const peca = i.slug ? produtos.find((p) => p.slug === i.slug) : undefined;
    const variante = peca?.variants.find((v) => variantLabel(v) === (i.optionsLabel || 'Único'));
    return miniaturaDoResumo(peca ? toSnapshot(peca) : undefined, i.optionsLabel, variante ? noCorpo[variante.sku] : undefined);
  });

  // Mesmos nomes de entrega de Minha conta (Confirmado, Em preparação, Em transporte, Entregue).
  const entrega = situacaoDoPedido(order, new Date()).entrega.texto;
  const tomDoPagamento = order.paymentStatus === 'aprovado' ? 'ok' : order.paymentStatus === 'recusado' ? 'erro' : undefined;

  return (
    <div className={`${s.pagina} ${s.pedidoPagina}`}>
      <div className={s.pedidoTopo}>
        <header className={s.pedidoCabecalho}>
          <h1 id="pedido-titulo" className="h1">
            Pedido #{order.number}
          </h1>
          <p className={s.pedidoData}>Realizado em {formatDateTime(order.createdAt)}.</p>
        </header>

        <dl className={s.situacao} aria-label="Situação do pedido">
          <div>
            <dt>Pagamento</dt>
            <dd data-tom={tomDoPagamento}>{order.paymentLabel}</dd>
          </div>
          <div>
            <dt>Entrega</dt>
            <dd>{entrega}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{formatBRL(order.totalCents)}</dd>
          </div>
        </dl>

        <section className={s.estado} aria-labelledby="estado-titulo">
          {aberto === '1' && (pendente || recebido) ? (
            <p className={`notice ${s.aviso}`} role="status">
              {recebido ? 'Esta compra já tem um pagamento em conferência.' : 'Esta compra já estava esperando o pagamento.'} Você
              está no mesmo pedido e nada foi cobrado de novo.
            </p>
          ) : null}
          {recebido ? (
            <>
              <h2 id="estado-titulo" className="h2">
                Pagamento em conferência
              </h2>
              <p>{fraseDoRecebimento(recebido.recebidoCents, recebido.totalCents)}</p>
              <p>{DEPOIS_DA_CONFERENCIA}</p>
              <p>Não faça outro pagamento deste pedido enquanto isso.</p>
            </>
          ) : pixAberto ? (
            <>
              <h2 id="estado-titulo" className="h2">
                Pague com Pix
              </h2>
              <p>
                Leia o QR Code no app do seu banco ou copie o código. O pedido só é confirmado depois que o pagamento
                for aprovado.
              </p>
              <div className={s.pix}>
                {order.pixQrCodeImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={order.pixQrCodeImage} alt="QR Code do Pix deste pedido" width={216} height={216} className={s.qr} />
                ) : null}
                <div className={s.pixCodigo}>
                  <label htmlFor="pix-codigo">Pix Copia e Cola</label>
                  <textarea id="pix-codigo" className={s.codigo} readOnly rows={3} value={order.pixCopyPaste} />
                  <CopyButton text={order.pixCopyPaste ?? ''} label="Copiar código Pix" />
                  {order.pixExpiresAt ? (
                    <p className={s.validade}>
                      Válido até <strong>{formatDateTime(order.pixExpiresAt)}</strong>.
                    </p>
                  ) : null}
                </div>
              </div>
              <AcompanharPagamento texto="Aguardando a confirmação do pagamento. Esta página se atualiza sozinha." />
            </>
          ) : encerradoSemPagar ? (
            <>
              <h2 id="estado-titulo" className="h2">
                {cancelado
                  ? 'Pedido cancelado'
                  : order.paymentMethod === 'pix'
                    ? 'O prazo do Pix terminou'
                    : 'Pedido encerrado sem pagamento'}
              </h2>
              <p>
                {cancelado
                  ? fraseDoCancelado(order)
                  : 'Nada foi cobrado. Você pode tentar de novo neste mesmo pedido, com os itens e os dados de entrega já preenchidos.'}
              </p>
            </>
          ) : pendente && order.paymentMethod === 'cartao' ? (
            <>
              <h2 id="estado-titulo" className="h2">
                Pagamento em processamento
              </h2>
              <p>A operadora do cartão ainda não respondeu. Nada é separado nem enviado antes da aprovação.</p>
              <AcompanharPagamento texto="Aguardando a resposta do cartão. Esta página se atualiza sozinha." />
            </>
          ) : pendente ? (
            <>
              <h2 id="estado-titulo" className="h2">
                Aguardando pagamento
              </h2>
              <p>O pedido só é confirmado depois que o pagamento for aprovado.</p>
              <AcompanharPagamento texto="Aguardando a confirmação do pagamento. Esta página se atualiza sozinha." />
            </>
          ) : order.paymentStatus === 'aprovado' ? (
            <>
              <h2 id="estado-titulo" className="h2">
                Pagamento aprovado
              </h2>
              <p>
                Recebemos o pagamento do pedido #{order.number}. {andamentoDoPago(order)}
              </p>
            </>
          ) : order.paymentStatus === 'recusado' ? (
            <>
              <h2 id="estado-titulo" className="h2">
                Pagamento recusado
              </h2>
              <p>
                O pagamento não foi aprovado e nada foi cobrado. Você pode tentar de novo neste mesmo pedido, com os
                itens e os dados de entrega já preenchidos.
              </p>
            </>
          ) : (
            <>
              <h2 id="estado-titulo" className="h2">
                Pagamento estornado
              </h2>
              <p>
                {order.devolvidoCents !== order.totalCents ? `Devolvemos ${formatBRL(order.devolvidoCents)}, o valor que recebemos neste pedido.` : 'O estorno deste pedido foi registrado.'} O valor volta pela mesma forma de pagamento, no prazo do banco ou
                da operadora.
              </p>
            </>
          )}

          {podeTentarDeNovo ? (
            <div className={s.estadoAcoes}>
              <Link href={`/checkout?retomar=${encodeURIComponent(order.id)}`} className="btn btn--primary">
                Tentar de novo
              </Link>
            </div>
          ) : pixAberto ? (
            <div className={s.estadoAcoes}>
              <Link href={`/checkout?retomar=${encodeURIComponent(order.id)}`} className={s.voltar}>
                Trocar a forma de pagamento
              </Link>
            </div>
          ) : null}
        </section>
      </div>

      <aside className={s.pedido} aria-labelledby="seu-pedido-titulo">
        <h2 id="seu-pedido-titulo" className={`h2 ${s.pedidoTitulo}`}>
          Seu pedido
        </h2>
        <ItensDoPedido order={order} miniaturas={miniaturas} />
        <TotaisDoPedido order={order} />
      </aside>

      <div className={s.pedidoBase}>
        <EntregaDoPedido order={order} />
        <HistoricoDoPedido order={order} />

        <div className={s.rodapePedido}>
          <Link href="/conta/pedidos" className="btn">
            Ver meus pedidos
          </Link>
          <Link href="/" className={s.voltar}>
            Continuar comprando
          </Link>
        </div>

        {pendente && canSimulatePayment(process.env) ? <SimularPagamento orderId={order.id} /> : null}
      </div>

      <ClearCartWhenPaid orderId={order.id} paid={order.paymentStatus === 'aprovado'} linhas={order.linhas} />
    </div>
  );
}
