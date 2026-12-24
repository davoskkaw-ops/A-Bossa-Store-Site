import type { Metadata } from 'next';
import { CartReview } from '@/components/store/CartReview';
import { loadStoreSettings } from '@/components/store/data';

export const metadata: Metadata = {
  title: 'Sacola',
  description: 'Revise as peças, o frete e o cupom antes de finalizar a compra.',
  robots: { index: false, follow: false },
};

// Revisão ampliada da sacola. O título ("Sacola" com a quantidade) fica dentro de CartReview,
// porque a quantidade só existe no navegador.
export default async function SacolaPage() {
  const { pixDiscountPercent } = await loadStoreSettings();
  return (
    // Sem a largura máxima de .container: em tela larga, a sacola começa na mesma margem do cabeçalho.
    <section className="container" style={{ maxWidth: 'none' }} aria-labelledby="sacola-titulo">
      <CartReview pixDiscountPercent={pixDiscountPercent} />
    </section>
  );
}
