import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Pendencia, Vazio } from '@/components/admin/ui';
import { StockAdjust } from '@/components/admin/StockAdjust';
import { estoqueVendido, PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { availableOf } from '@/lib/domain/stock';
import styles from '@/app/admin/admin.module.css';
import Link from 'next/link';

export const metadata = { title: 'Estoque' };

export default async function Estoque({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const soBaixo = sp.filtro === 'baixo';

  const dados = await read((s) => {
    const limiar = s.settings.lowStockThreshold;
    const linhas = s.products.flatMap((p) =>
      p.variants.map((v) => {
        const disponivel = availableOf(v);
        return {
          productId: p.id,
          produto: p.name,
          status: p.status,
          sku: v.sku,
          opcoes: [v.color, v.size, v.volume].filter(Boolean).join(' · '),
          fisico: v.stock,
          reservado: v.reserved,
          disponivel,
          vendido: estoqueVendido(s, v.sku),
          baixo: p.status === 'publicado' && disponivel <= limiar,
        };
      }),
    );
    return { limiar, linhas, opcoesAjuste: linhas.map((l) => ({ productId: l.productId, sku: l.sku, label: `${l.produto} · ${l.opcoes || l.sku} (${l.sku})` })) };
  });
  const visiveis = soBaixo ? dados.linhas.filter((l) => l.baixo) : dados.linhas;

  return (
    <>
      <PageHead titulo="Estoque" texto="Disponível é o físico menos o reservado por pagamentos em aberto. Vendido conta pedidos pagos. Cada ajuste pede motivo e responsável." />

      <div className={styles.navRow}>
        <Link className="btn btn--small" href="/admin/estoque" aria-current={soBaixo ? undefined : 'true'}>Todas as variações</Link>
        <Link className="btn btn--small" href="/admin/estoque?filtro=baixo" aria-current={soBaixo ? 'true' : undefined}>Só estoque baixo</Link>
      </div>

      <Pendencia>
        O mínimo é global ({dados.limiar} unidades, em Configurações). Mínimo por variação ainda não existe no modelo de dados.
      </Pendencia>

      {visiveis.length === 0 ? (
        <Vazio>Nenhuma variação com estoque baixo no momento.</Vazio>
      ) : (
        <div className="table-wrap" style={{ marginTop: 12 }}>
          <table className="table">
            <caption className="sr-only">Estoque por variação</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">SKU</th>
                <th scope="col" className="num">Físico</th>
                <th scope="col" className="num">Reservado</th>
                <th scope="col" className="num">Disponível</th>
                <th scope="col" className="num">Vendido</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((l) => (
                <tr key={l.sku}>
                  <td>{l.produto}{l.opcoes ? <span className="muted" style={{ display: 'block', fontSize: 13 }}>{l.opcoes}</span> : null}</td>
                  <td>{l.sku}</td>
                  <td className="num">{l.fisico}</td>
                  <td className="num">{l.reservado}</td>
                  <td className="num">{l.disponivel}</td>
                  <td className="num">{l.vendido}</td>
                  <td>
                    <Badge tom={l.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[l.status]}</Badge>
                    {l.baixo ? <> <Badge tom="alerta">Estoque baixo</Badge></> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="section" style={{ paddingTop: 32 }} aria-labelledby="ajustes">
        <h2 id="ajustes" className="h2" style={{ fontSize: 30, marginBottom: 16 }}>Ajustes</h2>
        <StockAdjust variantes={dados.opcoesAjuste} />
      </section>
    </>
  );
}
