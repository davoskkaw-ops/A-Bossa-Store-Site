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
  textos: 'Textos da loja',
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
        texto={`${dados.total.publicados} produtos publicados e ${dados.total.looks} looks verificados em ${dataHora(agora.toISOString())}.`}
      />

      {integracoes.length > 0 ? (
        <Aviso tipo="erro" titulo="Serviços ainda não conectados">
          {integracoes.map((i) => i.name).join(', ')}. A situação de cada um está em{' '}
          <Link href="/admin/configuracoes#integracoes" className={styles.link}>Configurações</Link>.
        </Aviso>
      ) : null}

      <section aria-labelledby="lista-qualidade" className={styles.secao}>
        <h2 id="lista-qualidade">Itens a corrigir</h2>
        <p className={styles.contagem}>
          {achados.length} {achados.length === 1 ? 'ponto' : 'pontos'} de atenção, {altos} de prioridade alta
        </p>
        {achados.length === 0 ? (
          <Vazio>Nenhum ponto de atenção agora.</Vazio>
        ) : (
          <table className={styles.tabela}>
            <caption className="sr-only">Itens a corrigir</caption>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Área</th>
                <th scope="col">Detalhe</th>
                <th scope="col">Prioridade</th>
              </tr>
            </thead>
            <tbody>
              {achados.map((a, i) => (
                <tr key={`${a.href}-${i}`}>
                  <td><Link href={a.href}>{a.item}</Link></td>
                  <td data-rotulo="Área">{AREA_LABEL[a.area]}</td>
                  <td data-rotulo="Detalhe">{a.detalhe}</td>
                  <td data-rotulo="Prioridade">
                    <span><Badge tom={a.severidade === 'alta' ? 'erro' : a.severidade === 'media' ? 'alerta' : 'neutro'}>
                      {a.severidade === 'alta' ? 'Alta' : a.severidade === 'media' ? 'Média' : 'Baixa'}
                    </Badge></span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
