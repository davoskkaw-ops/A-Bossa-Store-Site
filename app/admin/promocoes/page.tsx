import { exigirGestao } from '@/components/admin/access';
import { PageHead, Pendencia } from '@/components/admin/ui';
import { CouponForm } from '@/components/admin/CouponForm';
import { diaLocal } from '@/lib/services/admin-catalog';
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
    })),
    pixDescontoPercent: s.settings.pixDiscountPercent,
    acumula: s.settings.discountsAccumulate,
    entregaCents: s.settings.localDeliveryCents,
  }));

  return (
    <>
      <PageHead titulo="Promoções" texto="Cupons simples: código, percentual ou valor fixo, compra mínima e validade. Simule o total antes de ativar." />
      <Pendencia>
        Regras de Pix e acúmulo vêm de Configurações. Parcelamento e campanhas de desconto não estão nesta versão.
      </Pendencia>
      <div style={{ marginTop: 16 }}>
        <CouponForm
          cupons={dados.cupons}
          pixDescontoPercent={dados.pixDescontoPercent}
          acumula={dados.acumula}
          entregaCents={dados.entregaCents}
          agoraIso={agora.toISOString()}
        />
      </div>
    </>
  );
}
