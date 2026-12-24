import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Paginacao, Peca, Vazio, Voltar } from '@/components/admin/ui';
import { dataHora, reais } from '@/components/admin/format';
import { Icone } from '@/components/admin/icones';
import { lerPeriodo } from '@/components/admin/periodo';
import { SelectField, TextField } from '@/components/store/Field';
import { srcPrincipal } from '@/lib/domain/fotos';
import { produtoTemEstoqueBaixo, PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { comVolta, naPagina } from '@/lib/domain/listas';
import { paginar } from '@/lib/domain/paginacao';
import { availableOf } from '@/lib/domain/stock';
import { contemPalavras } from '@/lib/domain/busca';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Produtos' };

type SP = { q?: string; status?: string; estoque?: string; periodo?: string; pagina?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const POR_PAGINA = 10;

export default async function Produtos({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = um(sp.q).slice(0, 80);
  const status = um(sp.status);
  const estoque = um(sp.estoque);
  const periodo = lerPeriodo(um(sp.periodo));

  const { semProdutos, todos } = await read((s) => {
    const limiar = s.settings.lowStockThreshold;
    const filtrados = s.products
      .filter((p) => !status || p.status === status)
      .filter((p) => contemPalavras(`${p.name} ${p.brand} ${p.variants.map((v) => v.sku).join(' ')}`, q))
      .filter((p) => estoque !== 'baixo' || produtoTemEstoqueBaixo(p, limiar))
      .map((p) => ({
        id: p.id,
        name: p.name,
        src: srcPrincipal(p.images),
        preco: p.priceCents,
        brand: p.brand,
        status: p.status,
        variantes: p.variants.length,
        disponivel: p.variants.reduce((acc, v) => acc + availableOf(v), 0),
        baixo: produtoTemEstoqueBaixo(p, limiar),
        pedidos: s.orders.filter((o) => o.items.some((i) => i.productId === p.id)).length,
        atualizado: p.updatedAt,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return { semProdutos: s.products.length === 0, todos: filtrados };
  });
  const lista = paginar(todos, Number(um(sp.pagina)), POR_PAGINA);
  const query: Record<string, string> = {
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
    ...(estoque ? { estoque } : {}),
    ...(periodo ? { periodo } : {}),
  };
  const escolhas = { ...query, pagina: naPagina(lista) };

  return (
    <>
      {periodo ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : null}
      <PageHead titulo="Produtos">
        <Link className="btn btn--primary" href="/admin/produtos/novo"><Icone nome="mais" className={styles.mais} />Novo produto</Link>
      </PageHead>

      {/* A chave refaz os campos quando o filtro muda por um atalho: sem ela, a lista de opções guardaria a escolha antiga. */}
      <form key={[q, status, estoque].join('|')} method="get" role="search" className={styles.toolbar} data-colunas="" aria-label="Filtrar produtos">
        <TextField id="q" name="q" type="search" label="Título, marca ou código" defaultValue={q} />
        <SelectField id="status" name="status" label="Situação" defaultValue={status}>
          <option value="">Todas</option>
          {Object.entries(PRODUCT_STATUS_LABEL).map(([k, rotulo]) => <option key={k} value={k}>{rotulo}</option>)}
        </SelectField>
        <SelectField id="estoque" name="estoque" label="Estoque" defaultValue={estoque}>
          <option value="">Todos</option>
          <option value="baixo">Estoque baixo</option>
        </SelectField>
        {periodo ? <input type="hidden" name="periodo" value={periodo} /> : null}
        <button type="submit" className="btn">Filtrar</button>
      </form>

      <p className={styles.contagem} aria-live="polite">{lista.total} {lista.total === 1 ? 'produto' : 'produtos'}</p>

      {semProdutos ? (
        <Vazio>Nenhum produto cadastrado. <Link href="/admin/produtos/novo">Cadastrar o primeiro produto</Link></Vazio>
      ) : lista.itens.length === 0 ? (
        <Vazio>Nenhum produto com estes filtros. <Link href="/admin/produtos">Ver todos os produtos</Link></Vazio>
      ) : (
        <table className={styles.tabela}>
          <caption className="sr-only">Produtos cadastrados</caption>
          <thead>
            <tr>
              <th scope="col">Produto</th>
              <th scope="col">Situação</th>
              <th scope="col" className="num">Preço</th>
              <th scope="col" className="num">Variações</th>
              <th scope="col" className="num">Disponível</th>
              <th scope="col">Atualizado</th>
            </tr>
          </thead>
          <tbody>
            {lista.itens.map((p) => (
              <tr key={p.id}>
                <td>
                  <Peca src={p.src} nome={p.name} href={comVolta(`/admin/produtos/${p.id}`, escolhas)}>
                    {p.brand}{p.pedidos ? `, ${p.pedidos} ${p.pedidos === 1 ? 'pedido' : 'pedidos'}` : ''}
                  </Peca>
                </td>
                <td data-rotulo="Situação">
                  <span className={styles.selos}>
                    <Badge tom={p.status === 'publicado' ? 'ok' : 'neutro'}>{PRODUCT_STATUS_LABEL[p.status]}</Badge>
                    {p.baixo ? <Badge tom="alerta">Estoque baixo</Badge> : null}
                  </span>
                </td>
                <td className="num" data-rotulo="Preço">{reais(p.preco)}</td>
                <td className="num" data-rotulo="Variações">{p.variantes}</td>
                <td className="num" data-rotulo="Disponível">{p.disponivel}</td>
                <td data-rotulo="Atualizado">{dataHora(p.atualizado)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Paginacao base="/admin/produtos" pagina={lista.pagina} paginas={lista.paginas} query={query} />
    </>
  );
}
