import type { ReactNode } from 'react';
import { exigirGestao } from '@/components/admin/access';
import { AvisosEditor } from '@/components/admin/AvisosEditor';
import { dataHora } from '@/components/admin/format';
import { LinksEditor } from '@/components/admin/LinksEditor';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { PoliticasEditor } from '@/components/admin/PoliticasEditor';
import { Badge, Historico, PageHead } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { respostaDePagamento, whatsappPorExtenso } from '@/lib/domain/textos';
import { AVISOS, LINKS, POLITICAS, publicado, situacaoDe, type SituacaoDoGrupo } from '@/lib/services/textos';
import cls from './textos.module.css';

export const metadata = { title: 'Textos da loja' };

function Grupo({ titulo, resumo, situacao, aberto, children }: { titulo: string; resumo: string; situacao: SituacaoDoGrupo<unknown>; aberto: boolean; children: ReactNode }) {
  return (
    <details name="textos-da-loja" open={aberto} className={cls.grupo}>
      <summary>
        <h2>{titulo}</h2>
        {situacao.temRascunho ? <Badge tom="alerta">Rascunho pendente</Badge> : <Badge tom="ok">Publicado</Badge>}
      </summary>
      <div className={cls.corpo}>
        <p className={cls.resumo}>{resumo}</p>
        {children}
        <h3>Histórico</h3>
        <Historico itens={situacao.historico} />
      </div>
    </details>
  );
}

export default async function TextosDaLoja({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  await exigirGestao();
  const { grupo } = await searchParams;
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

      <Grupo titulo="Links e pagamento" resumo="Contatos do rodapé e da Ajuda, e os meios de pagamento que a loja mostra e aceita." situacao={links} aberto={grupo === 'links'}>
        <LinksEditor
          inicial={{ ...l, whatsapp: whatsappPorExtenso(l.whatsapp), conferidaPara: conferencia ? l.meios : null }}
          reposicao={links.reposicao}
          temRascunho={links.temRascunho}
          temVersao={links.temVersao}
          conferencia={conferencia ? `${conferencia.por} em ${dataHora(conferencia.em)}` : undefined}
        />
      </Grupo>

      <Grupo titulo="Políticas e ajuda" resumo="As seis páginas de políticas e as perguntas frequentes da Ajuda." situacao={politicas} aberto={grupo === 'politicas'}>
        <PoliticasEditor
          inicial={{ politicas: paginas, perguntas: politicas.edicao.perguntas }}
          reposicao={politicas.reposicao}
          temRascunho={politicas.temRascunho}
          temVersao={politicas.temVersao}
          respostaDePagamento={resposta}
        />
      </Grupo>

      <Grupo titulo="Avisos" resumo="Textos de Avisar quando voltar, na página da peça esgotada." situacao={avisos} aberto={grupo === 'avisos'}>
        <AvisosEditor inicial={avisos.edicao} reposicao={avisos.reposicao} temRascunho={avisos.temRascunho} temVersao={avisos.temVersao} />
      </Grupo>
    </>
  );
}
