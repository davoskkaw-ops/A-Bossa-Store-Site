import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Paginacao, Peca, Vazio } from '@/components/admin/ui';
import { StockAdjust } from '@/components/admin/StockAdjust';
import { TextField } from '@/components/store/Field';
import { PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { filtrarEstoque, type FiltroEstoque } from '@/lib/services/estoque';
import { read } from '@/lib/data/repository';
import styles from '@/app/admin/admin.module.css';
import Link from 'next/link';

export const metadata = { title: 'Estoque' };

type SP = { q?: string; filtro?: string; pagina?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

const SITUACOES: [FiltroEstoque, string][] = [['todas', 'Todas as variações'], ['baixo', 'Estoque baixo'], ['esgotado', 'Esgotado']];

export default async function Estoque({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = um(sp.q).slice(0, 80);
  const filtro = SITUACOES.find(([chave]) => chave === um(sp.filtro))?.[0] ?? 'todas';

  const dados = await read((s) => ({
    limiar: s.settings.lowStockThreshold,
    lista: filtrarEstoque(s, { q, filtro, pagina: Number(um(sp.pagina)) }),
    // O ajuste continua com todas as variações, seja qual for o filtro da tabela.
    opcoesAjuste: s.products.flatMap((p) =>
      p.variants.map((v) => ({
        productId: p.id,
        sku: v.sku,
        label: `${p.name}, ${[v.color, v.size, v.volume].filter(Boolean).join(', ') || v.sku} (${v.sku})`,
      })),
    ),
  }));
  const { itens, total, pagina, paginas, contagens } = dados.lista;
  const query = (f: FiltroEstoque): Record<string, string> => ({ ...(q ? { q } : {}), ...(f !== 'todas' ? { filtro: f } : {}) });
  const href = (f: FiltroEstoque) => {
    const texto = new URLSearchParams(query(f)).toString();
    return `/admin/estoque${texto ? `?${texto}` : ''}`;
  };

  return (
    <>
      <PageHead titulo="Estoque" texto={`Disponível é o físico menos o reservado. O aviso de estoque baixo vale a partir de ${dados.limiar} unidades ou do estoque mínimo definido na variação.`}>
        <Link href="/admin/estoque/avisos" className={styles.linkAcao}>Avisos de reposição</Link>
        <a href="#ajustes" className={styles.linkAcao}>Ajustar estoque</a>
      </PageHead>

      <form method="get" role="search" className={styles.toolbar} aria-label="Filtrar estoque">
        <TextField key={q} id="q" name="q" type="search" label="Produto ou código" defaultValue={q} />
        {filtro !== 'todas' ? <input type="hidden" name="filtro" value={filtro} /> : null}
        <button type="submit" className="btn">Filtrar</button>
      </form>

      <nav className={styles.navRow} aria-label="Filtro de estoque">
        {SITUACOES.map(([chave, rotulo]) => (
          <Link key={chave} href={href(chave)} aria-current={filtro === chave ? 'true' : undefined}>{rotulo} ({contagens[chave]})</Link>
        ))}
      </nav>

      <p className={styles.contagem} aria-live="polite">{total} {total === 1 ? 'variação' : 'variações'}</p>

      {dados.opcoesAjuste.length === 0 ? (
        <Vazio>Nenhuma variação cadastrada. <Link href="/admin/produtos/novo">Cadastrar o primeiro produto</Link></Vazio>
      ) : itens.length === 0 ? (
        <Vazio>Nenhuma variação com estes filtros. <Link href="/admin/estoque">Ver todas as variações</Link></Vazio>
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
            {itens.map((l) => (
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
                    {l.esgotado ? <Badge tom="erro">Esgotado</Badge> : l.baixo ? <Badge tom="alerta">Estoque baixo</Badge> : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Paginacao base="/admin/estoque" pagina={pagina} paginas={paginas} query={query(filtro)} />

      <div id="ajustes" className={styles.secao}><StockAdjust variantes={dados.opcoesAjuste} /></div>
    </>
  );
}
