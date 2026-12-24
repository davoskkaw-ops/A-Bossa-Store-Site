import { exigirGestao } from '@/components/admin/access';
import { PageHead } from '@/components/admin/ui';
import { CouponForm } from '@/components/admin/CouponForm';
import { ART_KINDS, ART_LABEL, diaLocal } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';

export const metadata = { title: 'Promoções' };

export default async function Promocoes() {
  await exigirGestao();
  const agora = new Date();
  const dados = await read((s) => ({
    cupons: s.coupons.map((c) => ({
      code: c.code,
      percent: c.percent,
      fixedCents: c.fixedCents,
      minSubtotalCents: c.minSubtotalCents,
      expiresAt: c.expiresAt,
      active: c.active,
      validade: diaLocal(new Date(c.expiresAt)),
      inicio: c.startsAt ? diaLocal(new Date(c.startsAt)) : '',
      limitePorCliente: c.perCustomerLimit === undefined ? '' : String(c.perCustomerLimit),
      categorias: c.categories ?? [],
    })),
    pixDescontoPercent: s.settings.pixDiscountPercent,
    acumula: s.settings.discountsAccumulate,
    entregaCents: s.settings.localDeliveryCents,
    taxasPercent: s.settings.feesPercent ?? 0,
    parcelas: s.settings.installments,
  }));

  return (
    <>
      <PageHead titulo="Promoções" texto="Simule o total e a margem antes de ativar um cupom." />
        <CouponForm
          cupons={dados.cupons}
          pixDescontoPercent={dados.pixDescontoPercent}
          acumula={dados.acumula}
          entregaCents={dados.entregaCents}
          taxasPercent={dados.taxasPercent}
          parcelas={dados.parcelas}
          agoraIso={agora.toISOString()}
          categorias={ART_KINDS.map((k) => ({ chave: k, rotulo: ART_LABEL[k] }))}
        />
    </>
  );
}
