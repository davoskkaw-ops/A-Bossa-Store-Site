import { paginar } from '@/lib/domain/paginacao';
import { POR_PAGINA } from '@/lib/services/caixa-de-saida';
import type { SituacaoDoGrupo } from '@/lib/services/textos';
import { AoTrocarDePagina } from './AoTrocarDePagina';
import { Historico, Paginacao, Vazio } from './ui';

/** Alterações de um texto da loja, dez por página. "titulo" é o id do título da lista. */
export function HistoricoEmPaginas({ historico, titulo, base, query, pagina }: {
  historico: SituacaoDoGrupo<unknown>['historico'];
  titulo: string;
  base: string;
  /** O que o endereço já diz e a troca de página mantém. */
  query: Record<string, string>;
  /** Ausente quando a página do endereço é de outra lista. */
  pagina?: string;
}) {
  if (historico.length === 0) {
    return <Vazio>Nenhuma alteração neste texto ainda. Cada rascunho, publicação e restauração aparece aqui, com quem fez e quando.</Vazio>;
  }
  const p = paginar(historico, Number(pagina), POR_PAGINA);
  return (
    <>
      <Historico itens={p.itens} />
      <Paginacao base={base} pagina={p.pagina} paginas={p.paginas} query={query} />
      {pagina ? <AoTrocarDePagina ancora={titulo} pagina={p.pagina} /> : null}
    </>
  );
}
