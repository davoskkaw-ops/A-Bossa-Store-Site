'use client';

import { useRouter } from 'next/navigation';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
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
    <section aria-labelledby="acoes-produto" className={styles.secao}>
      <h2 id="acoes-produto">Outras ações</h2>
      <StatusMsg aviso={acao.aviso} />
      <div className={cls.actions}>
        <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => duplicarProdutoAction(id), (r) => r.id && router.push(`/admin/produtos/${r.id}`))}>
          Duplicar como rascunho
        </button>
        {status !== 'arquivado' ? (
          <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => arquivarProdutoAction(id))}>
            Arquivar
          </button>
        ) : null}
        {status === 'rascunho' && !temPedidos ? (
          <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => excluirRascunhoAction(id), () => router.push('/admin/produtos'))}>
            Apagar rascunho
          </button>
        ) : null}
        {temVersao ? (
          <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => restaurarVersaoProdutoAction(id))}>
            Restaurar versão anterior
          </button>
        ) : null}
      </div>
      {temVersao ? <p className="hint">Restaurar volta textos, preço, fotos, opções e situação. O estoque atual não muda.</p> : null}
      {temPedidos ? <p className="hint">Esta peça já tem pedidos: pode ser arquivada, mas não apagada.</p> : null}
    </section>
  );
}
