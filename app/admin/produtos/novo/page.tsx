import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { PageHead } from '@/components/admin/ui';
import { ProductForm } from '@/components/admin/ProductForm';
import { FORMULARIO_VAZIO } from '@/components/admin/defaults';

export const metadata = { title: 'Novo produto' };

export default async function NovoProduto() {
  await exigirGestao();
  return (
    <>
      <p style={{ margin: '0 0 8px' }}><Link href="/admin/produtos">← Produtos</Link></p>
      <PageHead titulo="Novo produto" texto="Comece como rascunho. Publique quando título, preço, variações e imagens estiverem prontos." />
      <ProductForm modo="novo" inicial={FORMULARIO_VAZIO} temVersao={false} />
    </>
  );
}
