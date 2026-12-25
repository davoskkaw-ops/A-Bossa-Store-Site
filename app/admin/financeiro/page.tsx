import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, LinhaResolver, PageHead, Peca } from '@/components/admin/ui';
import { CsvButton } from '@/components/admin/CsvButton';
import { ListaComFiltros } from '@/components/admin/Lista';
import { diasDoPeriodo, lerPeriodo, PERIODO_LABEL, PERIODOS } from '@/components/admin/periodo';
import { SelectField, TextField } from '@/components/store/Field';
import { srcPrincipal } from '@/lib/domain/fotos';
import { reais } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { linhasFinanceiro, lerTaxas, PRODUCT_STATUS_LABEL, sugestaoNoCsv } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import type { FinanceEntry } from '@/lib/data/types';
import { naPagina, opcaoDoFiltro, semEstas, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { conciliarPedidos, regraLucroTexto, resumoConciliacao, resumoLancamentos, type PriceSuggestion } from '@/lib/domain/finance';
import { diaLocal } from '@/lib/services/admin-catalog';
import { verbasAguardando } from '@/lib/services/campaigns';
import { LancamentoForm } from '@/components/admin/LancamentoForm';
import { TIPO_LANCAMENTO_LABEL } from '@/lib/services/financeiro';
import { DADOS_DO_PRECO, filtrarDivergencias, filtrarLancamentos, filtrarPrecos, MOTIVOS_DE_DIVERGENCIA, nomeDoMotivo, type DadosDoPreco } from '@/lib/services/listas-da-gestao';
import Link from 'next/link';

export const metadata = { title: 'Financeiro' };

const BASE = '/admin/financeiro';
const TIPOS = Object.keys(TIPO_LANCAMENTO_LABEL) as FinanceEntry['kind'][];
const DADOS = Object.keys(DADOS_DO_PRECO) as DadosDoPreco[];

function textoSugestao(s: PriceSuggestion): string {
  if (s.status === 'ok') return reais(s.priceCents);
  // Curto na tabela: o aviso acima dela já diz onde informar a margem.
  return s.message.startsWith('Falta a margem') ? 'falta a margem-alvo' : s.message;
}

export default async function Financeiro({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const agora = new Date();
  // Cada lista tem os seus parâmetros: filtrar ou trocar a página de uma não mexe nas outras nem na conta de taxas e margem.
  const produto = textoDoFiltro(sp.produto);
  const dadosDoPreco = opcaoDoFiltro(sp.dados, DADOS);
  const lancamento = textoDoFiltro(sp.lancamento);
  const tipo = opcaoDoFiltro(sp.tipo, TIPOS);
  const periodo = lerPeriodo(textoDoFiltro(sp.periodo));
  const pedido = textoDoFiltro(sp.pedido);
  const motivo = opcaoDoFiltro(sp.motivo, MOTIVOS_DE_DIVERGENCIA);
  // Taxas e margens salvas em Configurações valem quando o formulário não traz valores.
  const salvas = await read((s) => ({
    taxas: s.settings.feesPercent ?? 0,
    margens: s.settings.marginByCategory ?? {},
  }));
  const taxasTexto = textoDoFiltro(sp.taxas) || String(salvas.taxas).replace('.', ',');
  const margemTexto = textoDoFiltro(sp.margem);
  const lido = lerTaxas(taxasTexto, margemTexto || '0');
  const taxas = lido.ok ? lido.taxas : 0;
  const margemGlobal = margemTexto && lido.ok ? lido.margem : undefined;

  const linhas = await read((s) =>
    linhasFinanceiro(
      s.products.filter((p) => p.status !== 'arquivado'),
      taxas,
      margemGlobal,
      margemTexto ? undefined : salvas.margens,
    ),
  );
  const dados = await read((s) => ({
    lancamentos: resumoLancamentos(s.financeEntries),
    todosLancamentos: s.financeEntries,
    divergencias: conciliarPedidos(s.orders),
    dinheiro: resumoConciliacao(s.orders),
    verbas: verbasAguardando(s),
    hoje: diaLocal(agora),
    fotos: Object.fromEntries(s.products.map((p) => [p.id, srcPrincipal(p.images)])),
  }));
  const bloqueado = !lido.ok;
  const exibidas = linhas.map((l) => ({
    ...l,
    sugestao: bloqueado ? { status: 'invalido' as const, message: lido.ok ? '' : lido.erro } : l.sugestao,
  }));
  const precos = filtrarPrecos(exibidas, { q: produto, dados: dadosDoPreco, pagina: Number(sp.paginaProdutos) });
  const lancamentos = filtrarLancamentos(dados.todosLancamentos, { q: lancamento, tipo, dias: periodo && diasDoPeriodo(periodo), agora, pagina: Number(sp.paginaLancamentos) });
  const divergencias = filtrarDivergencias(dados.divergencias, { q: pedido, motivo, pagina: Number(sp.paginaConciliacao) });
  const escolhas: Escolhas = {
    taxas: textoDoFiltro(sp.taxas), margem: margemTexto,
    produto, dados: dadosDoPreco, paginaProdutos: naPagina(precos),
    lancamento, tipo, periodo, paginaLancamentos: naPagina(lancamentos),
    pedido, motivo, paginaConciliacao: naPagina(divergencias),
  };
  const semCusto = linhas.filter((l) => l.custoCents === null).length;
  const semMargem = linhas.filter((l) => l.custoCents !== null && !l.completo).length;

  return (
    <>
      <PageHead titulo="Financeiro">
        <CsvButton
          nome="financeiro-bossa.csv"
          cabecalho={['Produto', 'Status', 'Custo (R$)', 'Preço (R$)', 'Preço sugerido (R$)', 'Lucro estimado (R$)', 'Situação']}
          linhas={precos.todas.map((l) => [
            l.nome,
            PRODUCT_STATUS_LABEL[l.status],
            l.custoCents === null ? '' : (l.custoCents / 100).toFixed(2).replace('.', ','),
            (l.precoCents / 100).toFixed(2).replace('.', ','),
            sugestaoNoCsv(l),
            l.lucroCents === null ? 'incompleto' : (l.lucroCents / 100).toFixed(2).replace('.', ','),
            l.completo ? 'completo' : 'incompleto',
          ])}
        />
      </PageHead>

      <section aria-labelledby="preco-titulo" className={styles.secao} style={{ marginTop: 0 }}>
        <h2 id="preco-titulo">Preço e margem</h2>
        <form method="get" className={styles.toolbar} aria-label="Taxas e margem-alvo">
          <TextField id="taxas" name="taxas" label="Taxas somadas, %" inputMode="decimal" defaultValue={taxasTexto} hint="Pagamento, plataforma e impostos." error={lido.ok ? undefined : lido.erro} />
          <TextField id="margem" name="margem" label="Margem-alvo, %" inputMode="decimal" defaultValue={margemTexto} hint="Vazio usa a margem de cada categoria." />
          {Object.entries(semEstas(escolhas, 'taxas', 'margem')).map(([nome, valor]) => (valor ? <input key={nome} type="hidden" name={nome} value={valor} /> : null))}
          <button type="submit" className="btn">Recalcular</button>
        </form>

        {semCusto + semMargem > 0 ? (
          <Aviso titulo="Faltam dados">
            {semCusto > 0 ? `${semCusto} ${semCusto === 1 ? 'produto está' : 'produtos estão'} sem custo: lucro e preço sugerido não são estimados. ` : ''}
            {semMargem > 0 ? <>{semMargem} {semMargem === 1 ? 'produto está' : 'produtos estão'} sem margem-alvo, por isso sem preço sugerido. Informe a margem acima ou <Link href="/admin/configuracoes" className={styles.link}>por categoria</Link>.</> : null}
          </Aviso>
        ) : null}

        <ListaComFiltros
          base={BASE}
          ancora="preco-titulo"
          lista={precos}
          escolhas={escolhas}
          filtros={['produto', 'dados']}
          nomePagina="paginaProdutos"
          unidade={['produto', 'produtos']}
          campos={
            <>
              <TextField id="fin-produto" name="produto" type="search" label="Produto" defaultValue={produto} />
              <SelectField id="fin-dados" name="dados" label="Dados" defaultValue={dadosDoPreco}>
                <option value="">Todos</option>
                {DADOS.map((d) => <option key={d} value={d}>{DADOS_DO_PRECO[d]}</option>)}
              </SelectField>
            </>
          }
          semDados={<>Nenhum produto cadastrado. <Link href="/admin/produtos/novo">Cadastrar um produto</Link></>}
          semResultado="Nenhum produto com estes filtros."
          verTodos="Ver todos os produtos"
        >
          <table className={styles.tabela}>
            <caption className="sr-only">Financeiro por produto</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col" className="num">Custo</th>
                <th scope="col" className="num">Preço</th>
                <th scope="col">Preço sugerido</th>
                <th scope="col" className="num">Lucro estimado</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {precos.itens.map((l) => (
                <tr key={l.id}>
                  <td><Peca src={dados.fotos[l.id]} nome={l.nome} href={`/admin/produtos/${l.id}`}>{PRODUCT_STATUS_LABEL[l.status]}</Peca></td>
                  <td className="num" data-rotulo="Custo">{l.custoCents === null ? 'não informado' : reais(l.custoCents)}</td>
                  <td className="num" data-rotulo="Preço">{reais(l.precoCents)}</td>
                  <td data-rotulo="Preço sugerido">{textoSugestao(l.sugestao)}</td>
                  <td className="num" data-rotulo="Lucro estimado">{l.lucroCents === null ? 'incompleto' : reais(l.lucroCents)}</td>
                  <td data-rotulo="Situação"><span>{l.completo ? <Badge tom="ok">Completo</Badge> : <Badge tom="alerta">Incompleto</Badge>}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </ListaComFiltros>
        <p className={styles.nota}>
          Preço sugerido = (custo + despesas por unidade) ÷ (1 − taxas − margem). {regraLucroTexto(taxas)} Os repasses do Mercado Pago ainda não entram aqui.
        </p>
      </section>

      <section aria-labelledby="lancamentos-titulo" className={styles.secao}>
        <h2 id="lancamentos-titulo">Entradas, saídas e custos</h2>
        <dl className={styles.indicadores} style={{ margin: '0 0 32px' }}>
          {([
            ['Entradas', dados.lancamentos.entradasCents],
            ['Saídas', dados.lancamentos.saidasCents],
            ['Custos fixos', dados.lancamentos.custosFixosCents],
            ['Custos variáveis', dados.lancamentos.custosVariaveisCents],
            ['Reservas', dados.lancamentos.reservasCents],
            ['Saldo livre', dados.lancamentos.saldoLivreCents],
          ] as const).map(([rotulo, valor]) => (
            <div key={rotulo} className={styles.indicador}>
              <dt className={styles.indicadorRotulo}>{rotulo}</dt>
              <dd className={styles.indicadorValor}>{reais(valor)}</dd>
            </div>
          ))}
        </dl>
        <LancamentoForm hoje={dados.hoje} />
        <ListaComFiltros
          base={BASE}
          ancora="lancamentos-titulo"
          lista={lancamentos}
          escolhas={escolhas}
          filtros={['lancamento', 'tipo', 'periodo']}
          nomePagina="paginaLancamentos"
          unidade={['lançamento', 'lançamentos']}
          campos={
            <>
              <TextField id="fin-lancamento" name="lancamento" type="search" label="Descrição" defaultValue={lancamento} />
              <SelectField id="fin-tipo" name="tipo" label="Tipo" defaultValue={tipo}>
                <option value="">Todos</option>
                {TIPOS.map((x) => <option key={x} value={x}>{TIPO_LANCAMENTO_LABEL[x]}</option>)}
              </SelectField>
              <SelectField id="fin-periodo" name="periodo" label="Período" defaultValue={periodo ?? ''}>
                <option value="">Todo o período</option>
                {PERIODOS.map((p) => <option key={p} value={p}>{PERIODO_LABEL[p]}</option>)}
              </SelectField>
            </>
          }
          semDados="Nenhum lançamento registrado."
          semResultado="Nenhum lançamento com estes filtros."
          verTodos="Ver todos os lançamentos"
        >
          <table className={styles.tabela}>
            <caption className="sr-only">Lançamentos</caption>
            <thead>
              <tr><th scope="col">Descrição</th><th scope="col">Tipo</th><th scope="col">Data</th><th scope="col" className="num">Valor</th></tr>
            </thead>
            <tbody>
              {lancamentos.itens.map((e) => (
                <tr key={e.id}>
                  <td>{e.label}</td>
                  <td data-rotulo="Tipo">{TIPO_LANCAMENTO_LABEL[e.kind]}</td>
                  <td data-rotulo="Data">{e.date.split('-').reverse().join('/')}</td>
                  <td className="num" data-rotulo="Valor">{reais(e.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ListaComFiltros>
      </section>

      <section aria-labelledby="verbas-titulo" className={styles.secao}>
        <h2 id="verbas-titulo">Verbas de campanha</h2>
        <ul className={styles.resolver}>
          <LinhaResolver
            numero={dados.verbas}
            unidade="campanhas"
            texto="Verbas à espera da sua autorização"
            apoio="Confira conta, valor e limite, ou veja as decisões recentes."
            href="/admin/financeiro/verbas"
          />
        </ul>
      </section>

      <section aria-labelledby="conciliacao-titulo" className={styles.secao}>
        <h2 id="conciliacao-titulo">Conciliação de pedidos</h2>
        <dl className={styles.indicadores} data-quatro="" style={{ margin: '0 0 12px' }}>
          {([
            ['Recebido', dados.dinheiro.recebidoCents],
            ['Devolvido', dados.dinheiro.devolvidoCents],
            ['Recebido menos devolvido', dados.dinheiro.liquidoCents],
            ['Em contestação', dados.dinheiro.emContestacaoCents],
          ] as const).map(([rotulo, valor]) => (
            <div key={rotulo} className={styles.indicador}>
              <dt className={styles.indicadorRotulo}>{rotulo}</dt>
              <dd className={styles.indicadorValor}>{reais(valor)}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.nota} style={{ marginBottom: 24 }}>Soma de todos os pedidos pagos, com frete. O valor em contestação ainda não saiu do recebido.</p>
        <ListaComFiltros
          base={BASE}
          ancora="conciliacao-titulo"
          lista={divergencias}
          escolhas={escolhas}
          filtros={['pedido', 'motivo']}
          nomePagina="paginaConciliacao"
          unidade={['divergência para conferir', 'divergências para conferir']}
          campos={
            <>
              <TextField id="fin-pedido" name="pedido" type="search" label="Número do pedido" defaultValue={pedido} />
              <SelectField id="fin-motivo" name="motivo" label="Motivo" defaultValue={motivo}>
                <option value="">Todos</option>
                {MOTIVOS_DE_DIVERGENCIA.map((m) => <option key={m} value={m}>{nomeDoMotivo(m)}</option>)}
              </SelectField>
            </>
          }
          semDados="Nenhuma divergência entre pedidos, valores e estornos."
          semResultado="Nenhuma divergência com estes filtros."
          verTodos="Ver todas as divergências"
        >
          <ul className={styles.history} aria-label="Divergências de conciliação">
            {divergencias.itens.map((d, i) => (
              <li key={`${d.orderId}-${d.tipo}-${i}`}>
                <Link href={`/admin/pedidos/${d.orderId}`} className={styles.link}>Pedido #{d.number}</Link>: {d.texto}
              </li>
            ))}
          </ul>
        </ListaComFiltros>
      </section>
    </>
  );
}
