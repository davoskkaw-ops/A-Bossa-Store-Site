'use client';

// "Comprar novamente" (C-11): o servidor devolve linhas com estoque e preço atuais; a sacola recebe só o que coube.
import { useState, useTransition } from 'react';
import { comprarNovamenteAction } from '@/app/actions/checkout';
import { useCart } from '@/components/cart/CartProvider';
import type { AvisoCompra } from '@/lib/services/atendimento';
import styles from './store.module.css';

const ROTULO_AVISO: Record<AvisoCompra['motivo'], string> = {
  indisponivel: 'Fora de venda',
  esgotado: 'Esgotado',
  parcial: 'Quantidade reduzida',
  preco_alterado: 'Preço mudou',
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
        adicionados > 0
          ? `${adicionados} item(ns) na sacola com estoque e preço atuais.`
          : 'Nenhum item deste pedido está disponível agora.',
      );
    });
  }

  return (
    <div className="panel">
      <h2 className="h3">Comprar novamente</h2>
      <p className="hint">Usamos o estoque e o preço de hoje, não os do pedido anterior.</p>
      <button type="button" className="btn btn--primary" onClick={comprar} disabled={pending} aria-busy={pending || undefined}>
        {pending ? 'Verificando…' : 'Comprar novamente'}
      </button>
      {mensagem ? <p role="status" className="hint">{mensagem}</p> : null}
      {avisos.length > 0 ? (
        <ul className={styles.plainList} aria-label="Avisos da compra">
          {avisos.map((a) => (
            <li key={`${a.sku}-${a.motivo}`}>
              <strong>{ROTULO_AVISO[a.motivo]}</strong>: {a.nome}. {a.detalhe}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
