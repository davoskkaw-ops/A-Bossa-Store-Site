import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Aviso, Badge, PageHead, Vazio } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { read } from '@/lib/data/repository';
import { auditarQualidade, ORDEM_SEVERIDADE, type AreaQualidade } from '@/lib/domain/quality';
import { integrationStatuses } from '@/lib/integrations/status';
import styles from '../admin.module.css';

export const metadata = { title: 'Qualidade' };

const AREA_LABEL: Record<AreaQualidade, string> = {
  catalogo: 'Catálogo',
  vitrine: 'Vitrine e looks',
  seo: 'Mapa do site e endereços',
  pedidos: 'Pedidos parados',
};

// Varredura da loja: textos, fotos, vínculos, endereços e alertas de pedido e integração.
// Cada achado abre a tela onde a correção acontece. Não altera nada.
export default async function QualidadePage() {
  await exigirGestao();
  const agora = new Date();
  const dados = await read((s) => ({
    achados: auditarQualidade(s, agora, { diasPedidoParado: 3 }),
    total: { publicados: s.products.filter((p) => p.status === 'publicado').length, looks: s.looks.length },
  }));
  const integracoes = integrationStatuses(process.env).filter((i) => i.state === 'nao_conectado');
  const achados = [...dados.achados].sort((a, b) => ORDEM_SEVERIDADE[a.severidade] - ORDEM_SEVERIDADE[b.severidade]);
  const altos = achados.filter((a) => a.severidade === 'alta').length;

  return (
    <>
      <PageHead
        titulo="Qualidade"
        texto={`Verificação de ${dados.total.publicados} produtos publicados e ${dados.total.looks} looks. Nada é alterado aqui: cada item abre a tela de correção.`}
      />

      {integracoes.length > 0 ? (
        <Aviso tipo="erro" titulo="Integração desconectada">
          {integracoes.map((i) => `${i.name}: ${i.detail}`).join(' ')}
        </Aviso>
      ) : null}

      <section aria-labelledby="resumo-qualidade" className={styles.section}>
        <h2 id="resumo-qualidade">Resumo</h2>
        <p>
          {achados.length} ponto(s) de atenção, {altos} de prioridade alta.{' '}
          <span className="muted">Atualizado em {dataHora(agora.toISOString())}. Horário de Recife.</span>
        </p>
      </section>

      <section aria-labelledby="lista-qualidade" className={styles.section}>
        <h2 id="lista-qualidade">Itens a corrigir</h2>
        {achados.length === 0 ? (
          <Vazio>Nenhum ponto de atenção agora.</Vazio>
        ) : (
          <div className={styles.tableWrap ?? undefined}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Prioridade</th>
                  <th scope="col">Área</th>
                  <th scope="col">Item</th>
                  <th scope="col">Detalhe</th>
                  <th scope="col">Corrigir em</th>
                </tr>
              </thead>
              <tbody>
                {achados.map((a, i) => (
                  <tr key={`${a.href}-${i}`}>
                    <td>
                      <Badge tom={a.severidade === 'alta' ? 'erro' : a.severidade === 'media' ? 'alerta' : 'neutro'}>
                        {a.severidade === 'alta' ? 'Alta' : a.severidade === 'media' ? 'Média' : 'Baixa'}
                      </Badge>
                    </td>
                    <td>{AREA_LABEL[a.area]}</td>
                    <td>{a.item}</td>
                    <td>{a.detalhe}</td>
                    <td>
                      <Link href={a.href}>Abrir</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
