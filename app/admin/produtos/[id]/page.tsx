import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Pendencia } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { ProductForm } from '@/components/admin/ProductForm';
import { ProductActions } from '@/components/admin/ProductActions';
import styles from '@/app/admin/admin.module.css';
import { read } from '@/lib/data/repository';
import { PRODUCT_STATUS_LABEL, temVersaoAnterior, textoAuditoria, type ProdutoInput } from '@/lib/services/admin-catalog';

export const metadata = { title: 'Editar produto' };

const fixo = (cents: number | undefined) => (cents === undefined ? '' : (cents / 100).toFixed(2).replace('.', ','));

export default async function EditarProduto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await exigirGestao();

  const v = await read((s) => {
    const p = s.products.find((x) => x.id === id);
    if (!p) return null;
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      priceCents: p.priceCents,
      costCents: p.costCents,
      temVersao: temVersaoAnterior(s, `Produto ${p.id}:`),
      temPedidos: s.orders.some((o) => o.items.some((i) => i.productId === p.id)),
      pedidos: s.orders.filter((o) => o.items.some((i) => i.productId === p.id)).length,
      historico: s.audit
        .filter((e) => e.text.startsWith(`Produto ${p.id}:`) || (e.area === 'estoque' && p.variants.some((x) => e.text.startsWith(`${x.sku}:`) || e.text.startsWith(`Estoque ${x.sku}:`) || e.text.startsWith(`Lote ${x.sku}:`))))
        .slice(-15)
        .reverse()
        .map((e) => ({ at: e.at, actor: e.actor, text: textoAuditoria(e.text) })),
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
        status: p.status,
        variants: p.variants.map((x) => ({
          sku: x.sku,
          color: x.color ?? '',
          size: x.size ?? '',
          volume: x.volume ?? '',
          stock: x.stock,
          weightText: x.weightGrams === undefined ? '' : String(x.weightGrams),
          dimensionsText: x.dimensionsCm ? `${x.dimensionsCm.length}x${x.dimensionsCm.width}x${x.dimensionsCm.height}` : '',
          minStockText: x.minStock === undefined ? '' : String(x.minStock),
        })),
        images: p.images.map((im) => ({ alt: im.alt, art: im.art, kind: im.kind, placeholder: im.placeholder })),
        motivoEstoque: '',
      },
    };
  });
  if (!v) notFound();

  return (
    <>
      <p style={{ margin: '0 0 8px' }}><Link href="/admin/produtos">← Produtos</Link></p>
      <PageHead titulo={v.name} texto={`Preço ${reais(v.priceCents)} · Custo ${v.costCents === undefined ? 'não informado' : reais(v.costCents)} · Pedidos: ${v.pedidos}`}>
        <Badge tom={v.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[v.status]}</Badge>
      </PageHead>

      {v.costCents === undefined ? <Pendencia>Custo ausente: o lucro deste produto fica marcado como incompleto no Financeiro e no Visão geral.</Pendencia> : null}
      {v.temPedidos ? (
        <p className="hint" style={{ marginBottom: 16 }}>Este produto já tem pedidos. Não pode ser apagado; arquive-o se sair de venda.</p>
      ) : null}

      <ProductForm modo="editar" produtoId={v.id} inicial={v.inicial} temVersao={v.temVersao} />

      <ProductActions id={v.id} status={v.status} temVersao={v.temVersao} temPedidos={v.temPedidos} />

      <section className="panel" style={{ marginTop: 24 }} aria-labelledby="historico-produto">
        <h2 id="historico-produto" className="h3" style={{ fontSize: 22 }}>Histórico</h2>
        {v.historico.length === 0 ? <p className="muted">Nenhuma alteração registrada ainda.</p> : (
          <ol className={styles.history} style={{ marginTop: 8 }}>
            {v.historico.map((e, idx) => (
              <li key={`${e.at}-${idx}`}><time dateTime={e.at}>{dataHora(e.at)} · {e.actor}</time>{e.text}</li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
