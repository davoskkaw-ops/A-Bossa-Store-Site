import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { paymentsMode } from '@/lib/payments/provider';
import { linhasDoPedido, pixEmAberto, podeTentarDeNovo } from '@/lib/domain/tentativas';
import { pedidoDoCliente } from '@/lib/services/atendimento';
import { fotosNoCorpoPorSku } from '@/components/cart/miniatura';
import { CheckoutFlow, type RetomadaView } from '@/components/store/CheckoutFlow';
import { loadAccountAddresses, loadPublishedProducts, loadStoreSettings } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Finalizar compra',
  robots: { index: false, follow: false },
};

type Busca = Promise<Record<string, string | string[] | undefined>>;

/**
 * Nova tentativa (guia, página 13) no mesmo pedido: do próprio cliente, recusado, vencido ou com o Pix ainda aberto
 * (para trocar a forma de pagamento). Devolve só o que o checkout precisa para não pedir tudo de novo. Um pedido que
 * não aceita mais tentativa abre na própria página, com a situação dele.
 */
async function carregarRetomada(userId: string, orderId: string): Promise<RetomadaView | null> {
  const r = await read((s) => {
    const o = pedidoDoCliente(s, userId, orderId);
    if (!o) return null;
    const aberto = pixEmAberto(o, new Date());
    if (!aberto && !podeTentarDeNovo(o)) return 'encerrado';
    return {
      orderId: o.id,
      aberto,
      orderNumber: o.number,
      name: o.customerName,
      phone: o.customerPhone ?? '',
      address: {
        cep: o.address.cep,
        street: o.address.street,
        number: o.address.number,
        complement: o.address.complement,
        district: o.address.district,
        city: o.address.city,
        uf: o.address.uf,
      },
      retirada: !!o.pickup,
      method: o.payment.method,
      parcelas: o.payment.installments ?? 1,
      cupom: o.requestedCoupon ?? o.couponCode ?? '',
      subtotalCents: o.subtotalCents,
      lines: linhasDoPedido(o),
    };
  });
  if (r === 'encerrado') redirect(`/pedido/${orderId}`);
  return r;
}

export default async function CheckoutPage({ searchParams }: { searchParams: Busca }) {
  const busca = await searchParams;
  const retomar = typeof busca.retomar === 'string' && busca.retomar.length <= 60 ? busca.retomar : '';
  const user = await requireUser(retomar ? `/checkout?retomar=${encodeURIComponent(retomar)}` : '/checkout');
  const [addresses, settings, account, produtos, retomada] = await Promise.all([
    loadAccountAddresses(user.id),
    loadStoreSettings(),
    read((s) => s.users.find((u) => u.id === user.id)?.name ?? user.name),
    loadPublishedProducts(),
    retomar ? carregarRetomada(user.id, retomar) : Promise.resolve(null),
  ]);

  return (
    <CheckoutFlow
      userId={user.id}
      userName={account}
      userEmail={user.email}
      addresses={addresses.map((a) => ({
        id: a.id,
        label: a.label,
        cep: a.cep,
        street: a.street,
        number: a.number,
        complement: a.complement,
        district: a.district,
        city: a.city,
        uf: a.uf,
      }))}
      paymentMode={paymentsMode(process.env)}
      pixDiscountPercent={settings.pixDiscountPercent}
      formas={settings.formas}
      fotosNoCorpo={fotosNoCorpoPorSku(produtos)}
      retirada={settings.retirada}
      retomada={retomada}
    />
  );
}
