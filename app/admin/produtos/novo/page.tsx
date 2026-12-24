import { exigirGestao } from '@/components/admin/access';
import { PageHead, Voltar } from '@/components/admin/ui';
import { ProductForm } from '@/components/admin/ProductForm';
import { FORMULARIO_VAZIO } from '@/components/admin/defaults';

export const metadata = { title: 'Novo produto' };

export default async function NovoProduto() {
  await exigirGestao();
  return (
    <>
      <Voltar href="/admin/produtos">Produtos</Voltar>
      <PageHead titulo="Novo produto" texto="Salve como rascunho e publique quando preço, variações e fotos estiverem prontos." />
      <ProductForm modo="novo" inicial={FORMULARIO_VAZIO} />
    </>
  );
}
