'use client';

// Versão ampliada da sacola (guia, página 11): itens à esquerda, resumo à direita.
// Preço, estoque, frete e cupom vêm do servidor (quoteCartAction). Nada é cobrado nesta etapa.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { quoteCartAction } from '@/app/actions/checkout';
import { useCart } from '@/components/cart/CartProvider';
import { TextField } from './Field';
import { ProductArt } from '@/components/ui/ProductArt';
import { acceptCurrentPrices, priceChanges } from '@/lib/domain/cart';
import { formatBRL } from '@/lib/domain/money';
import type { CartQuoteResult } from './checkout-rules';
import { loadCheckoutDraft, saveCheckoutDraft } from './checkout-draft';
import styles from './store.module.css';

export function CartReview() {
  const { lines, catalog, ready, setQty, remove, replaceLines } = useCart();
  const currentPriceOf = (productId: string) => catalog.find((p) => p.id === productId)?.priceCents;
  const changes = priceChanges(lines, currentPriceOf);
  const [cep, setCep] = useState('');
  const [cupom, setCupom] = useState('');
  const [draftReady, setDraftReady] = useState(false);
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const draft = loadCheckoutDraft();
    setCep(draft.cep);
    setCupom(draft.cupom);
    setDraftReady(true);
  }, []);

  useEffect(() => {
    if (draftReady) saveCheckoutDraft({ cep, cupom });
  }, [cep, cupom, draftReady]);

  useEffect(() => {
    if (!ready) return;
    if (lines.length === 0) {
      setQuote(null);
      return;
    }
    const id = ++requestId.current;
    const timer = window.setTimeout(() => {
      quoteCartAction({ lines, cep, couponCode: cupom || undefined, method: 'cartao' })
        .then((r) => {
          if (id === requestId.current) setQuote(r);
        })
        .catch(() => {
          if (id === requestId.current) setQuote({ ok: false, error: 'Não foi possível calcular agora. Tente de novo.' });
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [ready, lines, cep, cupom, attempt]);

  if (!ready) {
    return (
      <p className="muted" role="status">
        Carregando sacola…
      </p>
    );
  }

  if (lines.length === 0) {
    return (
      <div className={styles.emptyBag}>
        <p className="lead">Sua sacola está vazia.</p>
        <p className="muted">Escolha uma peça no catálogo para começar.</p>
        <Link href="/feminino" className="btn btn--primary">
          Continuar comprando
        </Link>
      </div>
    );
  }

  const ok = quote && quote.ok ? quote : null;
  const itemFor = (productId: string, variantId: string) =>
    ok?.items.find((i) => i.productId === productId && i.variantId === variantId);
  const shipping = ok?.shipping;
  const shippingIssue = shipping && shipping.status !== 'ok' ? shipping.message : null;

  return (
    <div className={styles.reviewLayout}>
      <div>
        <ul className={styles.lineList} aria-label="Itens da sacola">
          {lines.map((line) => {
            const product = catalog.find((p) => p.id === line.productId);
            const variant = product?.variants.find((v) => v.sku === line.variantId);
            const item = itemFor(line.productId, line.variantId);
            const name = item?.name ?? product?.name ?? 'Item';
            const available = item ? item.available : variant?.available ?? 0;
            const soldOut = !product || !variant || (item ? item.status === 'indisponivel' : false);
            const change = changes.find((c) => c.productId === line.productId && c.variantId === line.variantId);
            const short = item?.status === 'estoque_insuficiente';
            return (
              <li key={`${line.productId}:${line.variantId}`} className={styles.lineItem}>
                <div className={styles.lineThumb}>
                  <ProductArt art={product?.art ?? 'acessorio'} />
                </div>
                <div className={styles.lineBody}>
                  <div className={styles.lineTop}>
                    <p className={styles.lineName}>{name}</p>
                    <button
                      type="button"
                      className="btn btn--ghost btn--small"
                      onClick={() => remove(line.productId, line.variantId)}
                      aria-label={`Remover ${name}`}
                    >
                      Remover
                    </button>
                  </div>
                  <p className="muted">{item?.optionsLabel || variant?.label || ''}</p>

                  {soldOut ? (
                    <p className="field-error" role="alert">
                      Item indisponível. Remova para seguir com a compra.
                    </p>
                  ) : null}
                  {change ? (
                    <p className="field-error" role="alert">
                      Preço alterado: era {formatBRL(change.fromCents)}, agora {formatBRL(change.toCents)}.
                    </p>
                  ) : null}
                  {short ? (
                    <p className="field-error" role="alert">
                      Restam {available} {available === 1 ? 'unidade' : 'unidades'} desta variante.
                    </p>
                  ) : null}

                  <div className={styles.lineBottom}>
                    <div className="qty" role="group" aria-label={`Quantidade de ${name}`}>
                      <button
                        type="button"
                        onClick={() => setQty(line.productId, line.variantId, line.qty - 1)}
                        aria-label="Diminuir quantidade"
                      >
                        −
                      </button>
                      <span aria-live="polite">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() => setQty(line.productId, line.variantId, line.qty + 1)}
                        disabled={!variant || line.qty >= variant.available}
                        aria-label="Aumentar quantidade"
                      >
                        +
                      </button>
                    </div>
                    <span className="price">{item ? formatBRL(item.lineTotalCents) : 'Calculando…'}</span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="hint">
          <Link href="/feminino">Continuar comprando</Link>
        </p>
      </div>

      <aside className={styles.summary} aria-labelledby="resumo-titulo">
        <details className={styles.summaryBox} open>
          <summary className={styles.summaryToggle} id="resumo-titulo">
            Resumo da sacola
          </summary>

          <TextField
            id="cep-sacola"
            label="CEP para entrega"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={9}
            value={cep}
            onChange={(e) => setCep(e.target.value)}
            hint="Digite o CEP para calcular o frete. Você pode editar depois."
            error={shipping && shipping.status === 'cep_invalido' ? shipping.message : undefined}
          />

          <TextField
            id="cupom-sacola"
            label="Cupom de desconto"
            autoComplete="off"
            value={cupom}
            onChange={(e) => setCupom(e.target.value)}
            hint="Se houver cupom, ele é conferido no cálculo."
            error={ok?.couponError}
          />

          {quote && !quote.ok ? (
            <div role="alert">
              <p className="field-error">{quote.error}</p>
              <button
                type="button"
                className="btn btn--small"
                onClick={() => {
                  setQuote(null);
                  setAttempt((a) => a + 1);
                }}
              >
                Tentar de novo
              </button>
            </div>
          ) : null}

          <dl className={styles.totals}>
            <div>
              <dt>Subtotal</dt>
              <dd>{ok ? formatBRL(ok.subtotalCents) : '—'}</dd>
            </div>
            {ok?.totals && ok.totals.discountCents > 0 ? (
              <div>
                <dt>Desconto</dt>
                <dd>−{formatBRL(ok.totals.discountCents)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Frete</dt>
              <dd>
                {shipping?.status === 'ok' ? formatBRL(shipping.priceCents) : 'A calcular'}
              </dd>
            </div>
            <div className={styles.grandTotal}>
              <dt>Total</dt>
              <dd>{ok?.totals ? formatBRL(ok.totals.totalCents) : '—'}</dd>
            </div>
          </dl>

          {shippingIssue && shipping?.status !== 'cep_invalido' ? (
            <p className="notice notice--alerta" role="status">
              {shippingIssue}
            </p>
          ) : null}
          {shipping?.status === 'ok' ? (
            <p className="hint">
              {shipping.label}. {shipping.days}.
            </p>
          ) : null}
          <p className="hint">Desconto Pix é aplicado na etapa de pagamento. Nenhuma cobrança acontece nesta revisão.</p>

          {changes.length > 0 ? (
            <button
              type="button"
              className="btn btn--primary btn--block"
              onClick={() => replaceLines(acceptCurrentPrices(lines, currentPriceOf))}
            >
              Aceitar novos preços
            </button>
          ) : null}
          {changes.length === 0 && ok?.canCheckout ? (
            <Link href="/checkout" className="btn btn--primary btn--block">
              Finalizar compra
            </Link>
          ) : changes.length === 0 ? (
            <span className="btn btn--primary btn--block" aria-disabled="true">
              Finalizar compra
            </span>
          ) : null}
          {!ok?.canCheckout ? (
            <p className="hint">Revise os itens e informe um CEP com entrega disponível para continuar.</p>
          ) : null}
        </details>
      </aside>
    </div>
  );
}
