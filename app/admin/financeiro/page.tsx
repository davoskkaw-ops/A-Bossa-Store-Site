import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, LinhaResolver, PageHead, Peca, Vazio } from '@/components/admin/ui';
import { CsvButton } from '@/components/admin/CsvButton';
import { TextField } from '@/components/store/Field';
import { srcPrincipal } from '@/lib/domain/fotos';
import { reais } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { linhasFinanceiro, lerTaxas, PRODUCT_STATUS_LABEL } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { conciliarPedidos, regraLucroTexto, resumoConciliacao, resumoLancamentos, type PriceSuggestion } from '@/lib/domain/finance';
import { diaLocal } from '@/lib/services/admin-catalog';
import { verbasAguardando } from '@/lib/services/campaigns';
import { LancamentoForm } from '@/components/admin/LancamentoForm';
import { TIPO_LANCAMENTO_LABEL } from '@/lib/services/financeiro';
import Link from 'next/link';

export const metadata = { title: 'Financeiro' };

type SP = { taxas?: string; margem?: string };

const um = (v: string | undefined) => v ?? '';

function textoSugestao(s: PriceSuggestion): string {
  if (s.status === 'ok') return reais(s.priceCents);
  // Curto na tabela: o aviso acima dela já diz onde informar a margem.
  return s.message.startsWith('Falta a margem') ? 'falta a margem-alvo' : s.message;
}

export default async function Financeiro({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  // Taxas e margens salvas em Configurações valem quando o formulário não traz valores.
  const salvas = await read((s) => ({
    taxas: s.settings.feesPercent ?? 0,
    margens: s.settings.marginByCategory ?? {},
  }));
  const taxasTexto = um(sp.taxas) || String(salvas.taxas).replace('.', ',');
  const margemTexto = um(sp.margem);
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
    recentes: [...s.financeEntries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
    divergencias: conciliarPedidos(s.orders),
    dinheiro: resumoConciliacao(s.orders),
    verbas: verbasAguardando(s),
    hoje: diaLocal(new Date()),
    fotos: Object.fromEntries(s.products.map((p) => [p.id, srcPrincipal(p.images)])),
  }));
  const bloqueado = !lido.ok;
  const exibidas = linhas.map((l) => ({
    ...l,
    sugestao: bloqueado ? { status: 'invalido' as const, message: lido.ok ? '' : lido.erro } : l.sugestao,
  }));
  const semCusto = linhas.filter((l) => l.custoCents === null).length;
  const semMargem = linhas.filter((l) => l.custoCents !== null && !l.completo).length;

  return (
    <>
      <PageHead titulo="Financeiro">
        <CsvButton
          nome="financeiro-bossa.csv"
          cabecalho={['Produto', 'Status', 'Custo (R$)', 'Preço (R$)', 'Preço sugerido (R$)', 'Lucro estimado (R$)', 'Situação']}
          linhas={exibidas.map((l) => [
            l.nome,
            PRODUCT_STATUS_LABEL[l.status],
            l.custoCents === null ? '' : (l.custoCents / 100).toFixed(2).replace('.', ','),
            (l.precoCents / 100).toFixed(2).replace('.', ','),
            l.sugestao.status === 'ok' ? (l.sugestao.priceCents / 100).toFixed(2).replace('.', ',') : l.sugestao.status === 'incompleto' ? 'sem custo' : 'bloqueado',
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
          <button type="submit" className="btn">Recalcular</button>
        </form>

        {semCusto + semMargem > 0 ? (
          <Aviso titulo="Faltam dados">
            {semCusto > 0 ? `${semCusto} ${semCusto === 1 ? 'produto está' : 'produtos estão'} sem custo: lucro e preço sugerido não são estimados. ` : ''}
            {semMargem > 0 ? <>{semMargem} {semMargem === 1 ? 'produto está' : 'produtos estão'} sem margem-alvo, por isso sem preço sugerido. Informe a margem acima ou <Link href="/admin/configuracoes" className={styles.link}>por categoria</Link>.</> : null}
          </Aviso>
        ) : null}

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
            {exibidas.map((l) => (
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
        {dados.recentes.length === 0 ? (
          <Vazio>Nenhum lançamento registrado.</Vazio>
        ) : (
          <table className={styles.tabela}>
            <caption className="sr-only">Últimos lançamentos</caption>
            <thead>
              <tr><th scope="col">Descrição</th><th scope="col">Tipo</th><th scope="col">Data</th><th scope="col" className="num">Valor</th></tr>
            </thead>
            <tbody>
              {dados.recentes.map((e) => (
                <tr key={e.id}>
                  <td>{e.label}</td>
                  <td data-rotulo="Tipo">{TIPO_LANCAMENTO_LABEL[e.kind]}</td>
                  <td data-rotulo="Data">{e.date.split('-').reverse().join('/')}</td>
                  <td className="num" data-rotulo="Valor">{reais(e.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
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
        {dados.divergencias.length === 0 ? (
          <Vazio>Nenhuma divergência entre pedidos, valores e estornos.</Vazio>
        ) : (
          <>
            <p className={styles.contagem}>{dados.divergencias.length} para conferir</p>
            <ul className={styles.history} aria-label="Divergências de conciliação">
              {dados.divergencias.map((d, i) => (
                <li key={`${d.orderId}-${d.tipo}-${i}`}>
                  <Link href={`/admin/pedidos/${d.orderId}`} className={styles.link}>Pedido #{d.number}</Link>: {d.texto}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
