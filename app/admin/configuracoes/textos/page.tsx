import type { ReactNode } from 'react';
import { exigirGestao } from '@/components/admin/access';
import { AvisosEditor } from '@/components/admin/AvisosEditor';
import { dataHora } from '@/components/admin/format';
import { HistoricoEmPaginas } from '@/components/admin/HistoricoEmPaginas';
import { LinksEditor } from '@/components/admin/LinksEditor';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { PoliticasEditor } from '@/components/admin/PoliticasEditor';
import { Badge, PageHead } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { respostaDePagamento, whatsappPorExtenso } from '@/lib/domain/textos';
import { AVISOS, doEditor, LINKS, POLITICAS, publicado, situacaoDe, type SituacaoDoGrupo } from '@/lib/services/textos';
import cls from './textos.module.css';

export const metadata = { title: 'Textos da loja' };

type Endereco = { grupo?: string; pagina?: string };

function Grupo({ nome, titulo, resumo, situacao, endereco, children }: {
  /** Como o grupo aparece no endereço. */
  nome: string;
  titulo: string;
  resumo: string;
  situacao: SituacaoDoGrupo<unknown>;
  endereco: Endereco;
  children: ReactNode;
}) {
  const aberto = endereco.grupo === nome;
  return (
    <details name="textos-da-loja" open={aberto} className={cls.grupo}>
      <summary>
        <h2>{titulo}</h2>
        {situacao.temRascunho ? <Badge tom="alerta">Rascunho pendente</Badge> : <Badge tom="ok">Publicado</Badge>}
      </summary>
      <div className={cls.corpo}>
        <p className={cls.resumo}>{resumo}</p>
        {children}
        <h3 id={`historico-${nome}`}>Histórico</h3>
        <HistoricoEmPaginas
          historico={situacao.historico}
          titulo={`historico-${nome}`}
          base="/admin/configuracoes/textos"
          query={{ grupo: nome }}
          pagina={aberto ? endereco.pagina : undefined}
        />
      </div>
    </details>
  );
}

export default async function TextosDaLoja({ searchParams }: { searchParams: Promise<Endereco> }) {
  await exigirGestao();
  const endereco = await searchParams;
  const { links, politicas, avisos, resposta } = await read((s) => ({
    links: situacaoDe(s, LINKS),
    politicas: situacaoDe(s, POLITICAS),
    avisos: situacaoDe(s, AVISOS),
    resposta: respostaDePagamento(publicado(s, LINKS).meios, s.settings.installments?.max ?? 1),
  }));
  const { conferencia, ...l } = links.edicao;
  const paginas = Object.fromEntries(Object.entries(politicas.edicao.politicas).map(([slug, p]) => [slug, { title: p.title, texto: p.paragraphs.join('\n\n') }]));

  return (
    <>
      <PageHead titulo="Textos da loja" texto="Links, políticas, ajuda e avisos que o cliente lê. Nada muda na loja antes de publicar." />
      <NavConfiguracoes atual="/admin/configuracoes/textos" />

      <Grupo nome="links" titulo="Links e pagamento" resumo="Contatos do rodapé e da Ajuda, e os meios de pagamento que a loja mostra e aceita." situacao={links} endereco={endereco}>
        <LinksEditor
          inicial={{ ...l, whatsapp: whatsappPorExtenso(l.whatsapp), conferidaPara: conferencia ? l.meios : null }}
          situacao={doEditor(links)}
          conferencia={conferencia ? `${conferencia.por} em ${dataHora(conferencia.em)}` : undefined}
        />
      </Grupo>

      <Grupo nome="politicas" titulo="Políticas e ajuda" resumo="As seis páginas de políticas e as perguntas frequentes da Ajuda." situacao={politicas} endereco={endereco}>
        <PoliticasEditor
          inicial={{ politicas: paginas, perguntas: politicas.edicao.perguntas }}
          situacao={doEditor(politicas)}
          respostaDePagamento={resposta}
        />
      </Grupo>

      <Grupo nome="avisos" titulo="Avisos" resumo="Textos de Avisar quando voltar, na página da peça esgotada." situacao={avisos} endereco={endereco}>
        <AvisosEditor inicial={avisos.edicao} situacao={doEditor(avisos)} />
      </Grupo>
    </>
  );
}
