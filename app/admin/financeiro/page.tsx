import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Pendencia } from '@/components/admin/ui';
import { CsvButton } from '@/components/admin/CsvButton';
import { reais } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { linhasFinanceiro, lerTaxas } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import type { PriceSuggestion } from '@/lib/domain/finance';

export const metadata = { title: 'Financeiro' };

type SP = { taxas?: string; margem?: string };
const um = (v: string | undefined) => v ?? '';

function textoSugestao(s: PriceSuggestion): string {
  if (s.status === 'ok') return reais(s.priceCents);
  return s.message;
}

export default async function Financeiro({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  const taxasTexto = um(sp.taxas) || '0';
  const margemTexto = um(sp.margem) || '0';
  const lido = lerTaxas(taxasTexto, margemTexto);
  const taxas = lido.ok ? lido.taxas : 0;
  const margem = lido.ok ? lido.margem : 0;

  const linhas = await read((s) => linhasFinanceiro(s.products.filter((p) => p.status !== 'arquivado'), taxas, margem));
  const bloqueado = !lido.ok;
  const exibidas = linhas.map((l) => ({
    ...l,
    sugestao: bloqueado ? { status: 'invalido' as const, message: lido.ok ? '' : lido.erro } : l.sugestao,
  }));
  const incompletas = linhas.filter((l) => !l.completo).length;

  return (
    <>
      <PageHead titulo="Financeiro" texto="Preço sugerido = custo ÷ (1 − taxas − margem). Lucro estimado = preço − custo − taxas. Sem custo, nada é calculado.">
        <CsvButton
          nome="financeiro-bossa.csv"
          cabecalho={['Produto', 'Status', 'Custo (R$)', 'Preço (R$)', 'Preço sugerido (R$)', 'Lucro estimado (R$)', 'Situação']}
          linhas={exibidas.map((l) => [
            l.nome,
            l.status,
            l.custoCents === null ? '' : (l.custoCents / 100).toFixed(2).replace('.', ','),
            (l.precoCents / 100).toFixed(2).replace('.', ','),
            l.sugestao.status === 'ok' ? (l.sugestao.priceCents / 100).toFixed(2).replace('.', ',') : l.sugestao.status === 'incompleto' ? 'sem custo' : 'bloqueado',
            l.lucroCents === null ? 'incompleto' : (l.lucroCents / 100).toFixed(2).replace('.', ','),
            l.completo ? 'completo' : 'incompleto',
          ])}
        />
      </PageHead>

      <form method="get" className={styles.toolbar} aria-label="Taxas e margem-alvo">
        <div className="field">
          <label className="label" htmlFor="taxas">Taxas somadas (%)</label>
          <input id="taxas" name="taxas" className="input" inputMode="decimal" defaultValue={taxasTexto} aria-describedby="taxas-ajuda" />
          <span className="hint" id="taxas-ajuda">Pagamento, plataforma e impostos, se houver. Informe o percentual real.</span>
        </div>
        <div className="field">
          <label className="label" htmlFor="margem">Margem-alvo (%)</label>
          <input id="margem" name="margem" className="input" inputMode="decimal" defaultValue={margemTexto} aria-describedby="margem-ajuda" />
          <span className="hint" id="margem-ajuda">Taxas e margem somadas precisam ser menores que 100%.</span>
        </div>
        <button type="submit" className="btn btn--primary">Recalcular</button>
      </form>

      {!lido.ok ? <div className="notice notice--erro" role="alert" style={{ marginBottom: 16 }}>{lido.erro} Os preços sugeridos ficaram bloqueados.</div> : null}

      {incompletas > 0 ? (
        <Pendencia>{incompletas} produto(s) sem custo. Lucro e preço sugerido ficam marcados como incompletos, sem estimativa.</Pendencia>
      ) : null}

      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table className="table">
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
                <td>{l.nome}<span className="muted" style={{ display: 'block', fontSize: 13 }}>{l.status}</span></td>
                <td className="num">{l.custoCents === null ? 'não informado' : reais(l.custoCents)}</td>
                <td className="num">{reais(l.precoCents)}</td>
                <td>{textoSugestao(l.sugestao)}</td>
                <td className="num">{l.lucroCents === null ? 'incompleto' : reais(l.lucroCents)}</td>
                <td>{l.completo ? <Badge tom="ok">Completo</Badge> : <Badge tom="alerta">Incompleto</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
        Frete e custos fixos não entram no lucro estimado. Pendência: integração com repasses e taxas reais do Mercado Pago.
      </p>
    </>
  );
}
