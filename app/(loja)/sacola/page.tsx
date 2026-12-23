import type { Metadata } from 'next';
import { CartReview } from '@/components/store/CartReview';

export const metadata: Metadata = {
  title: 'Sacola',
  description: 'Revise as peças, o frete e o cupom antes de finalizar a compra.',
  robots: { index: false, follow: false },
};

export default function SacolaPage() {
  return (
    <section className="section container" aria-labelledby="sacola-titulo">
      <h1 id="sacola-titulo" className="h1">
        Sacola
      </h1>
      <div style={{ marginTop: 24 }}>
        <CartReview />
      </div>
    </section>
  );
}
