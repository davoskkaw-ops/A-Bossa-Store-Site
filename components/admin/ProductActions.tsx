'use client';

import { useRouter } from 'next/navigation';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import {
  arquivarProdutoAction,
  duplicarProdutoAction,
  excluirRascunhoAction,
  restaurarVersaoProdutoAction,
} from '@/app/actions/admin';

/** Ações do produto fora do formulário: duplicar rascunho, arquivar, apagar rascunho e restaurar versão. */
export function ProductActions({ id, status, temVersao, temPedidos }: { id: string; status: string; temVersao: boolean; temPedidos: boolean }) {
  const acao = useAcao();
  const router = useRouter();
  return (
    <section aria-labelledby="acoes-produto" className="stack" style={{ marginTop: 24 }}>
      <h2 id="acoes-produto" className="h3" style={{ fontSize: 22 }}>Ações do produto</h2>
      <StatusMsg aviso={acao.aviso} />
      <div className="row" style={{ gap: 10 }}>
        <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => duplicarProdutoAction(id), (r) => r.id && router.push(`/admin/produtos/${r.id}`))}>
          Duplicar como rascunho
        </button>
        {status !== 'arquivado' ? (
          <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => arquivarProdutoAction(id))}>
            Arquivar
          </button>
        ) : null}
        {status === 'rascunho' && !temPedidos ? (
          <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => excluirRascunhoAction(id), () => router.push('/admin/produtos'))}>
            Apagar rascunho
          </button>
        ) : null}
        {temVersao ? (
          <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => restaurarVersaoProdutoAction(id))}>
            Restaurar versão anterior
          </button>
        ) : null}
      </div>
      <p className="hint">A restauração volta textos, preço, opções e status. O estoque atual é mantido e a própria restauração fica no histórico.</p>
    </section>
  );
}
