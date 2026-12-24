'use client';

// Revisão ampliada da sacola (guia, página 11; prompt, seção 12): a mesma lista do painel lateral, com miniaturas
// maiores, e o "Resumo" à direita, tudo sobre o marfim (a coluna do resumo não é pintada). No celular, a lista
// vem antes do resumo. Preço, estoque, frete e cupom vêm do servidor (quoteCartAction). Nada é cobrado aqui.
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react';
import { quoteCartAction } from '@/app/actions/checkout';
import { useCart } from '@/components/cart/CartProvider';
import { LinhaSacola } from '@/components/cart/LinhaSacola';
import s from '@/components/cart/sacola.module.css';
import { acceptCurrentPrices, lineKey, priceChanges } from '@/lib/domain/cart';
import { formatBRL } from '@/lib/domain/money';
import { AvisoPixAberto } from './AvisoPixAberto';
import { TextField } from './Field';
import type { CartQuoteResult } from './checkout-rules';
import { loadCheckoutDraft, saveCheckoutDraft } from './checkout-draft';

/** Destino de "Continuar comprando" quando não há página anterior para voltar. */
const VOLTAR_AS_PECAS = '/feminino';

function digitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** CEP com hífen enquanto a pessoa digita (00000-000). */
function formatarCep(valor: string): string {
  const d = digitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function Sinal({ aberto }: { aberto: boolean }) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path d={aberto ? 'M3 9h12' : 'M3 9h12M9 3v12'} />
    </svg>
  );
}

function Titulo({ quantidade, alvo }: { quantidade?: number; alvo?: Ref<HTMLHeadingElement> }) {
  return (
    <h1 ref={alvo} id="sacola-titulo" className={`h1 ${s.paginaTitulo}`} tabIndex={-1}>
      <em>Sacola</em>
      {quantidade ? ` (${quantidade})` : null}
    </h1>
  );
}

export function CartReview({ pixDiscountPercent = 0 }: { pixDiscountPercent?: number }) {
  const { lines, catalog, count, ready, setQty, remove, replaceLines } = useCart();
  const currentPriceOf = (productId: string) => catalog.find((p) => p.id === productId)?.priceCents;
  const changes = priceChanges(lines, currentPriceOf);

  // CEP: o que está no campo. Vale para o cálculo quando está completo ou quando a pessoa confirma com "OK".
  const [cep, setCep] = useState('');
  const [cepConfirmado, setCepConfirmado] = useState(false);
  // Cupom: o campo e o código aplicado ao cálculo são separados (só vale depois de "Aplicar").
  const [cupomCampo, setCupomCampo] = useState('');
  const [cupom, setCupom] = useState('');
  const [cupomAberto, setCupomAberto] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const requestId = useRef(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const campoCupom = useRef<HTMLFormElement>(null);

  const cepParaCotar = cepConfirmado || digitos(cep).length === 8 ? cep : '';

  useEffect(() => {
    const draft = loadCheckoutDraft();
    setCep(formatarCep(draft.cep));
    setCupom(draft.cupom);
    setCupomCampo(draft.cupom);
    setCupomAberto(draft.cupom !== '');
    setDraftReady(true);
  }, []);

  // O checkout recebe só o que foi de fato usado no cálculo: CEP completo e cupom aplicado.
  useEffect(() => {
    if (draftReady) saveCheckoutDraft({ cep: digitos(cepParaCotar).length === 8 ? cepParaCotar : '', cupom });
  }, [cepParaCotar, cupom, draftReady]);

  useEffect(() => {
    if (!ready || !draftReady) return;
    if (lines.length === 0) {
      setQuote(null);
      setCalculando(false);
      return;
    }
    const id = ++requestId.current;
    setCalculando(true);
    const timer = window.setTimeout(() => {
      quoteCartAction({ lines, cep: cepParaCotar, couponCode: cupom || undefined, method: 'cartao' })
        .then((r) => {
          if (id !== requestId.current) return;
          setQuote(r);
          setCalculando(false);
        })
        .catch(() => {
          if (id !== requestId.current) return;
          setQuote({ ok: false, error: 'Não foi possível calcular agora. Tente de novo.' });
          setCalculando(false);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [ready, draftReady, lines, cepParaCotar, cupom, attempt]);

  if (!ready) {
    return (
      <div className={s.carregando}>
        <Titulo />
        <p className="muted" role="status">
          Carregando sacola…
        </p>
      </div>
    );
  }

  // Sacola vazia: os totais somem e fica o caminho de volta às peças.
  if (lines.length === 0) {
    return (
      <div className={s.semItens}>
        <Titulo alvo={titulo} />
        <p className={s.semItensTexto}>Sua sacola está vazia. Escolha uma peça para começar.</p>
        <Link href={VOLTAR_AS_PECAS} className="btn btn--primary">
          Continuar comprando
        </Link>
      </div>
    );
  }

  const ok = quote && quote.ok ? quote : null;
  const itemFor = (productId: string, variantId: string) =>
    ok?.items.find((i) => i.productId === productId && i.variantId === variantId);
  const shipping = ok?.shipping;

  const itens = lines.map((line) => {
    const product = catalog.find((p) => p.id === line.productId);
    const variant = product?.variants.find((v) => v.sku === line.variantId);
    const item = itemFor(line.productId, line.variantId);
    const disponivel = item ? item.available : variant?.available ?? 0;
    const ausente = !product || !variant;
    const esgotado = item ? item.status === 'indisponivel' : disponivel <= 0;
    const falta = !esgotado && (item ? item.status === 'estoque_insuficiente' : disponivel < line.qty);
    const change = changes.find((c) => c.productId === line.productId && c.variantId === line.variantId);
    const avisos: string[] = [];
    if (esgotado) avisos.push('Item indisponível. Remova para seguir com a compra.');
    if (change) avisos.push(`Preço alterado: era ${formatBRL(change.fromCents)}, agora ${formatBRL(change.toCents)}.`);
    if (falta) avisos.push(`Restam ${disponivel} ${disponivel === 1 ? 'unidade' : 'unidades'} desta variação.`);
    return { line, product, variant, item, disponivel, avisos, comProblema: ausente || esgotado || falta };
  });

  const subtotalLocal = itens.reduce((soma, i) => soma + (i.product && i.variant ? i.product.priceCents * i.line.qty : 0), 0);
  const subtotal = ok ? ok.subtotalCents : subtotalLocal;
  const desconto = ok?.totals && !calculando ? ok.totals.discountCents : 0;
  const erroDeCalculo = quote && !quote.ok ? quote.error : null;
  const erroDoCupom = !calculando && cupom ? ok?.couponError : undefined;
  const cupomValendo = cupom !== '' && !calculando && !!ok && !ok.couponError;

  const erroDoCep = calculando
    ? undefined
    : shipping?.status === 'cep_invalido'
      ? shipping.message
      : cepConfirmado && shipping?.status === 'sem_cep'
        ? shipping.message
        : undefined;

  let frete = 'A calcular';
  if (cepParaCotar && calculando) frete = 'Calculando…';
  else if (shipping?.status === 'ok') frete = shipping.priceCents === 0 ? 'Grátis' : formatBRL(shipping.priceCents);
  else if (shipping?.status === 'indisponivel') frete = 'Indisponível';

  const itensComProblema = itens.some((i) => i.comProblema);
  const podeFinalizar = changes.length === 0 && !itensComProblema && !erroDeCalculo && !erroDoCupom;

  // Ao tirar um item, o botão que tinha o foco some: o foco vai para o título, que traz a nova quantidade.
  const focarTitulo = () => window.requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }));

  function aoEnviarCep(e: FormEvent) {
    e.preventDefault();
    setCepConfirmado(true);
  }

  function aoEnviarCupom(e: FormEvent) {
    e.preventDefault();
    setCupom(cupomCampo.trim());
  }

  function removerCupom() {
    setCupom('');
    setCupomCampo('');
    window.requestAnimationFrame(() => campoCupom.current?.querySelector('input')?.focus());
  }

  return (
    <div className={s.pagina}>
      <Titulo quantidade={count} alvo={titulo} />

      <div className={s.paginaItens}>
        <ul className={s.lista} aria-label="Itens da sacola">
          {itens.map(({ line, product, variant, item, disponivel, avisos }) => (
            <LinhaSacola
              ampliada
              key={lineKey(line)}
              product={product}
              variant={variant}
              qty={line.qty}
              sizes="(min-width: 1456px) 160px, (min-width: 946px) 11vw, 104px"
              nome={item && item.status !== 'indisponivel' ? item.name : undefined}
              opcoes={item?.optionsLabel || undefined}
              totalCents={item && item.status !== 'indisponivel' ? item.lineTotalCents : undefined}
              disponivel={disponivel}
              avisos={avisos}
              onQty={(qty) => {
                setQty(line.productId, line.variantId, qty);
                if (qty <= 0) focarTitulo();
              }}
              onRemove={() => {
                remove(line.productId, line.variantId);
                focarTitulo();
              }}
            />
          ))}
        </ul>
      </div>

      <h2 id="resumo-titulo" className={`h2 ${s.resumoTitulo}`}>
        Resumo
      </h2>

      <section className={s.resumo} aria-labelledby="resumo-titulo">
        <form className={s.bloco} onSubmit={aoEnviarCep} noValidate>
          <p className={s.rotulo}>Calcular frete</p>
          <div className={s.par}>
            <TextField
              id="cep-sacola"
              label="CEP"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={9}
              value={cep}
              onChange={(e) => {
                setCep(formatarCep(e.target.value));
                setCepConfirmado(false);
              }}
              error={erroDoCep}
            />
            <button type="submit" className={s.ok} aria-label="OK, calcular frete">
              OK
            </button>
          </div>
          {!calculando && shipping?.status === 'ok' ? (
            <p className={s.entrega} role="status">
              <strong>{shipping.label}</strong>. {shipping.days}.
            </p>
          ) : null}
          {!calculando && shipping?.status === 'indisponivel' ? (
            <p className={`notice notice--alerta ${s.blocoAviso}`} role="status">
              {shipping.message}
            </p>
          ) : null}
        </form>

        <div className={`${s.bloco} ${s.blocoCupom}`}>
          <button
            type="button"
            className={s.cupomAlternar}
            aria-expanded={cupomAberto}
            aria-controls="cupom-sacola-area"
            onClick={() => setCupomAberto((a) => !a)}
          >
            <span>
              Cupom de desconto
              {cupomValendo && !cupomAberto ? `: ${cupom.toUpperCase()}` : ''}
            </span>
            <Sinal aberto={cupomAberto} />
          </button>
          <div id="cupom-sacola-area" className={s.cupomCorpo} hidden={!cupomAberto}>
            {cupomValendo ? (
              <p className={s.cupomAplicado} role="status">
                <span>
                  Cupom <strong>{cupom.toUpperCase()}</strong> aplicado.
                  {ok?.totals ? '' : ' O desconto entra no total depois do cálculo do frete.'}
                </span>
                <button type="button" className={s.linkDiscreto} onClick={removerCupom}>
                  Remover cupom
                </button>
              </p>
            ) : (
              <form ref={campoCupom} className={s.par} onSubmit={aoEnviarCupom} noValidate>
                <TextField
                  id="cupom-sacola"
                  label="Código do cupom"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={40}
                  value={cupomCampo}
                  onChange={(e) => setCupomCampo(e.target.value)}
                  error={erroDoCupom}
                />
                <button type="submit" className={s.ok}>
                  Aplicar
                </button>
              </form>
            )}
          </div>
        </div>

        <dl className={s.totais}>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatBRL(subtotal)}</dd>
          </div>
          {desconto > 0 ? (
            <div>
              <dt>Desconto</dt>
              <dd>−{formatBRL(desconto)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Frete</dt>
            <dd>{frete}</dd>
          </div>
          {ok?.totals && !calculando ? (
            <div className={s.total}>
              <dt>Total</dt>
              <dd>{formatBRL(ok.totals.totalCents)}</dd>
            </div>
          ) : null}
        </dl>

        {pixDiscountPercent > 0 ? (
          <p className={s.nota}>Pagando com Pix, o desconto de {pixDiscountPercent}% entra na etapa de pagamento.</p>
        ) : null}

        {erroDeCalculo ? (
          <div className={s.erroCalculo} role="alert">
            <p className="field-error">{erroDeCalculo}</p>
            <button
              type="button"
              className={s.linkDiscreto}
              onClick={() => {
                setQuote(null);
                setAttempt((a) => a + 1);
              }}
            >
              Tentar de novo
            </button>
          </div>
        ) : null}

        <div className={s.acoes}>
          {ok?.pixAberto ? <AvisoPixAberto pix={ok.pixAberto} /> : null}
          {changes.length > 0 ? (
            <>
              <button
                type="button"
                className="btn btn--primary btn--block"
                onClick={() => replaceLines(acceptCurrentPrices(lines, currentPriceOf))}
              >
                Aceitar novos preços
              </button>
              <p className={s.nota} role="status">
                O preço de um item mudou desde que entrou na sacola. Confira o valor marcado antes de seguir.
              </p>
            </>
          ) : podeFinalizar ? (
            <Link href="/checkout" className="btn btn--primary btn--block">
              Finalizar compra
            </Link>
          ) : (
            <>
              <button type="button" className="btn btn--primary btn--block" disabled aria-describedby="sacola-pendencia">
                Finalizar compra
              </button>
              <p id="sacola-pendencia" className={s.nota} role="status">
                {itensComProblema
                  ? 'Ajuste ou remova os itens marcados para continuar.'
                  : erroDoCupom
                    ? 'Corrija ou remova o cupom para continuar.'
                    : 'Calcule de novo para continuar.'}
              </p>
            </>
          )}
          <Link href={VOLTAR_AS_PECAS} className={s.continuar}>
            Continuar comprando
          </Link>
        </div>
      </section>
    </div>
  );
}
