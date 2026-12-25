import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, PageHead, Voltar } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { ProductForm } from '@/components/admin/ProductForm';
import { ProductActions } from '@/components/admin/ProductActions';
import styles from '@/app/admin/admin.module.css';
import { read } from '@/lib/data/repository';
import { fotoParaAbertura, recortePreparado } from '@/lib/domain/abertura';
import { enderecoDeVolta } from '@/lib/domain/listas';
import { PRODUCT_STATUS_LABEL, temVersaoAnterior, ultimaReposicao, type ProdutoInput } from '@/lib/services/admin-catalog';
import { historicoDaPeca } from '@/lib/services/historico';

export const metadata = { title: 'Editar produto' };

const fixo = (cents: number | undefined) => (cents === undefined ? '' : (cents / 100).toFixed(2).replace('.', ','));

export default async function EditarProduto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ volta?: string }> }) {
  const { id } = await params;
  await exigirGestao();

  const v = await read((s) => {
    const p = s.products.find((x) => x.id === id);
    if (!p) return null;
    const recorte = fotoParaAbertura(p);
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      priceCents: p.priceCents,
      costCents: p.costCents,
      temVersao: temVersaoAnterior(s, `Produto ${p.id}:`),
      reposicao: ultimaReposicao(s, `Produto ${p.id}:`),
      temPedidos: s.orders.some((o) => o.items.some((i) => i.productId === p.id)),
      pedidos: s.orders.filter((o) => o.items.some((i) => i.productId === p.id)).length,
      historico: historicoDaPeca(s, p.id),
      naLoja: { preparado: recortePreparado(s, p), destaque: s.hero.some((h) => h.productId === p.id) },
      inicial: {
        id: p.id,
        name: p.name,
        brand: p.brand,
        description: p.description,
        details: p.details.join('\n'),
        care: p.care,
        fit: p.fit ?? '',
        olfactoryFamily: p.olfactoryFamily ?? '',
        material: p.material ?? '',
        diameterMm: p.diameterMm === undefined ? '' : String(p.diameterMm),
        category: p.category as ProdutoInput['category'],
        department: p.department,
        unisex: p.unisex,
        isNew: p.isNew,
        tags: p.tags.join(', '),
        optionKeys: p.optionKeys,
        priceText: fixo(p.priceCents),
        costText: fixo(p.costCents),
        unitExpenseText: fixo(p.unitExpenseCents),
        needsProtection: !!p.needsProtection,
        status: p.status,
        variants: p.variants.map((x) => ({
          sku: x.sku,
          color: x.color ?? '',
          size: x.size ?? '',
          volume: x.volume ?? '',
          stock: x.stock,
          estoqueMostrado: x.stock,
          weightText: x.weightGrams === undefined ? '' : String(x.weightGrams),
          dimensionsText: x.dimensionsCm ? `${x.dimensionsCm.length}x${x.dimensionsCm.width}x${x.dimensionsCm.height}` : '',
          minStockText: x.minStock === undefined ? '' : String(x.minStock),
        })),
        images: p.images.filter((im) => !im.paraAbertura).map((im) => ({ alt: im.alt, art: im.art, kind: im.kind, placeholder: im.placeholder, src: im.src, color: im.color ?? '', recorte: !!im.recorte, width: im.width, height: im.height, autorizada: !!im.autorizada })),
        recorte: recorte ? { alt: recorte.alt, src: recorte.src, color: recorte.color ?? '', width: recorte.width, height: recorte.height, autorizada: !!recorte.autorizada } : null,
        motivoEstoque: '',
      },
    };
  });
  if (!v) notFound();

  return (
    <>
      <Voltar href={enderecoDeVolta('/admin/produtos', (await searchParams).volta)}>Produtos</Voltar>
      <PageHead titulo={v.name} texto={`Preço ${reais(v.priceCents)}. Custo ${v.costCents === undefined ? 'não informado' : reais(v.costCents)}. ${v.pedidos} ${v.pedidos === 1 ? 'pedido' : 'pedidos'}.`}>
        <Badge tom={v.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[v.status]}</Badge>
      </PageHead>

      {v.costCents === undefined ? <Aviso titulo="Falta o custo">O lucro desta peça fica incompleto na visão geral e no financeiro.</Aviso> : null}

      <ProductForm modo="editar" produtoId={v.id} inicial={v.inicial} reposicao={v.reposicao} naLoja={v.naLoja} />
      <ProductActions id={v.id} status={v.status} temVersao={v.temVersao} temPedidos={v.temPedidos} />

      <section className={styles.secao} aria-labelledby="historico-produto">
        <h2 id="historico-produto">Histórico</h2>
        {v.historico.length === 0 ? <p style={{ margin: 0 }}>Nenhuma alteração registrada.</p> : (
          <ol className={styles.history}>
            {v.historico.map((e, idx) => (
              <li key={`${e.at}-${idx}`}><time dateTime={e.at}>{dataHora(e.at)}, {e.actor}</time>{e.text}</li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
