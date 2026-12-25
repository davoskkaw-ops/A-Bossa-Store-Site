import { exigirGestao } from '@/components/admin/access';
import { ListaComFiltros } from '@/components/admin/Lista';
import { diasDoPeriodo, lerPeriodo, PERIODO_LABEL, PERIODOS } from '@/components/admin/periodo';
import { Badge, PageHead } from '@/components/admin/ui';
import { ConfigForm } from '@/components/admin/ConfigForm';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { dataHora } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import { naPagina, opcaoDoFiltro, textoDoFiltro, type Parametro } from '@/lib/domain/listas';
import { ART_KINDS, ART_LABEL } from '@/lib/services/admin-catalog';
import { historicoRecente } from '@/lib/services/historico';
import { filtrarHistorico } from '@/lib/services/listas-da-gestao';

export const metadata = { title: 'Configurações' };

const AREA: Record<string, string> = {
  pedidos: 'Pedidos',
  estoque: 'Estoque',
  produtos: 'Produtos',
  vitrine: 'Vitrine',
  conteudo: 'Conteúdo',
  campanhas: 'Campanhas',
  conta: 'Conta',
  config: 'Configurações',
  integracoes: 'Integrações',
  acesso: 'Acesso',
};

/** Status das integrações lido só pela presença de variáveis. Valores e segredos nunca são exibidos. */
function integracoes() {
  const mp = !!process.env.MERCADO_PAGO_ACCESS_TOKEN;
  const publicacao = process.env.PUBLISH_ENABLED === 'true';
  const anuncios = process.env.ADS_ENABLED === 'true';
  return [
    { nome: 'Mercado Pago (Pix e cartão)', status: mp ? 'Conectado' : 'Simulação', tom: mp ? 'ok' as const : 'alerta' as const, nota: mp ? 'Pagamentos reais.' : 'Pix e cartão estão em simulação: nenhum valor é cobrado.' },
    { nome: 'Publicação', status: publicacao ? 'Ligada' : 'Desligada', tom: publicacao ? 'alerta' as const : 'ok' as const, nota: 'Só o responsável liga. Enquanto desligada, nada é publicado.' },
    { nome: 'Anúncios (Google Ads e Meta Ads)', status: anuncios ? 'Ligados' : 'Desligados', tom: anuncios ? 'alerta' as const : 'ok' as const, nota: 'Campanhas ficam no Estúdio. Verba exige autorização.' },
    { nome: 'Melhor Envio (frete)', status: 'Não conectado', tom: 'alerta' as const, nota: 'Só a entrega local tem valor. Cotação fora da área fica indisponível.' },
    { nome: 'E-mail para clientes', status: 'Não conectado', tom: 'alerta' as const, nota: 'Nenhum e-mail sai da loja. As mensagens dos pedidos ficam preparadas em E-mails.' },
    { nome: 'Banco de dados (Supabase)', status: 'Não conectado', tom: 'alerta' as const, nota: 'Os dados são de demonstração e voltam ao início quando o sistema reinicia.' },
  ];
}

export default async function Configuracoes({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = textoDoFiltro(sp.q);
  const area = opcaoDoFiltro(sp.area, Object.keys(AREA));
  const periodo = lerPeriodo(textoDoFiltro(sp.periodo));
  const dados = await read((s) => ({
    settings: {
      pixDescontoPercent: String(s.settings.pixDiscountPercent),
      acumula: s.settings.discountsAccumulate,
      estoqueBaixo: String(s.settings.lowStockThreshold),
      entregaLocal: (s.settings.localDeliveryCents / 100).toFixed(2).replace('.', ','),
      cepDe: s.settings.localDeliveryCep.from,
      cepAte: s.settings.localDeliveryCep.to,
      freteGratisDe: s.settings.freeShippingFromCents === null ? '' : (s.settings.freeShippingFromCents / 100).toFixed(2).replace('.', ','),
      taxasPercent: String(s.settings.feesPercent ?? 0).replace('.', ','),
      parcelasMax: String(s.settings.installments?.max ?? 1),
      parcelaMinima: s.settings.installments?.minCents ? (s.settings.installments.minCents / 100).toFixed(2).replace('.', ',') : '',
      retirada: s.settings.pickup?.enabled ?? false,
      retiradaInstrucoes: s.settings.pickup?.instructions ?? '',
      margens: Object.fromEntries(
        ART_KINDS.map((k) => [k, s.settings.marginByCategory?.[k] === undefined ? '' : String(s.settings.marginByCategory[k]).replace('.', ',')]),
      ),
    },
    historico: historicoRecente(s, s.audit.length),
  }));
  const historico = filtrarHistorico(dados.historico, { q, area, dias: periodo && diasDoPeriodo(periodo), agora: new Date(), pagina: Number(sp.pagina) });
  const ints = integracoes();

  return (
    <>
      <PageHead titulo="Configurações" texto="Regras comerciais da loja. Confirme os valores com o responsável antes de publicar." />
      <NavConfiguracoes atual="/admin/configuracoes" />

      <ConfigForm inicial={dados.settings} categorias={ART_KINDS.map((k) => ({ chave: k, rotulo: ART_LABEL[k] }))} />

      <section aria-labelledby="integracoes" className={styles.secao}>
        <h2 id="integracoes">Integrações</h2>
        <table className={styles.tabela}>
          <caption className="sr-only">Situação das integrações</caption>
          <thead><tr><th scope="col">Serviço</th><th scope="col">Situação</th><th scope="col">Observação</th></tr></thead>
          <tbody>
            {ints.map((i) => (
              <tr key={i.nome}>
                <td>{i.nome}</td>
                <td data-rotulo="Situação"><span><Badge tom={i.tom}>{i.status}</Badge></span></td>
                <td data-rotulo="Observação">{i.nota}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="historico" className={styles.secao}>
        <h2 id="historico">Histórico de alterações</h2>
        <ListaComFiltros
          base="/admin/configuracoes"
          ancora="historico"
          lista={historico}
          escolhas={{ q, area, periodo, pagina: naPagina(historico) }}
          filtros={['q', 'area', 'periodo']}
          unidade={['alteração', 'alterações']}
          campos={
            <>
              <TextField id="his-busca" name="q" type="search" label="Quem fez ou o que mudou" defaultValue={q} />
              <SelectField id="his-area" name="area" label="Área" defaultValue={area}>
                <option value="">Todas</option>
                {Object.entries(AREA).map(([k, rotulo]) => <option key={k} value={k}>{rotulo}</option>)}
              </SelectField>
              <SelectField id="his-periodo" name="periodo" label="Período" defaultValue={periodo ?? ''}>
                <option value="">Todo o período</option>
                {PERIODOS.map((p) => <option key={p} value={p}>{PERIODO_LABEL[p]}</option>)}
              </SelectField>
            </>
          }
          semDados="Nenhuma alteração registrada."
          semResultado="Nenhuma alteração com estes filtros."
          verTodos="Ver todas as alterações"
        >
          <ol className={styles.history}>
            {historico.itens.map((e, idx) => (
              <li key={`${e.at}-${idx}`}>
                <time dateTime={e.at}>{dataHora(e.at)}, {e.actor}, {AREA[e.area] ?? e.area}</time>
                {e.text}
              </li>
            ))}
          </ol>
        </ListaComFiltros>
      </section>
    </>
  );
}
