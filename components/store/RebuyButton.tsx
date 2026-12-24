'use client';

// "Comprar novamente" (C-11): o servidor devolve linhas com estoque e preço atuais; a sacola recebe só o que coube.
// Opção secundária: link sublinhado, com o resultado escrito logo abaixo.
import { useState, useTransition } from 'react';
import { comprarNovamenteAction } from '@/app/actions/checkout';
import { useCart } from '@/components/cart/CartProvider';
import type { AvisoCompra } from '@/lib/services/atendimento';
import styles from './conta.module.css';

const ROTULO_AVISO: Record<AvisoCompra['motivo'], string> = {
  indisponivel: 'Fora de venda',
  esgotado: 'Esgotado',
  parcial: 'Quantidade reduzida',
  preco_alterado: 'Preço atualizado',
};

export function RebuyButton({ orderId }: { orderId: string }) {
  const cart = useCart();
  const [pending, start] = useTransition();
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<AvisoCompra[]>([]);

  function comprar() {
    start(async () => {
      const r = await comprarNovamenteAction(orderId);
      if (!r.ok) {
        setMensagem(r.erro);
        setAvisos([]);
        return;
      }
      const adicionados = r.linhas.filter((l) => cart.add(l.productId, l.variantId, l.qty)).length;
      setAvisos(r.avisos);
      setMensagem(
        adicionados === 0
          ? 'Nenhuma peça deste pedido está disponível agora.'
          : adicionados === 1
            ? 'Uma peça na sacola, com estoque e preço de hoje.'
            : `${adicionados} peças na sacola, com estoque e preço de hoje.`,
      );
    });
  }

  return (
    <div className={styles.recompra}>
      <button type="button" className={styles.link} onClick={comprar} disabled={pending} aria-busy={pending || undefined}>
        {pending ? 'Verificando…' : 'Comprar novamente'}
      </button>
      <div role="status">
        {mensagem ? <p className={styles.nota}>{mensagem}</p> : null}
        {avisos.length > 0 ? (
          <ul className={styles.recompraRetorno} aria-label="Avisos da compra">
            {avisos.map((a) => (
              <li key={`${a.sku}-${a.motivo}`}>
                <strong>{ROTULO_AVISO[a.motivo]}</strong>: {a.nome}. {a.detalhe}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
