import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { ListaComFiltros } from '@/components/admin/Lista';
import { Aviso, Badge, PageHead } from '@/components/admin/ui';
import { dataHora } from '@/components/admin/format';
import { SelectField, TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import { naPagina, opcaoDoFiltro, textoDoFiltro, type Parametro } from '@/lib/domain/listas';
import { auditarQualidade, type AreaQualidade, type SeveridadeQualidade } from '@/lib/domain/quality';
import { integrationStatuses } from '@/lib/integrations/status';
import { filtrarAchados } from '@/lib/services/listas-da-gestao';
import styles from '../admin.module.css';

export const metadata = { title: 'Qualidade' };

const AREA_LABEL: Record<AreaQualidade, string> = {
  catalogo: 'Catálogo',
  vitrine: 'Vitrine e looks',
  seo: 'Mapa do site e endereços',
  pedidos: 'Pedidos parados',
  textos: 'Textos da loja',
};
const PRIORIDADE_LABEL: Record<SeveridadeQualidade, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };
const AREAS = Object.keys(AREA_LABEL) as AreaQualidade[];
const PRIORIDADES = Object.keys(PRIORIDADE_LABEL) as SeveridadeQualidade[];

// Varredura da loja: textos, fotos, vínculos, endereços e alertas de pedido e integração.
// Cada achado abre a tela onde a correção acontece. Não altera nada.
export default async function QualidadePage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = textoDoFiltro(sp.q);
  const area = opcaoDoFiltro(sp.area, AREAS);
  const prioridade = opcaoDoFiltro(sp.prioridade, PRIORIDADES);
  const agora = new Date();
  const dados = await read((s) => ({
    achados: auditarQualidade(s, agora, { diasPedidoParado: 3 }),
    total: { publicados: s.products.filter((p) => p.status === 'publicado').length, looks: s.looks.length },
  }));
  const integracoes = integrationStatuses(process.env).filter((i) => i.state === 'nao_conectado');
  const achados = filtrarAchados(dados.achados, { q, area, prioridade, pagina: Number(sp.pagina) });
  const altos = dados.achados.filter((a) => a.severidade === 'alta').length;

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
        {altos > 0 ? <p className={styles.contagem}>{altos === 1 ? '1 ponto é' : `${altos} pontos são`} de prioridade alta e {altos === 1 ? 'vem' : 'vêm'} primeiro.</p> : null}
        <ListaComFiltros
          base="/admin/qualidade"
          ancora="lista-qualidade"
          lista={achados}
          escolhas={{ q, area, prioridade, pagina: naPagina(achados) }}
          filtros={['q', 'area', 'prioridade']}
          unidade={['ponto de atenção', 'pontos de atenção']}
          campos={
            <>
              <TextField id="qua-busca" name="q" type="search" label="Item ou detalhe" defaultValue={q} />
              <SelectField id="qua-area" name="area" label="Área" defaultValue={area}>
                <option value="">Todas</option>
                {AREAS.map((a) => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
              </SelectField>
              <SelectField id="qua-prioridade" name="prioridade" label="Prioridade" defaultValue={prioridade}>
                <option value="">Todas</option>
                {PRIORIDADES.map((p) => <option key={p} value={p}>{PRIORIDADE_LABEL[p]}</option>)}
              </SelectField>
            </>
          }
          semDados="Nenhum ponto de atenção agora."
          semResultado="Nenhum ponto de atenção com estes filtros."
          verTodos="Ver todos os pontos de atenção"
        >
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
              {achados.itens.map((a, i) => (
                <tr key={`${a.href}-${i}`}>
                  <td><Link href={a.href}>{a.item}</Link></td>
                  <td data-rotulo="Área">{AREA_LABEL[a.area]}</td>
                  <td data-rotulo="Detalhe">{a.detalhe}</td>
                  <td data-rotulo="Prioridade">
                    <span><Badge tom={a.severidade === 'alta' ? 'erro' : a.severidade === 'media' ? 'alerta' : 'neutro'}>
                      {PRIORIDADE_LABEL[a.severidade]}
                    </Badge></span>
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
