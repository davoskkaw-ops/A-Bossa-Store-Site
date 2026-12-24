'use client';

// Pagamento recebido com valor diferente do total: a gestão aceita o que entrou ou devolve e cancela. Só ela vê.
import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { aceitarRecebidoAction, devolverRecebidoAction } from '@/app/actions/admin';
import { AreaField, Marcar } from './campos';
import { reais } from './format';
import type { useAcao } from './useAcao';

type Acao = ReturnType<typeof useAcao>;

export interface ValorDiferenteTela {
  totalCents: number;
  recebidoCents: number;
}

export function ValorDiferente({ orderId, acao, totalCents, recebidoCents }: { orderId: string; acao: Acao } & ValorDiferenteTela) {
  const diferenca = recebidoCents - totalCents;
  const aceite =
    diferenca > 0
      ? { explica: `O pedido segue para a separação e ${reais(diferenca)} voltam ao cliente.`, confirma: `Confirmo que ${reais(diferenca)} já foram devolvidos no painel do provedor de pagamento.` }
      : diferenca < 0
        ? { explica: `O pedido segue para a separação e ${reais(-diferenca)} ficam como desconto dado pela loja.`, confirma: `Confirmo o desconto de ${reais(-diferenca)}.` }
        : { explica: 'A soma recebida fechou o total. O pedido segue para a separação.', confirma: 'Confirmo que conferi os pagamentos no painel do provedor.' };
  return (
    <>
      <dl className={styles.kv} style={{ marginTop: 0 }}>
        <dt>Total do pedido</dt><dd>{reais(totalCents)}</dd>
        <dt>Valor recebido</dt><dd>{reais(recebidoCents)}</dd>
        <dt>Diferença</dt><dd>{diferenca === 0 ? reais(0) : `${reais(Math.abs(diferenca))} a ${diferenca > 0 ? 'mais' : 'menos'}`}</dd>
      </dl>
      <Saida id="aceitar" titulo="Aceitar o valor recebido" {...aceite} acao={acao} enviar={(motivo) => aceitarRecebidoAction(orderId, { motivo, diferencaDevolvida: diferenca > 0 })} />
      <Saida
        id="devolver"
        titulo="Devolver o valor recebido e cancelar"
        explica={`Os ${reais(recebidoCents)} voltam ao cliente, o pedido é cancelado e as peças ficam livres para venda.`}
        confirma={`Confirmo que ${reais(recebidoCents)} já foram devolvidos no painel do provedor de pagamento.`}
        acao={acao}
        enviar={(motivo) => devolverRecebidoAction(orderId, { motivo, devolvido: true })}
      />
    </>
  );
}

function Saida({ id, titulo, explica, confirma, acao, enviar }: { id: string; titulo: string; explica: string; confirma: string; acao: Acao; enviar: (motivo: string) => ReturnType<typeof aceitarRecebidoAction> }) {
  const [motivo, setMotivo] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  return (
    <details className={styles.dias} style={{ marginTop: 0 }}>
      <summary>{titulo}</summary>
      <form onSubmit={(e) => { e.preventDefault(); acao.executar(() => enviar(motivo)); }}>
        <p style={{ margin: '4px 0 16px' }}>{explica}</p>
        <AreaField id={`motivo-${id}`} label="Motivo da decisão" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} />
        <Marcar checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)}>{confirma}</Marcar>
        <button type="submit" className="btn" style={{ marginTop: 8 }} disabled={acao.pendente || !confirmado || motivo.trim().length < 3}>{titulo}</button>
      </form>
    </details>
  );
}
