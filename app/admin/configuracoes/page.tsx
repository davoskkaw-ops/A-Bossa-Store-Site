import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Pendencia } from '@/components/admin/ui';
import { ConfigForm } from '@/components/admin/ConfigForm';
import { dataHora } from '@/components/admin/format';
import styles from '@/app/admin/admin.module.css';
import { read } from '@/lib/data/repository';
import { ART_KINDS, ART_LABEL, historicoRecente } from '@/lib/services/admin-catalog';
import { reais } from '@/components/admin/format';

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
};

/** Status das integrações lido só pela presença de variáveis. Valores e segredos nunca são exibidos. */
function integracoes() {
  const mp = !!process.env.MERCADO_PAGO_ACCESS_TOKEN;
  const publicacao = process.env.PUBLISH_ENABLED === 'true';
  const anuncios = process.env.ADS_ENABLED === 'true';
  return [
    { nome: 'Mercado Pago (Pix e cartão)', status: mp ? 'Conectado' : 'Simulação', tom: mp ? 'ok' as const : 'alerta' as const, nota: mp ? 'Pagamentos reais.' : 'Sem token: Pix e cartão rodam em simulação, marcada como tal.' },
    { nome: 'Publicação', status: publicacao ? 'Ligada' : 'Desligada', tom: publicacao ? 'alerta' as const : 'ok' as const, nota: 'Só o responsável liga. Enquanto desligada, nada é publicado.' },
    { nome: 'Anúncios (Google Ads e Meta Ads)', status: anuncios ? 'Ligados' : 'Desligados', tom: anuncios ? 'alerta' as const : 'ok' as const, nota: 'Campanhas ficam no Estúdio. Verba exige autorização.' },
    { nome: 'Melhor Envio (frete)', status: 'Não conectado', tom: 'alerta' as const, nota: 'Só a entrega local tem valor. Cotação fora da área fica indisponível.' },
    { nome: 'Supabase (dados)', status: 'Não conectado', tom: 'alerta' as const, nota: 'Dados de demonstração em memória. Não usar em produção.' },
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
      margens: Object.fromEntries(
        ART_KINDS.map((k) => [k, s.settings.marginByCategory?.[k] === undefined ? '' : String(s.settings.marginByCategory[k]).replace('.', ',')]),
      ),
    },
    historico: historicoRecente(s, 40),
    entregaRotulo: reais(s.settings.localDeliveryCents),
  }));
  const ints = integracoes();

  return (
    <>
      <PageHead titulo="Configurações" texto="Regras comerciais da loja. Valores provisórios ficam marcados; confirme com o responsável antes de publicar." />

      <section aria-labelledby="regras" className={styles.section} style={{ marginTop: 0 }}>
        <h2 id="regras" className="h2" style={{ fontSize: 30, marginBottom: 12 }}>Regras da loja</h2>
        <ConfigForm inicial={dados.settings} categorias={ART_KINDS.map((k) => ({ chave: k, rotulo: ART_LABEL[k] }))} />
      </section>

      <section aria-labelledby="integracoes" className={styles.section}>
        <h2 id="integracoes" className="h2" style={{ fontSize: 30, marginBottom: 12 }}>Integrações</h2>
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Situação das integrações</caption>
            <thead><tr><th scope="col">Serviço</th><th scope="col">Situação</th><th scope="col">Nota</th></tr></thead>
            <tbody>
              {ints.map((i) => (
                <tr key={i.nome}><td>{i.nome}</td><td><Badge tom={i.tom}>{i.status}</Badge></td><td>{i.nota}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pendencia>Entrega local: {dados.entregaRotulo}. Valores comerciais são provisórios até a confirmação do responsável.</Pendencia>
      </section>

      <section aria-labelledby="historico" className={styles.section}>
        <h2 id="historico" className="h2" style={{ fontSize: 30, marginBottom: 12 }}>Histórico recente</h2>
        {dados.historico.length === 0 ? <p className="muted">Nenhuma alteração registrada.</p> : (
          <ol className={styles.history}>
            {dados.historico.map((e, idx) => (
              <li key={`${e.at}-${idx}`}>
                <time dateTime={e.at}>{dataHora(e.at)} · {e.actor} · {AREA[e.area] ?? e.area}</time>
                {e.text}
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
