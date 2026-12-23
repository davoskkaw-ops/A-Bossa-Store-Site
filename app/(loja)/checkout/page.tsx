import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { paymentsMode } from '@/lib/payments/provider';
import { CheckoutFlow } from '@/components/store/CheckoutFlow';
import { loadAccountAddresses, loadStoreSettings } from '@/components/store/data';
import styles from '@/components/store/store.module.css';

export const metadata: Metadata = {
  title: 'Finalizar compra',
  robots: { index: false, follow: false },
};

export default async function CheckoutPage() {
  const user = await getSessionUser();
  const [addresses, settings, account] = await Promise.all([
    user ? loadAccountAddresses(user.id) : Promise.resolve([]),
    loadStoreSettings(),
    user ? read((s) => s.users.find((u) => u.id === user.id)?.name ?? user.name) : Promise.resolve(''),
  ]);

  return (
    <section className="section container" aria-labelledby="checkout-titulo">
      <p className="eyebrow">Compra</p>
      <h1 id="checkout-titulo" className="h1">
        Finalizar compra
      </h1>
      <p className="muted">Você pode concluir como visitante. A conta continua disponível se preferir entrar.</p>
      <div className={styles.checkoutWrap}>
        <CheckoutFlow
          userName={account}
          userEmail={user?.email ?? ''}
          guest={!user}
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
        />
      </div>
    </section>
  );
}
