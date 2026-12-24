import { fotosDasTarefas, fotosDosProdutos } from '@/app/estudio/dados';
import { exigirGestao } from '@/components/admin/access';
import { FilaDeVerbas } from '@/components/admin/FilaDeVerbas';
import { dataHora, reais } from '@/components/admin/format';
import { ListaComFiltros } from '@/components/admin/Lista';
import { diasDoPeriodo, lerPeriodo, PERIODO_LABEL, PERIODOS } from '@/components/admin/periodo';
import { Badge, PageHead, Voltar } from '@/components/admin/ui';
import { SelectField, TextField } from '@/components/store/Field';
import { naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { CHANNEL_NAME, verbasParaDecidir } from '@/lib/services/campaigns';
import { filtrarVerbasDecididas, filtrarVerbasPedidas } from '@/lib/services/listas-da-gestao';
import styles from '../../admin.module.css';

export const metadata = { title: 'Verbas de campanha' };

const BASE = '/admin/financeiro/verbas';
const CONTAS = Object.values(CHANNEL_NAME);

// O estúdio prepara a campanha e pede; a gestão confere conta, valor e limite e decide aqui.
export default async function Verbas({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  // "periodo" é o da Visão geral, só para voltar a ela. O período das decisões tem nome próprio.
  const periodo = lerPeriodo(textoDoFiltro(sp.periodo));
  const campanha = textoDoFiltro(sp.campanha);
  const conta = opcaoDoFiltro(sp.conta, CONTAS);
  const decidida = textoDoFiltro(sp.decidida);
  const contaDecidida = opcaoDoFiltro(sp.contaDecidida, CONTAS);
  const decisao = opcaoDoFiltro(sp.decisao, ['autorizada', 'recusada'] as const);
  const quando = lerPeriodo(textoDoFiltro(sp.quando));
  const [{ aguardando, decididas }, fotosPecas, fotosCriativos] = await Promise.all([verbasParaDecidir(process.env), fotosDosProdutos(), fotosDasTarefas()]);
  const fila = filtrarVerbasPedidas(aguardando, { q: campanha, conta, pagina: Number(sp.pagina) });
  const decisoes = filtrarVerbasDecididas(decididas, { q: decidida, conta: contaDecidida, decisao, dias: quando && diasDoPeriodo(quando), agora: new Date(), pagina: Number(sp.paginaDecididas) });
  const escolhas: Escolhas = { periodo, campanha, conta, pagina: naPagina(fila), decidida, contaDecidida, decisao, quando, paginaDecididas: naPagina(decisoes) };

  return (
    <>
      {periodo ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : <Voltar href="/admin/financeiro">Financeiro</Voltar>}
      <PageHead titulo="Verbas de campanha" texto="Pedidos do estúdio que esperam a sua decisão. Autorizar libera o valor, mas não ativa a campanha nem gasta nada." />
      <FilaDeVerbas
        key={`${campanha}|${conta}|${textoDoFiltro(sp.pagina)}`}
        lista={{ total: fila.total, deTotal: fila.deTotal, pagina: fila.pagina, paginas: fila.paginas }}
        escolhas={escolhas}
        contas={CONTAS}
        verbas={fila.itens.map((v) => ({
          ...v,
          foto: v.productId ? fotosPecas.get(v.productId) : undefined,
          fotoCriativo: v.criativo ? fotosCriativos.get(v.criativo.jobId) : undefined,
        }))}
      />

      <section aria-labelledby="decididas-titulo" className={styles.secao}>
        <h2 id="decididas-titulo">Decisões</h2>
        <ListaComFiltros
          base={BASE}
          ancora="decididas-titulo"
          lista={decisoes}
          escolhas={escolhas}
          filtros={['decidida', 'contaDecidida', 'decisao', 'quando']}
          nomePagina="paginaDecididas"
          unidade={['decisão', 'decisões']}
          campos={
            <>
              <TextField id="dec-busca" name="decidida" type="search" label="Campanha, responsável ou motivo" defaultValue={decidida} />
              <SelectField id="dec-conta" name="contaDecidida" label="Conta" defaultValue={contaDecidida}>
                <option value="">Todas</option>
                {CONTAS.map((c) => <option key={c} value={c}>{c}</option>)}
              </SelectField>
              <SelectField id="dec-decisao" name="decisao" label="Decisão" defaultValue={decisao}>
                <option value="">Todas</option>
                <option value="autorizada">Autorizada</option>
                <option value="recusada">Recusada</option>
              </SelectField>
              <SelectField id="dec-quando" name="quando" label="Período" defaultValue={quando ?? ''}>
                <option value="">Todo o período</option>
                {PERIODOS.map((p) => <option key={p} value={p}>{PERIODO_LABEL[p]}</option>)}
              </SelectField>
            </>
          }
          semDados="Nenhuma verba decidida ainda."
          semResultado="Nenhuma decisão com estes filtros."
          verTodos="Ver todas as decisões"
        >
          <table className={styles.tabela}>
            <caption className="sr-only">Verbas autorizadas e recusadas</caption>
            <thead>
              <tr>
                <th scope="col">Campanha</th>
                <th scope="col">Conta</th>
                <th scope="col" className="num">Valor por dia</th>
                <th scope="col">Decisão</th>
                <th scope="col">Responsável</th>
              </tr>
            </thead>
            <tbody>
              {decisoes.itens.map((d) => (
                <tr key={d.id}>
                  <td>
                    {d.nome}
                    {d.motivo ? <span className={styles.sub}>Motivo: {d.motivo}</span> : null}
                  </td>
                  <td data-rotulo="Conta">{d.conta}</td>
                  <td className="num" data-rotulo="Valor por dia">{reais(d.valorCents)}</td>
                  <td data-rotulo="Decisão">
                    <span>
                      <Badge tom={d.decisao === 'autorizada' ? 'ok' : 'erro'}>{d.decisao === 'autorizada' ? 'Autorizada' : 'Recusada'}</Badge>
                      {d.limiteCents !== undefined ? (
                        <span className={styles.sub}>
                          Limite de {reais(d.limiteCents)} por dia
                          {d.totalCents !== undefined ? `, até ${reais(d.totalCents)} no período` : ''}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td data-rotulo="Responsável">
                    <span>
                      {d.por}
                      <span className={styles.sub}>{dataHora(d.em)}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ListaComFiltros>
      </section>
    </>
  );
}
