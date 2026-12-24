import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead } from '@/components/admin/ui';
import { ConfigForm } from '@/components/admin/ConfigForm';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { dataHora } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { read } from '@/lib/data/repository';
import { ART_KINDS, ART_LABEL } from '@/lib/services/admin-catalog';
import { historicoRecente } from '@/lib/services/historico';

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

export default async function Configuracoes() {
  await exigirGestao();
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
    historico: historicoRecente(s, 40),
  }));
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
        <h2 id="historico">Histórico recente</h2>
        {dados.historico.length === 0 ? <p style={{ margin: 0 }}>Nenhuma alteração registrada.</p> : (
          <>
            <ol className={styles.history}>
              {dados.historico.slice(0, 10).map((e, idx) => (
                <li key={`${e.at}-${idx}`}>
                  <time dateTime={e.at}>{dataHora(e.at)}, {e.actor}, {AREA[e.area] ?? e.area}</time>
                  {e.text}
                </li>
              ))}
            </ol>
            {dados.historico.length > 10 ? (
              <details className={styles.dias}>
                <summary>Ver alterações anteriores</summary>
            <ol className={styles.history}>
              {dados.historico.slice(10).map((e, idx) => (
                <li key={`${e.at}-${idx}`}>
                  <time dateTime={e.at}>{dataHora(e.at)}, {e.actor}, {AREA[e.area] ?? e.area}</time>
                  {e.text}
                </li>
              ))}
            </ol>
              </details>
            ) : null}
          </>
        )}
      </section>
    </>
  );
}
