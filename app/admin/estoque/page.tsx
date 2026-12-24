import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Peca, Vazio } from '@/components/admin/ui';
import { StockAdjust } from '@/components/admin/StockAdjust';
import { estoqueVendido, PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { srcPrincipal } from '@/lib/domain/fotos';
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
          src: srcPrincipal(p.images, v.color),
          status: p.status,
          sku: v.sku,
          opcoes: [v.color, v.size, v.volume].filter(Boolean).join(', '),
          fisico: v.stock,
          reservado: v.reserved,
          disponivel,
          vendido: estoqueVendido(s, v.sku),
          baixo: p.status === 'publicado' && disponivel <= limiar,
        };
      }),
    );
    return { limiar, linhas, opcoesAjuste: linhas.map((l) => ({ productId: l.productId, sku: l.sku, label: `${l.produto}, ${l.opcoes || l.sku} (${l.sku})` })) };
  });
  const visiveis = soBaixo ? dados.linhas.filter((l) => l.baixo) : dados.linhas;

  return (
    <>
      <PageHead titulo="Estoque" texto={`Disponível é o físico menos o reservado. O aviso de estoque baixo vale a partir de ${dados.limiar} unidades.`}>
        <a href="#ajustes" className={styles.linkAcao}>Ajustar estoque</a>
      </PageHead>

      <nav className={styles.navRow} aria-label="Filtro de estoque">
        <Link href="/admin/estoque" aria-current={soBaixo ? undefined : 'true'}>Todas as variações</Link>
        <Link href="/admin/estoque?filtro=baixo" aria-current={soBaixo ? 'true' : undefined}>Estoque baixo ({dados.linhas.filter((l) => l.baixo).length})</Link>
      </nav>

      {visiveis.length === 0 ? (
        <Vazio>Nenhuma variação com estoque baixo.</Vazio>
      ) : (
        <table className={styles.tabela}>
          <caption className="sr-only">Estoque por variação</caption>
          <thead>
            <tr>
              <th scope="col">Produto</th>
              <th scope="col">Código</th>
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
                <td><Peca src={l.src} nome={l.produto}>{l.opcoes}</Peca></td>
                <td data-rotulo="Código">{l.sku}</td>
                <td className="num" data-rotulo="Físico">{l.fisico}</td>
                <td className="num" data-rotulo="Reservado">{l.reservado}</td>
                <td className="num" data-rotulo="Disponível">{l.disponivel}</td>
                <td className="num" data-rotulo="Vendido">{l.vendido}</td>
                <td data-rotulo="Situação">
                  <span className={styles.selos}>
                    <Badge tom={l.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[l.status]}</Badge>
                    {l.baixo ? <Badge tom="alerta">Estoque baixo</Badge> : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div id="ajustes" className={styles.secao}><StockAdjust variantes={dados.opcoesAjuste} /></div>
    </>
  );
}
