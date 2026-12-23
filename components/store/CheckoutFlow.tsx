'use client';

// Checkout em três etapas: 1 Dados, 2 Entrega, 3 Pagamento. O total vem do servidor e muda ao trocar o CEP.
// A chave de idempotência é criada uma vez por tentativa. Em erro, a sacola e os campos são mantidos.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { createCheckoutAction, quoteCartAction } from '@/app/actions/checkout';
import { useCart } from '@/components/cart/CartProvider';
import { formatBRL } from '@/lib/domain/money';
import { SelectField, TextField } from './Field';
import { loadCheckoutDraft, saveCheckoutDraft } from './checkout-draft';
import {
  normalizeAddressInput,
  UF_LIST,
  validateDados,
  validateEndereco,
  type CartQuote,
  type CartQuoteResult,
  type FieldErrors,
} from './checkout-rules';
import styles from './store.module.css';

export interface SavedAddressView {
  id: string;
  label: string;
  cep: string;
  street: string;
  number: string;
  complement?: string;
  district: string;
  city: string;
  uf: string;
}

interface CheckoutFlowProps {
  userName: string;
  userEmail?: string;
  guest?: boolean;
  addresses: SavedAddressView[];
  paymentMode: 'simulado' | 'mercado_pago';
  pixDiscountPercent: number;
}

type Step = 1 | 2 | 3;
const STEP_LABEL: Record<Step, string> = { 1: 'Dados', 2: 'Entrega', 3: 'Pagamento' };

function newAttemptKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function formatCep(cep: string): string {
  const d = cep.replace(/\D/g, '');
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : cep;
}

const EMPTY_NEW = { cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '' };

export function CheckoutFlow({ userName, userEmail = '', guest = false, addresses, paymentMode, pixDiscountPercent }: CheckoutFlowProps) {
  const router = useRouter();
  const { lines, ready } = useCart();
  const [attemptKey, setAttemptKey] = useState(newAttemptKey);
  const [step, setStep] = useState<Step>(1);
  const [name, setName] = useState(userName);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(userEmail);
  const [choice, setChoice] = useState<string>(addresses[0]?.id ?? 'novo');
  const [novo, setNovo] = useState(EMPTY_NEW);
  const [saveNew, setSaveNew] = useState(false);
  const [method, setMethod] = useState<'pix' | 'cartao'>('pix');
  const [cupom, setCupom] = useState('');
  const [draftReady, setDraftReady] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitErrors, setSubmitErrors] = useState<string[]>([]);
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [quoteTick, setQuoteTick] = useState(0);
  const [pending, startTransition] = useTransition();
  const requestId = useRef(0);

  const saved = choice === 'novo' ? null : addresses.find((a) => a.id === choice) ?? null;
  const cepAtivo = saved ? saved.cep : novo.cep;
  const ok: CartQuote | null = quote && quote.ok ? quote : null;

  // Rascunho da sacola: CEP e cupom já digitados lá aparecem aqui.
  useEffect(() => {
    const draft = loadCheckoutDraft();
    setCupom(draft.cupom);
    const match = addresses.find((a) => a.cep === draft.cep.replace(/\D/g, ''));
    if (match) setChoice(match.id);
    else if (draft.cep || addresses.length === 0) setChoice('novo');
    setNovo((n) => ({ ...n, cep: draft.cep }));
    setDraftReady(true);
  }, []);

  useEffect(() => {
    if (draftReady) saveCheckoutDraft({ cep: cepAtivo, cupom });
  }, [draftReady, cepAtivo, cupom]);

  // Mudou o CEP: frete e total anteriores não valem mais. Até a nova cotação, o avanço fica bloqueado.
  useEffect(() => {
    setQuote(null);
  }, [cepAtivo]);

  // Recalcula preço, frete, desconto e total no servidor a cada mudança relevante.
  useEffect(() => {
    if (!ready || lines.length === 0) return;
    const id = ++requestId.current;
    const timer = window.setTimeout(() => {
      quoteCartAction({ lines, cep: cepAtivo, couponCode: cupom || undefined, method })
        .then((r) => {
          if (id === requestId.current) setQuote(r);
        })
        .catch(() => {
          if (id === requestId.current) setQuote({ ok: false, error: 'Não foi possível calcular agora. Tente de novo.' });
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [ready, lines, cepAtivo, cupom, method, quoteTick]);

  function goTo(next: Step) {
    setErrors({});
    setSubmitErrors([]);
    setStep(next);
  }

  function continueFromDados() {
    const e = validateDados({ name: name.trim(), phone });
    if (guest && !email.includes('@')) e.email = 'Informe um e-mail válido para acompanhar o pedido.';
    setErrors(e);
    if (Object.keys(e).length === 0) goTo(2);
  }

  function continueFromEntrega() {
    const e = saved ? {} : validateEndereco(normalizeAddressInput(novo));
    if (Object.keys(e).length > 0) {
      setErrors(e);
      return;
    }
    if (!ok) {
      setErrors({ entrega: 'Aguarde o cálculo do frete para continuar.' });
      return;
    }
    if (ok.shipping.status !== 'ok') {
      setErrors({ entrega: ok.shipping.message });
      return;
    }
    goTo(3);
  }

  function confirm() {
    if (!ok || !ok.canCheckout || !ok.totals) {
      setSubmitErrors(['Revise a sacola, o frete e o cupom antes de confirmar.']);
      return;
    }
    const expectedTotalCents = ok.totals.totalCents;
    setSubmitErrors([]);
    startTransition(async () => {
      const result = await createCheckoutAction({
        lines,
        name: name.trim(),
        phone,
        email: guest ? email : undefined,
        addressId: saved ? saved.id : undefined,
        address: saved ? undefined : normalizeAddressInput(novo),
        saveAddress: saved ? false : saveNew,
        method,
        couponCode: cupom.trim() || undefined,
        idempotencyKey: attemptKey,
        expectedTotalCents,
      });
      // A sacola só é esvaziada quando o pagamento é confirmado (ver pedido/[id]).
      if (result.ok) {
        router.push(`/pedido/${result.orderId}`);
        return;
      }
      // Tentativa recusada ou expirada: a próxima usa outra chave, para não reaproveitar o pedido anterior.
      if (result.retryable) setAttemptKey(newAttemptKey());
      // O total mudou: recalcula no servidor e mostra o novo valor antes de nova confirmação.
      if (result.totalChanged) {
        setQuote(null);
        setQuoteTick((t) => t + 1);
        setStep(3);
      }
      setSubmitErrors([...result.errors, ...(result.shortages ?? [])]);
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        if (result.fieldErrors.name || result.fieldErrors.phone) setStep(1);
        else if (Object.keys(result.fieldErrors).length) setStep(2);
      }
    });
  }

  if (ready && lines.length === 0) {
    return (
      <div className={styles.emptyBag}>
        <p className="lead">Sua sacola está vazia.</p>
        <p className="muted">Escolha as peças antes de finalizar a compra.</p>
        <Link href="/roupas" className="btn btn--primary">
          Continuar comprando
        </Link>
      </div>
    );
  }

  const discountLabel = ok?.totals?.discountSource === 'pix' ? 'Desconto Pix' : 'Cupom';
  const calculando = quote === null && lines.length > 0;

  return (
    <div className={styles.checkoutLayout}>
      <div>
        <ol className={styles.steps} aria-label="Etapas da compra">
          {([1, 2, 3] as Step[]).map((n) => (
            <li key={n}>
              <button
                type="button"
                className={styles.stepBtn}
                aria-current={step === n ? 'step' : undefined}
                disabled={n > step}
                onClick={() => goTo(n)}
              >
                {n}. {STEP_LABEL[n]}
              </button>
            </li>
          ))}
        </ol>

        {step === 1 ? (
          <section className={styles.stepPanel} aria-labelledby="etapa-dados">
            <h2 id="etapa-dados" className="h2">
              Dados
            </h2>
            <p className="muted">{guest ? 'Compra como visitante. Informe seus dados para a entrega.' : `Conta confirmada: ${userName}.`}</p>
            {guest ? (
              <TextField
                id="email"
                label="E-mail"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
              />
            ) : null}
            <TextField
              id="nome"
              label="Nome completo"
              autoComplete="name"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={errors.name}
            />
            <TextField
              id="telefone"
              label="Telefone com DDD"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              hint="Usamos este número para avisar sobre a entrega."
              error={errors.phone}
            />
            <div className={styles.stepActions}>
              <Link href="/sacola" className="btn">
                Voltar à sacola
              </Link>
              <button type="button" className="btn btn--primary" onClick={continueFromDados}>
                Continuar para entrega
              </button>
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className={styles.stepPanel} aria-labelledby="etapa-entrega">
            <h2 id="etapa-entrega" className="h2">
              Entrega
            </h2>

            {addresses.length > 0 ? (
              <fieldset className={styles.optionGroup}>
                <legend className={styles.legend}>Endereço</legend>
                {addresses.map((a) => (
                  <label key={a.id} className={styles.radioCard}>
                    <input type="radio" name="endereco" value={a.id} checked={choice === a.id} onChange={() => setChoice(a.id)} />
                    <span>
                      <strong>{a.label}</strong>
                      <br />
                      {a.street}, {a.number}
                      {a.complement ? `, ${a.complement}` : ''} · {a.district}
                      <br />
                      {a.city}/{a.uf} · CEP {formatCep(a.cep)}
                    </span>
                  </label>
                ))}
                <label className={styles.radioCard}>
                  <input type="radio" name="endereco" value="novo" checked={choice === 'novo'} onChange={() => setChoice('novo')} />
                  <span>Usar outro endereço</span>
                </label>
              </fieldset>
            ) : null}

            {choice === 'novo' ? (
              <div className={styles.addressGrid}>
                <TextField
                  id="cep"
                  label="CEP"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={9}
                  value={novo.cep}
                  onChange={(e) => setNovo({ ...novo, cep: e.target.value })}
                  hint="Digite o CEP. Você pode editar todos os campos."
                  error={errors.cep}
                />
                <TextField
                  id="logradouro"
                  label="Rua, avenida ou logradouro"
                  autoComplete="address-line1"
                  value={novo.street}
                  onChange={(e) => setNovo({ ...novo, street: e.target.value })}
                  error={errors.street}
                />
                <TextField
                  id="numero"
                  label="Número"
                  value={novo.number}
                  onChange={(e) => setNovo({ ...novo, number: e.target.value })}
                  error={errors.number}
                />
                <TextField
                  id="complemento"
                  label="Complemento (opcional)"
                  value={novo.complement}
                  onChange={(e) => setNovo({ ...novo, complement: e.target.value })}
                  error={errors.complement}
                />
                <TextField
                  id="bairro"
                  label="Bairro"
                  value={novo.district}
                  onChange={(e) => setNovo({ ...novo, district: e.target.value })}
                  error={errors.district}
                />
                <TextField
                  id="cidade"
                  label="Cidade"
                  autoComplete="address-level2"
                  value={novo.city}
                  onChange={(e) => setNovo({ ...novo, city: e.target.value })}
                  error={errors.city}
                />
                <SelectField
                  id="uf"
                  label="UF"
                  autoComplete="address-level1"
                  value={novo.uf}
                  onChange={(e) => setNovo({ ...novo, uf: e.target.value })}
                  error={errors.uf}
                >
                  <option value="">Escolha a UF</option>
                  {UF_LIST.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </SelectField>
                <label className="checkbox">
                  <input type="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                  Salvar este endereço na minha conta
                </label>
              </div>
            ) : null}

            <div className={styles.shipBox} aria-live="polite">
              {quote && !quote.ok ? (
                <p className="field-error" role="alert">
                  {quote.error}
                </p>
              ) : !ok ? (
                <p className="muted">Calculando frete…</p>
              ) : ok.shipping.status === 'ok' ? (
                <p>
                  <strong>{ok.shipping.label}</strong>: {formatBRL(ok.shipping.priceCents)}. {ok.shipping.days}.
                </p>
              ) : (
                <p className="notice notice--alerta" role="status">
                  {ok.shipping.message}
                </p>
              )}
            </div>
            {errors.entrega ? (
              <p className="field-error" role="alert">
                {errors.entrega}
              </p>
            ) : null}

            <div className={styles.stepActions}>
              <button type="button" className="btn" onClick={() => goTo(1)}>
                Voltar
              </button>
              <button type="button" className="btn btn--primary" onClick={continueFromEntrega}>
                Continuar para pagamento
              </button>
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className={styles.stepPanel} aria-labelledby="etapa-pagamento">
            <h2 id="etapa-pagamento" className="h2">
              Pagamento
            </h2>

            <fieldset className={styles.optionGroup}>
              <legend className={styles.legend}>Forma de pagamento</legend>
              <label className={styles.radioCard}>
                <input type="radio" name="pagamento" value="pix" checked={method === 'pix'} onChange={() => setMethod('pix')} />
                <span>
                  <strong>Pix</strong>
                  <br />
                  <span className="hint">
                    Pagamento instantâneo. O código Pix Copia e Cola aparece depois da confirmação.
                    {pixDiscountPercent > 0 ? ` Desconto Pix de ${pixDiscountPercent}% quando aplicável.` : ''}
                  </span>
                </span>
              </label>
              <label className={styles.radioCard}>
                <input
                  type="radio"
                  name="pagamento"
                  value="cartao"
                  checked={method === 'cartao'}
                  disabled={paymentMode !== 'simulado'}
                  onChange={() => setMethod('cartao')}
                />
                <span>
                  <strong>Cartão de crédito</strong>
                  <br />
                  {paymentMode === 'simulado' ? (
                    <span className="hint">
                      Modo de simulação: nenhum cartão é cobrado e nenhum dado de cartão é pedido nesta prévia.
                    </span>
                  ) : (
                    <span className="hint">
                      Pagamento indisponível no momento. Tente de novo em instantes.
                    </span>
                  )}
                </span>
              </label>
            </fieldset>

            <TextField
              id="cupom"
              label="Cupom de desconto (opcional)"
              autoComplete="off"
              value={cupom}
              onChange={(e) => setCupom(e.target.value)}
              hint="Confira o total antes de confirmar."
              error={ok?.couponError}
            />

            <div className={styles.stepActions}>
              <button type="button" className="btn" onClick={() => goTo(2)}>
                Voltar
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={confirm}
                disabled={pending || !ok?.canCheckout}
                aria-busy={pending || undefined}
              >
                {pending ? 'Confirmando…' : 'Confirmar pedido'}
              </button>
            </div>
            <p className="hint">O estoque fica reservado por 15 minutos enquanto o pagamento não é confirmado.</p>
            {ok && !ok.canCheckout ? (
              <p className="hint">Há itens, CEP ou cupom pendentes. Revise a sacola ou o endereço.</p>
            ) : null}
            {submitErrors.length > 0 ? (
              <div className="notice notice--erro" role="alert">
                {submitErrors.map((e) => (
                  <p key={e} style={{ margin: '0 0 6px' }}>
                    {e}
                  </p>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>

      <aside className={styles.summary} aria-labelledby="resumo-pedido">
        <details className={styles.summaryBox} open>
          <summary id="resumo-pedido" className={styles.summaryToggle}>
            Resumo do pedido{ok?.totals ? ` · ${formatBRL(ok.totals.totalCents)}` : ''}
          </summary>
          {ok ? (
            <ul className={styles.miniList}>
              {ok.items.map((i) => (
                <li key={`${i.productId}:${i.variantId}`}>
                  <span>
                    {i.qty}× {i.name}
                    {i.optionsLabel ? ` (${i.optionsLabel})` : ''}
                    {i.status !== 'ok' ? <span className="field-error"> · ajuste na sacola</span> : null}
                  </span>
                  <span>{formatBRL(i.lineTotalCents)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <dl className={styles.totals}>
            <div>
              <dt>Subtotal</dt>
              <dd>{ok ? formatBRL(ok.subtotalCents) : '—'}</dd>
            </div>
            {ok?.totals && ok.totals.discountCents > 0 ? (
              <div>
                <dt>{discountLabel}</dt>
                <dd>−{formatBRL(ok.totals.discountCents)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Entrega</dt>
              <dd>{ok?.shipping.status === 'ok' ? formatBRL(ok.shipping.priceCents) : calculando ? 'Calculando' : 'A calcular'}</dd>
            </div>
            <div className={styles.grandTotal}>
              <dt>Total</dt>
              <dd>{ok?.totals ? formatBRL(ok.totals.totalCents) : calculando ? 'Calculando' : '—'}</dd>
            </div>
          </dl>
        </details>
      </aside>
    </div>
  );
}
