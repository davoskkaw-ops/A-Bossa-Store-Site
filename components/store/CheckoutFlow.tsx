'use client';

// Checkout em três etapas (guia, página 13; prompt, seção 13): 1 Dados, 2 Entrega, 3 Pagamento.
// Uma decisão por tela na coluna maior e o resumo "Seu pedido" numa superfície linho à direita; no celular o
// resumo vira uma faixa que recolhe e expande. O total vem do servidor e muda ao trocar CEP, cupom ou pagamento.
// A chave de idempotência é criada uma vez por tentativa. Em erro, a sacola e os campos são mantidos; ao recarregar
// ou voltar pelo navegador, também (rascunho da sessão, sem dados de cartão).
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { createCheckoutAction, quoteCartAction } from '@/app/actions/checkout';
import { useCart } from '@/components/cart/CartProvider';
import { miniaturaDoResumo, PROPORCAO_RESUMO } from '@/components/cart/miniatura';
import { FotoPeca } from '@/components/ui/FotoPeca';
import type { CartLine } from '@/lib/domain/cart';
import { lineKey } from '@/lib/domain/cart';
import { textoCurtoDaParcela, textoDaParcela } from '@/lib/domain/parcelas';
import { formatBRL } from '@/lib/domain/money';
import { PRAZO_RETIRADA, ROTULO_RETIRADA } from '@/lib/domain/retirada';
import { useBuscaPorCep } from './busca-cep';
import { AvisoPixAberto } from './AvisoPixAberto';
import { SelectField, TextField } from './Field';
import { RebuyButton } from './RebuyButton';
import {
  comCepDaSacola,
  ENDERECO_VAZIO,
  loadCheckoutDraft,
  loadDadosDraft,
  saveCheckoutDraft,
  saveDadosDraft,
  type NovoEndereco,
} from './checkout-draft';
import {
  normalizeAddressInput,
  UF_LIST,
  validateDados,
  validateEndereco,
  type CartQuote,
  type CartQuoteResult,
  type FieldErrors,
} from './checkout-rules';
import s from './checkout.module.css';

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

/** Outra tentativa de pagamento do mesmo pedido: os itens são os dele e os dados de entrega voltam preenchidos. */
export interface RetomadaView {
  orderId: string;
  /** true quando o Pix ainda está no prazo e a pessoa quer trocar a forma de pagamento. */
  aberto: boolean;
  orderNumber: number;
  name: string;
  phone: string;
  address: Omit<SavedAddressView, 'id' | 'label'>;
  retirada: boolean;
  method: 'pix' | 'cartao';
  parcelas: number;
  /** Cupom guardado no pedido: vale em qualquer aba ou sessão. */
  cupom: string;
  /** Subtotal da última tentativa, para avisar quando o preço dos itens mudou. */
  subtotalCents: number;
  lines: CartLine[];
}

interface CheckoutFlowProps {
  /** Dono do rascunho: o de outra conta, na mesma aba, não é lido. */
  userId: string;
  userName: string;
  userEmail: string;
  addresses: SavedAddressView[];
  paymentMode: 'simulado' | 'mercado_pago';
  pixDiscountPercent: number;
  /** Formas que a loja aceita agora. O servidor confere de novo ao confirmar. */
  formas: { pix: boolean; cartao: boolean };
  /** Foto no corpo de cada variação (por SKU, sempre da mesma cor), para as miniaturas do resumo. */
  fotosNoCorpo?: Record<string, string>;
  /** Instruções da retirada combinada. Ausente = a loja só entrega. */
  retirada?: string | null;
  retomada?: RetomadaView | null;
}

type Step = 1 | 2 | 3;
const ETAPAS: { n: Step; nome: string }[] = [
  { n: 1, nome: 'Dados' },
  { n: 2, nome: 'Entrega' },
  { n: 3, nome: 'Pagamento' },
];

/** Destino de "Continuar comprando" quando a sacola está vazia. */
const VOLTAR_AS_PECAS = '/feminino';

function newAttemptKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function digitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** CEP com hífen enquanto a pessoa digita (00000-000). */
function formatarCep(valor: string): string {
  const d = digitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function formatarTelefone(valor: string): string {
  const d = digitos(valor);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return valor;
}

function semErros(erros: FieldErrors): boolean {
  return Object.keys(erros).length === 0;
}

/** Campo de cada erro de validação, na ordem em que aparecem na tela. */
const CAMPO_DO_ERRO: [string, string][] = [
  ['name', 'nome'],
  ['phone', 'telefone'],
  ['cep', 'cep'],
  ['street', 'logradouro'],
  ['number', 'numero'],
  ['complement', 'complemento'],
  ['district', 'bairro'],
  ['city', 'cidade'],
  ['uf', 'uf'],
];

/** Leva o foco ao primeiro campo com erro, para a correção começar por ele. */
function focarPrimeiroErro(erros: FieldErrors) {
  const alvo = CAMPO_DO_ERRO.find(([chave]) => erros[chave]);
  if (!alvo) return;
  // Depois da troca de etapa (quando o erro veio do servidor), para o campo já existir na tela.
  window.setTimeout(() => document.getElementById(alvo[1])?.focus(), 60);
}

function estadoInicial(
  userName: string,
  addresses: SavedAddressView[],
  retomada: RetomadaView | null,
  paymentMode: CheckoutFlowProps['paymentMode'],
  podeRetirar: boolean,
): { step: Step; name: string; phone: string; choice: string; novo: NovoEndereco; retirar: boolean; method: 'pix' | 'cartao' } {
  if (!retomada) {
    return { step: 1, name: userName, phone: '', choice: addresses[0]?.id ?? 'novo', novo: ENDERECO_VAZIO, retirar: false, method: 'pix' };
  }
  const a = retomada.address;
  const igual = addresses.find(
    (x) => x.cep === a.cep && x.street === a.street && x.number === a.number && (x.complement ?? '') === (a.complement ?? ''),
  );
  const novo: NovoEndereco = igual
    ? ENDERECO_VAZIO
    : {
        cep: formatarCep(a.cep),
        street: a.street,
        number: a.number,
        complement: a.complement ?? '',
        district: a.district,
        city: a.city,
        uf: a.uf,
      };
  const name = retomada.name || userName;
  const phone = formatarTelefone(retomada.phone);
  const dadosOk = semErros(validateDados({ name: name.trim(), phone }));
  const retirar = podeRetirar && retomada.retirada;
  const enderecoOk = igual || retirar ? true : semErros(validateEndereco(normalizeAddressInput(novo)));
  return {
    step: !dadosOk ? 1 : !enderecoOk ? 2 : 3,
    name,
    phone,
    choice: igual ? igual.id : 'novo',
    novo,
    retirar,
    method: retomada.method === 'cartao' && paymentMode === 'simulado' ? 'cartao' : 'pix',
  };
}

function Visto() {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path d="M3 9.6l3.7 3.7L15 5" />
    </svg>
  );
}

function Sinal({ aberto }: { aberto: boolean }) {
  return (
    <svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path d={aberto ? 'M3 9h12' : 'M3 9h12M9 3v12'} />
    </svg>
  );
}

function Seta() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d="M2 4.5l5 5 5-5" />
    </svg>
  );
}

function IconeCartao() {
  return (
    <svg viewBox="0 0 48 36" aria-hidden="true" focusable="false">
      <rect x="2.5" y="4.5" width="43" height="27" rx="2.5" />
      <rect x="2.5" y="10" width="43" height="5.5" style={{ fill: 'var(--cafe)', stroke: 'none' }} />
      <path d="M9 22.5h8M9 26.2h5" />
    </svg>
  );
}

export function CheckoutFlow({
  userId,
  userName,
  userEmail,
  addresses,
  paymentMode,
  pixDiscountPercent,
  formas,
  fotosNoCorpo,
  retirada = null,
  retomada = null,
}: CheckoutFlowProps) {
  const router = useRouter();
  const { lines: sacola, catalog, ready } = useCart();
  // Numa nova tentativa a compra é a do pedido: a sacola fica como está.
  const lines = retomada ? retomada.lines : sacola;
  const [attemptKey, setAttemptKey] = useState(newAttemptKey);
  const [inicio] = useState(() => estadoInicial(userName, addresses, retomada, paymentMode, retirada !== null));
  const [step, setStep] = useState<Step>(inicio.step);
  const [name, setName] = useState(inicio.name);
  const [phone, setPhone] = useState(inicio.phone);
  const [choice, setChoice] = useState<string>(inicio.choice);
  const [novo, setNovo] = useState<NovoEndereco>(inicio.novo);
  const [saveNew, setSaveNew] = useState(false);
  const [retirar, setRetirar] = useState(inicio.retirar);
  const [method, setMethod] = useState<'pix' | 'cartao'>(formas[inicio.method] ? inicio.method : formas.pix ? 'pix' : 'cartao');
  const [numeroDeParcelas, setNumeroDeParcelas] = useState(retomada?.parcelas ?? 1);
  // Cupom: o campo e o código aplicado ao cálculo são separados (só vale depois de "Aplicar").
  const [cupomCampo, setCupomCampo] = useState('');
  const [cupom, setCupom] = useState('');
  const [cupomAberto, setCupomAberto] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitErrors, setSubmitErrors] = useState<string[]>([]);
  /** Esta mesma sacola já foi paga há pouco: outro pedido igual pede uma confirmação própria. */
  const [jaComprada, setJaComprada] = useState<{ orderId: string; orderNumber: number } | null>(null);
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [quoteTick, setQuoteTick] = useState(0);
  const [resumoAberto, setResumoAberto] = useState(false);
  const [pending, startTransition] = useTransition();
  const requestId = useRef(0);
  const titulo = useRef<HTMLHeadingElement>(null);
  const etapaAnterior = useRef<Step>(inicio.step);
  const campoCupom = useRef<HTMLFormElement>(null);

  const saved = choice === 'novo' ? null : addresses.find((a) => a.id === choice) ?? null;
  const cepAtivo = saved ? saved.cep : novo.cep;
  const cepCompleto = digitos(cepAtivo).length === 8;
  const ok: CartQuote | null = quote && quote.ok ? quote : null;
  const buscaCep = useBuscaPorCep(
    novo.cep,
    draftReady && choice === 'novo',
    () => novo,
    (campos) => {
      setNovo((n) => ({ ...n, ...campos }));
      limparErros(...Object.keys(campos));
    },
  );

  // Rascunho da sacola: CEP e cupom já usados lá aparecem aqui. Numa nova tentativa, valem o endereço e o cupom do pedido.
  useEffect(() => {
    const draft = loadCheckoutDraft();
    const guardado = loadDadosDraft(userId, addresses, retirada !== null, retomada?.orderId);
    const codigo = retomada ? guardado?.cupom ?? retomada.cupom : draft.cupom;
    setCupom(codigo);
    setCupomCampo(codigo);
    setCupomAberto(codigo !== '');
    if (retomada && !guardado) buscaCep.marcar(digitos(inicio.novo.cep));
    if (guardado) {
      const d = retomada ? guardado : comCepDaSacola(guardado, draft.cep, addresses);
      if (d.novo.street || d.novo.city) buscaCep.marcar(digitos(d.novo.cep));
      // A etapa volta sem mover o foco: quem recarregou a página não trocou de etapa agora.
      etapaAnterior.current = d.step;
      setStep(d.step);
      setName(d.name);
      setPhone(d.phone);
      setChoice(d.choice);
      setNovo(d.novo);
      setSaveNew(d.saveNew);
      setRetirar(d.retirada);
      setNumeroDeParcelas(d.parcelas);
      if (formas[d.method] && (d.method === 'pix' || paymentMode === 'simulado')) setMethod(d.method);
    } else if (!retomada) {
      const match = addresses.find((a) => a.cep === digitos(draft.cep));
      if (match) setChoice(match.id);
      else if (draft.cep || addresses.length === 0) setChoice('novo');
      setNovo((n) => ({ ...n, cep: formatarCep(draft.cep) }));
    }
    setDraftReady(true);
    // Só na montagem: o rascunho é lido uma vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // O rascunho é o da sacola: uma nova tentativa de pedido não mexe nele.
    if (draftReady && !retomada) saveCheckoutDraft({ cep: cepCompleto ? cepAtivo : '', cupom });
  }, [draftReady, retomada, cepAtivo, cepCompleto, cupom]);

  useEffect(() => {
    if (!draftReady) return;
    saveDadosDraft(
      userId,
      { step, name, phone, choice, novo, saveNew, retirada: retirar, method, parcelas: numeroDeParcelas, cupom: retomada ? cupom : undefined },
      retomada?.orderId,
    );
  }, [draftReady, userId, retomada, step, name, phone, choice, novo, saveNew, retirar, method, numeroDeParcelas, cupom]);

  // Mudou o CEP ou a forma de receber: frete e total anteriores não valem mais. Até a nova cotação, o avanço fica bloqueado.
  useEffect(() => {
    setQuote(null);
  }, [cepAtivo, retirar]);

  // Recalcula preço, frete, desconto e total no servidor a cada mudança relevante.
  useEffect(() => {
    if (!ready || !draftReady || lines.length === 0) return;
    const id = ++requestId.current;
    setCalculando(true);
    const timer = window.setTimeout(() => {
      quoteCartAction({ lines, cep: cepAtivo, couponCode: cupom || undefined, method, pedidoId: retomada?.orderId, retirada: retirar })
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
  }, [ready, draftReady, lines, cepAtivo, retirar, cupom, method, quoteTick, retomada?.orderId]);

  // Ao trocar de etapa, a tela volta ao alto e o foco vai para o título da etapa: quem usa teclado ou leitor de tela
  // sabe onde está, e a marca e as etapas ficam à vista.
  useEffect(() => {
    if (etapaAnterior.current === step) return;
    etapaAnterior.current = step;
    window.scrollTo({ top: 0, behavior: 'instant' });
    titulo.current?.focus({ preventScroll: true });
  }, [step]);

  function goTo(next: Step) {
    setErrors({});
    setSubmitErrors([]);
    setJaComprada(null);
    setStep(next);
  }

  /** Ao corrigir um campo, o erro dele some; o aviso geral da entrega também, porque o cálculo muda. */
  function limparErros(...chaves: string[]) {
    setErrors((atuais) => {
      if (!chaves.some((c) => atuais[c])) return atuais;
      const resto = { ...atuais };
      for (const c of chaves) delete resto[c];
      return resto;
    });
  }

  function recalcular() {
    setQuote(null);
    setQuoteTick((t) => t + 1);
  }

  function continueFromDados(e: FormEvent) {
    e.preventDefault();
    const erros = validateDados({ name: name.trim(), phone });
    setErrors(erros);
    if (semErros(erros)) goTo(2);
    else focarPrimeiroErro(erros);
  }

  function continueFromEntrega(e: FormEvent) {
    e.preventDefault();
    const erros = saved || retirar ? {} : validateEndereco(normalizeAddressInput(novo));
    if (!semErros(erros)) {
      setErrors(erros);
      focarPrimeiroErro(erros);
      return;
    }
    if (quote && !quote.ok) {
      setErrors({ entrega: `Não foi possível ${retirar ? 'conferir a retirada' : 'calcular o frete'}. Tente de novo para continuar.` });
      return;
    }
    if (!ok || calculando) {
      setErrors({ entrega: retirar ? 'Aguarde um instante e tente de novo.' : 'Aguarde o cálculo do frete para continuar.' });
      return;
    }
    if (ok.shipping.status !== 'ok') {
      // A situação do frete já está escrita no bloco "Envio": aqui fica só o que fazer para seguir.
      setErrors({
        entrega:
          ok.shipping.status === 'indisponivel' && !retirar
            ? 'Use outro CEP ou endereço para continuar.'
            : ok.shipping.message,
      });
      return;
    }
    goTo(3);
  }

  // Se o total mudou e a escolha não vale mais, volta para à vista: a tela mostra sempre o que será enviado.
  const parcelas = method === 'cartao' && ok?.parcelas && !calculando ? ok.parcelas : [];
  const parcela = parcelas.find((p) => p.n === numeroDeParcelas) ?? parcelas[0];

  function confirmar(confirmarRepetida = false) {
    if (pending) return;
    if (!ok || calculando || !ok.canCheckout || !ok.totals) {
      setSubmitErrors(['Revise a sacola, o frete e o cupom antes de confirmar.']);
      return;
    }
    const expectedTotalCents = ok.totals.totalCents;
    setSubmitErrors([]);
    setJaComprada(null);
    startTransition(async () => {
      const result = await createCheckoutAction({
        lines,
        pedidoId: retomada?.orderId,
        name: name.trim(),
        phone,
        retirada: retirar,
        addressId: saved && !retirar ? saved.id : undefined,
        address: saved || retirar ? undefined : normalizeAddressInput(novo),
        saveAddress: saved || retirar ? false : saveNew,
        method,
        installments: parcela?.n,
        couponCode: cupom.trim() || undefined,
        idempotencyKey: attemptKey,
        expectedTotalCents,
        confirmarRepetida,
      });
      // A sacola só é esvaziada quando o pagamento é confirmado (ver pedido/[id]).
      if (result.ok) {
        // O pedido abre sempre do alto: sem isto, uma rolagem curta deixaria o título sob o cabeçalho fixo.
        window.scrollTo({ top: 0, behavior: 'instant' });
        router.push(`/pedido/${result.orderId}${result.jaAberto ? '?aberto=1' : ''}`);
        return;
      }
      if (result.jaComprada) {
        setJaComprada(result.jaComprada);
        return;
      }
      // Tentativa recusada ou expirada: a próxima usa outra chave, para não reaproveitar o pedido anterior.
      if (result.retryable) setAttemptKey(newAttemptKey());
      // O total mudou: recalcula no servidor e mostra o novo valor antes de nova confirmação.
      if (result.totalChanged) {
        setQuote(null);
        setStep(3);
      }
      // Estoque, cupom ou parcelas também podem ter mudado: a tela volta a mostrar o que vale agora.
      setQuoteTick((t) => t + 1);
      setSubmitErrors([...result.errors, ...(result.shortages ?? [])]);
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        if (result.fieldErrors.name || result.fieldErrors.phone) setStep(1);
        else if (Object.keys(result.fieldErrors).length) setStep(2);
        focarPrimeiroErro(result.fieldErrors);
      }
    });
  }

  function aplicarCupom(e: FormEvent) {
    e.preventDefault();
    setCupom(cupomCampo.trim());
  }

  function removerCupom() {
    setCupom('');
    setCupomCampo('');
    window.requestAnimationFrame(() => campoCupom.current?.querySelector('input')?.focus());
  }

  function mudarNovo(campo: keyof NovoEndereco, valor: string) {
    setNovo((n) => ({ ...n, [campo]: valor }));
    limparErros(campo, 'entrega');
  }

  function escolherEndereco(id: string) {
    setChoice(id);
    limparErros('entrega', 'addressId');
  }

  function escolherRetirada(valor: boolean) {
    setRetirar(valor);
    setErrors({});
  }

  const aguardandoSacola = !ready;

  if (!aguardandoSacola && lines.length === 0) {
    return (
      <div className={s.pagina}>
        <div className={s.vazio}>
          <h1 className="h1">Finalizar compra</h1>
          <p>Sua sacola está vazia. Escolha as peças antes de finalizar a compra.</p>
          <Link href={VOLTAR_AS_PECAS} className="btn btn--primary">
            Continuar comprando
          </Link>
        </div>
      </div>
    );
  }

  // Itens do resumo: nomes e fotos do catálogo da sacola; valores do cálculo do servidor quando já chegou.
  const itens = lines.map((line) => {
    const product = catalog.find((p) => p.id === line.productId);
    const variant = product?.variants.find((v) => v.sku === line.variantId);
    const item = ok?.items.find((i) => i.productId === line.productId && i.variantId === line.variantId);
    const disponivel = item ? item.status !== 'indisponivel' : !!product && !!variant;
    const opcoes = item?.optionsLabel || (variant && variant.label !== 'Único' ? variant.label : '');
    return {
      chave: lineKey(line),
      qty: line.qty,
      nome: item && disponivel ? item.name : product?.name ?? 'Item indisponível',
      opcoes,
      totalCents: item && disponivel ? item.lineTotalCents : product && variant ? product.priceCents * line.qty : null,
      problema: item ? item.status !== 'ok' : !product || !variant,
      foto: miniaturaDoResumo(product, variant?.label, fotosNoCorpo?.[line.variantId]),
    };
  });

  const subtotalLocal = itens.reduce((soma, i) => soma + (i.totalCents ?? 0), 0);
  const subtotal = ok ? ok.subtotalCents : subtotalLocal;
  const totais = ok?.totals && !calculando ? ok.totals : null;
  const erroDeCalculo = quote && !quote.ok ? quote.error : null;
  const erroDoCupom = !calculando && cupom ? ok?.couponError : undefined;
  const cupomValendo = cupom !== '' && !calculando && !!ok && !ok.couponError;
  const itensComProblema = itens.some((i) => i.problema);

  const descontos: { rotulo: string; valor: number }[] = [];
  if (totais && totais.discountCents > 0) {
    const somam = totais.pixDiscountCents + totais.couponDiscountCents === totais.discountCents;
    if (totais.pixDiscountCents > 0 && totais.couponDiscountCents > 0 && somam) {
      descontos.push({ rotulo: 'Desconto Pix', valor: totais.pixDiscountCents });
      descontos.push({ rotulo: 'Cupom', valor: totais.couponDiscountCents });
    } else {
      descontos.push({ rotulo: totais.discountSource === 'pix' ? 'Desconto Pix' : 'Cupom', valor: totais.discountCents });
    }
  }

  let frete = 'A calcular';
  if (retirar) frete = 'Sem frete';
  else if (cepCompleto && (calculando || (!quote && lines.length > 0))) frete = 'Calculando…';
  else if (ok?.shipping.status === 'ok') frete = ok.shipping.priceCents === 0 ? 'Grátis' : formatBRL(ok.shipping.priceCents);
  else if (cepCompleto && ok?.shipping.status === 'indisponivel') frete = 'Indisponível';

  const retiradaComProblema = !!erroDeCalculo || !!errors.entrega || (!!ok && !calculando && ok.shipping.status !== 'ok');

  const pendencia = itensComProblema
    ? 'itens'
    : erroDoCupom
      ? 'cupom'
      : ok && !calculando && ok.shipping.status !== 'ok'
        ? 'entrega'
        : null;

  // A primeira tela abre com o título da compra; as seguintes, com o nome da etapa (guia, página 13, telas A e B).
  const nomeDaEtapa = step === 1 ? 'Finalizar compra' : ETAPAS[step - 1].nome;
  const Titulo = step === 1 ? 'h1' : 'h2';

  return (
    <div className={s.pagina}>
      {step !== 1 ? <h1 className="sr-only">Finalizar compra</h1> : null}

      <aside className={s.pedido} aria-labelledby="seu-pedido-titulo">
        <h2 id="seu-pedido-titulo" className={`h2 ${s.pedidoTitulo}`}>
          Seu pedido
        </h2>
        <button
          type="button"
          className={s.pedidoAlternar}
          aria-expanded={resumoAberto}
          aria-controls="seu-pedido-conteudo"
          onClick={() => setResumoAberto((a) => !a)}
        >
          <span className={s.pedidoAlternarRotulo}>
            Seu pedido
            <Seta />
          </span>
          <span className={s.pedidoAlternarTotal}>
            {totais ? formatBRL(totais.totalCents) : `${formatBRL(subtotal)} + frete`}
          </span>
        </button>

        <div id="seu-pedido-conteudo" className={s.pedidoConteudo} data-aberto={resumoAberto}>
          {aguardandoSacola ? (
            <p className={s.pedidoNota} role="status">
              Carregando sacola…
            </p>
          ) : (
            <ul className={s.itens} aria-label="Itens do pedido">
              {itens.map((i) => (
                <li key={i.chave} className={s.item}>
                  <FotoPeca
                    src={i.foto.src}
                    foco={i.foto.foco}
                    alt=""
                    proporcao={PROPORCAO_RESUMO}
                    sizes="(min-width: 1447px) 136px, (min-width: 1022px) 9.4vw, 96px"
                    className={s.itemFoto}
                  />
                  <div className={s.itemDados}>
                    <p className={s.itemNome}>{i.nome}</p>
                    {i.opcoes || i.qty > 1 ? (
                      <p className={s.itemOpcoes}>{[i.opcoes, i.qty > 1 ? `${i.qty} unidades` : ''].filter(Boolean).join(' · ')}</p>
                    ) : null}
                    {i.totalCents !== null ? <p className={s.itemPreco}>{formatBRL(i.totalCents)}</p> : null}
                    {i.problema ? (
                      <p className={s.itemAviso}>
                        {retomada ? (
                          'Sem estoque suficiente agora.'
                        ) : (
                          <>
                            Precisa de ajuste. <Link href="/sacola">Rever na sacola</Link>
                          </>
                        )}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}

          <dl className={s.linhasTotais}>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatBRL(subtotal)}</dd>
            </div>
            {descontos.map((d) => (
              <div key={d.rotulo}>
                <dt>{d.rotulo}</dt>
                <dd>−{formatBRL(d.valor)}</dd>
              </div>
            ))}
            <div>
              <dt>Frete</dt>
              <dd>{frete}</dd>
            </div>
          </dl>
          <dl className={s.total} data-pendente={!totais}>
            <dt>Total</dt>
            <dd>{totais ? formatBRL(totais.totalCents) : 'A calcular'}</dd>
          </dl>
          {parcela && parcela.n > 1 ? <p className={s.pedidoNota}>No cartão, em {textoDaParcela(parcela)}.</p> : null}
        </div>
      </aside>

      <div className={s.principal}>
        {retomada ? (
          <p className={`notice ${s.aviso}`} role="status">
            {retomada.aberto
              ? `O pedido #${retomada.orderNumber} tem um Pix aberto. Ao confirmar outra forma de pagamento, o Pix deixa de valer e o pedido continua o mesmo.`
              : `Nova tentativa do pedido #${retomada.orderNumber}. Seus dados de entrega foram mantidos: confira e confirme o pagamento.`}
            {ok && !itensComProblema && ok.subtotalCents !== retomada.subtotalCents
              ? ` O preço dos itens mudou desde a última tentativa: era ${formatBRL(retomada.subtotalCents)} e agora é ${formatBRL(ok.subtotalCents)}.`
              : ''}
          </p>
        ) : ok?.pixAberto ? (
          <AvisoPixAberto pix={ok.pixAberto} />
        ) : null}

        <nav aria-label="Etapas da compra">
          <ol className={s.etapas}>
            {ETAPAS.map(({ n, nome }) => {
              const concluida = n < step;
              return (
                <li key={n}>
                  <button
                    type="button"
                    className={s.etapaBotao}
                    aria-current={step === n ? 'step' : undefined}
                    disabled={n > step}
                    onClick={concluida ? () => goTo(n) : undefined}
                  >
                    <span className={s.etapaMarca} aria-hidden="true">
                      {concluida ? <Visto /> : n}
                    </span>
                    <span className={s.etapaNome}>{nome}</span>
                    {concluida ? <span className="sr-only">, etapa concluída. Voltar a ela</span> : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <Titulo ref={titulo} id="etapa-titulo" className={`h1 ${s.etapaTitulo}`} tabIndex={-1}>
          <span className="sr-only">Etapa {step} de 3: </span>
          {nomeDaEtapa}
        </Titulo>

        {step === 1 ? (
          <form onSubmit={continueFromDados} noValidate aria-labelledby="etapa-titulo">
            <h2 className={s.rotulo}>Contato</h2>
            <p className={s.conta}>
              Conta confirmada: <strong>{userName}</strong>
              {userEmail ? ` · ${userEmail}` : ''}
            </p>
            <TextField
              id="nome"
              label="Nome completo"
              autoComplete="name"
              maxLength={120}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                limparErros('name');
              }}
              error={errors.name}
            />
            <TextField
              id="telefone"
              label="Telefone com DDD"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                limparErros('phone');
              }}
              hint="Usamos este número para avisar sobre a entrega."
              error={errors.phone}
            />
            <div className={s.acoes}>
              <button type="submit" className="btn btn--primary btn--block">
                Continuar para entrega
              </button>
            </div>
          </form>
        ) : null}

        {step === 2 ? (
          <form onSubmit={continueFromEntrega} noValidate aria-labelledby="etapa-titulo">
            {retirada !== null ? (
              <fieldset className={s.grupo}>
                <legend className={s.rotulo}>Como receber</legend>
                <div className={s.opcoes}>
                  <label className={`${s.opcao} ${!retirar ? s.opcaoAtiva : ''}`}>
                    <input
                      type="radio"
                      className={s.radio}
                      name="receber"
                      value="entrega"
                      checked={!retirar}
                      onChange={() => escolherRetirada(false)}
                    />
                    <span className={s.opcaoTexto}>
                      <span className={s.opcaoNome}>Entrega no endereço</span>
                      <span className={s.opcaoDetalhe}>O valor aparece depois do CEP.</span>
                    </span>
                  </label>
                  <label className={`${s.opcao} ${retirar ? s.opcaoAtiva : ''}`}>
                    <input
                      type="radio"
                      className={s.radio}
                      name="receber"
                      value="retirada"
                      checked={retirar}
                      onChange={() => escolherRetirada(true)}
                    />
                    <span className={s.opcaoTexto}>
                      <span className={s.opcaoNome}>{ROTULO_RETIRADA}</span>
                      <span className={`${s.opcaoDetalhe} ${s.instrucoes}`}>{retirada}</span>
                      <span className={s.opcaoDetalhe}>Sem frete. {PRAZO_RETIRADA}.</span>
                    </span>
                  </label>
                </div>
              </fieldset>
            ) : null}
            {!retirar && addresses.length > 0 ? (
              <fieldset className={s.grupo}>
                <legend className={s.rotulo}>Endereço</legend>
                <div className={s.opcoes}>
                  {addresses.map((a) => (
                    <label key={a.id} className={`${s.opcao} ${choice === a.id ? s.opcaoAtiva : ''}`}>
                      <input
                        type="radio"
                        className={s.radio}
                        name="endereco"
                        value={a.id}
                        checked={choice === a.id}
                        onChange={() => escolherEndereco(a.id)}
                      />
                      <span className={s.opcaoTexto}>
                        <span className={s.opcaoNome}>{a.label}</span>
                        <span className={s.opcaoDetalhe}>
                          {a.street}, {a.number}
                          {a.complement ? `, ${a.complement}` : ''} · {a.district}
                          <br />
                          {a.city}/{a.uf} · CEP {formatarCep(a.cep)}
                        </span>
                      </span>
                    </label>
                  ))}
                  <label className={`${s.opcao} ${choice === 'novo' ? s.opcaoAtiva : ''}`}>
                    <input
                      type="radio"
                      className={s.radio}
                      name="endereco"
                      value="novo"
                      checked={choice === 'novo'}
                      onChange={() => escolherEndereco('novo')}
                    />
                    <span className={s.opcaoTexto}>
                      <span className={s.opcaoNome}>Usar outro endereço</span>
                    </span>
                  </label>
                </div>
                {errors.addressId ? (
                  <p className="field-error" role="alert">
                    {errors.addressId}
                  </p>
                ) : null}
              </fieldset>
            ) : null}

            {!retirar && choice === 'novo' ? (
              <fieldset className={s.grupo}>
                <legend className={addresses.length > 0 ? 'sr-only' : s.rotulo}>
                  {addresses.length > 0 ? 'Novo endereço' : 'Endereço'}
                </legend>
                <div className={s.endereco} style={addresses.length > 0 ? undefined : { marginTop: 0 }}>
                  <div className={s.c2}>
                    <TextField
                      id="cep"
                      label="CEP"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      maxLength={9}
                      value={novo.cep}
                      onChange={(e) => mudarNovo('cep', formatarCep(e.target.value))}
                      error={errors.cep}
                    />
                  </div>
                  <p id="cep-situacao" className={`${s.c4} ${s.cepSituacao}`} role="status">
                    {buscaCep.situacao}
                  </p>
                  <div>
                    <TextField
                      id="logradouro"
                      label="Rua, avenida ou logradouro"
                      autoComplete="address-line1"
                      maxLength={160}
                      value={novo.street}
                      onChange={(e) => mudarNovo('street', e.target.value)}
                      error={errors.street}
                    />
                  </div>
                  <div className={`${s.c2} ${s.estreito}`}>
                    <TextField
                      id="numero"
                      label="Número"
                      maxLength={20}
                      value={novo.number}
                      onChange={(e) => mudarNovo('number', e.target.value)}
                      error={errors.number}
                    />
                  </div>
                  <div className={`${s.c4} ${s.largo}`}>
                    <TextField
                      id="complemento"
                      label="Complemento (opcional)"
                      autoComplete="address-line2"
                      maxLength={60}
                      value={novo.complement}
                      onChange={(e) => mudarNovo('complement', e.target.value)}
                      error={errors.complement}
                    />
                  </div>
                  <div>
                    <TextField
                      id="bairro"
                      label="Bairro"
                      maxLength={80}
                      value={novo.district}
                      onChange={(e) => mudarNovo('district', e.target.value)}
                      error={errors.district}
                    />
                  </div>
                  <div className={s.c4}>
                    <TextField
                      id="cidade"
                      label="Cidade"
                      autoComplete="address-level2"
                      maxLength={80}
                      value={novo.city}
                      onChange={(e) => mudarNovo('city', e.target.value)}
                      error={errors.city}
                    />
                  </div>
                  <div className={s.c2}>
                    <SelectField
                      id="uf"
                      label="UF"
                      autoComplete="address-level1"
                      value={novo.uf}
                      onChange={(e) => mudarNovo('uf', e.target.value)}
                      error={errors.uf}
                    >
                      <option value="">Escolha</option>
                      {UF_LIST.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <label className={s.salvar}>
                    <input type="checkbox" checked={saveNew} onChange={(e) => setSaveNew(e.target.checked)} />
                    Salvar este endereço na minha conta
                  </label>
                </div>
              </fieldset>
            ) : null}

            {/* Na retirada, valor e prazo já estão na opção escolhida: este bloco só aparece se algo impedir de seguir. */}
            <section className={s.bloco} aria-labelledby="envio-titulo" hidden={retirar && !retiradaComProblema}>
              <h3 id="envio-titulo" className={s.rotulo}>
                {retirar ? 'Retirada' : 'Envio'}
              </h3>
              <div aria-live="polite">
                {!retirar && !cepCompleto ? (
                  <p className={s.estadoEnvio}>Informe o CEP completo para ver a entrega disponível, o prazo e o valor.</p>
                ) : erroDeCalculo ? (
                  <p className={s.estadoEnvio} data-tipo="erro" role="alert">
                    {erroDeCalculo}
                    <button type="button" onClick={recalcular}>
                      Tentar de novo
                    </button>
                  </p>
                ) : !ok || calculando ? (
                  <p className={s.estadoEnvio}>{retirar ? 'Conferindo a retirada…' : 'Calculando frete…'}</p>
                ) : retirar && ok.shipping.status === 'ok' ? null : ok.shipping.status === 'ok' ? (
                  <div className={s.modalidade}>
                    <span className={s.modalidadeNome}>{ok.shipping.label}</span>
                    <span className={s.modalidadeValor}>
                      {ok.shipping.priceCents === 0 ? 'Grátis' : formatBRL(ok.shipping.priceCents)}
                    </span>
                    <span className={s.modalidadePrazo}>{ok.shipping.days}</span>
                  </div>
                ) : ok.shipping.status === 'indisponivel' ? (
                  <p className="notice notice--alerta" role="status" style={{ margin: 0 }}>
                    {ok.shipping.message}
                  </p>
                ) : (
                  <p className={s.estadoEnvio} data-tipo="erro" role="alert">
                    {ok.shipping.message}
                  </p>
                )}
              </div>
              {errors.entrega ? (
                <p className="field-error" role="alert" style={{ margin: '10px 0 0' }}>
                  {errors.entrega}
                </p>
              ) : null}
            </section>

            <div className={s.acoes}>
              <button type="submit" className="btn btn--primary btn--block">
                Continuar para pagamento
              </button>
              <button type="button" className={s.voltar} onClick={() => goTo(1)}>
                Voltar para dados
              </button>
            </div>
          </form>
        ) : null}

        {step === 3 ? (
          <>
            <form id="pagamento-form" onSubmit={(e) => {
                e.preventDefault();
                confirmar();
              }} noValidate aria-labelledby="etapa-titulo">
              <fieldset className={s.grupo}>
                <legend className="sr-only">Forma de pagamento</legend>
                <div className={s.opcoes}>
                  {formas.pix ? (
                  <label className={`${s.opcao} ${s.opcaoComIcone} ${method === 'pix' ? s.opcaoAtiva : ''}`}>
                    <input
                      type="radio"
                      className={s.radio}
                      name="pagamento"
                      value="pix"
                      checked={method === 'pix'}
                      onChange={() => setMethod('pix')}
                    />
                    <span className={s.opcaoIcone}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/bandeiras/pix.svg" alt="" width={48} height={48} />
                    </span>
                    <span className={s.opcaoTexto}>
                      <span className={s.opcaoNome}>Pix</span>
                      <span className={s.opcaoDetalhe}>
                        O código Pix será gerado ao confirmar.
                        {pixDiscountPercent > 0 ? ` Desconto de ${pixDiscountPercent}% no Pix.` : ''}
                      </span>
                    </span>
                  </label>
                  ) : null}
                  {formas.cartao ? (
                  <label
                    className={`${s.opcao} ${s.opcaoComIcone} ${method === 'cartao' ? s.opcaoAtiva : ''} ${
                      paymentMode !== 'simulado' ? s.opcaoIndisponivel : ''
                    }`}
                  >
                    <input
                      type="radio"
                      className={s.radio}
                      name="pagamento"
                      value="cartao"
                      checked={method === 'cartao'}
                      disabled={paymentMode !== 'simulado'}
                      onChange={() => setMethod('cartao')}
                    />
                    <span className={s.opcaoIcone}>
                      <IconeCartao />
                    </span>
                    <span className={s.opcaoTexto}>
                      <span className={s.opcaoNome}>Cartão de crédito</span>
                      {paymentMode !== 'simulado' ? (
                        <span className={s.opcaoDetalhe}>Indisponível no momento. Tente de novo em instantes.</span>
                      ) : method === 'cartao' ? (
                        <span className={s.opcaoDetalhe}>
                          Nesta prévia, nenhum cartão é cobrado e nenhum dado de cartão é pedido.
                        </span>
                      ) : null}
                    </span>
                  </label>
                  ) : null}
                  {parcela && parcelas.length > 1 ? (
                    <SelectField
                      id="parcelas"
                      label="Parcelas"
                      value={parcela.n}
                      onChange={(e) => setNumeroDeParcelas(Number(e.target.value))}
                      hint={`${parcela.primeiraCents !== parcela.demaisCents ? `A primeira parcela é de ${formatBRL(parcela.primeiraCents)}. ` : ''}O total da compra é o mesmo em qualquer opção.`}
                    >
                      {parcelas.map((p) => (
                        <option key={p.n} value={p.n}>
                          {textoCurtoDaParcela(p)}
                        </option>
                      ))}
                    </SelectField>
                  ) : null}
                </div>
              </fieldset>
            </form>

            <div className={`${s.bloco} ${s.cupom}`}>
              <button
                type="button"
                className={s.cupomAlternar}
                aria-expanded={cupomAberto}
                aria-controls="cupom-checkout-area"
                onClick={() => setCupomAberto((a) => !a)}
              >
                <span>
                  Cupom de desconto
                  {cupomValendo && !cupomAberto ? `: ${cupom.toUpperCase()}` : ''}
                </span>
                <Sinal aberto={cupomAberto} />
              </button>
              <div id="cupom-checkout-area" className={s.cupomCorpo} hidden={!cupomAberto}>
                {cupomValendo ? (
                  <p className={s.cupomAplicado} role="status">
                    <span>
                      Cupom <strong>{cupom.toUpperCase()}</strong> aplicado.
                    </span>
                    <button type="button" className={s.linkDiscreto} onClick={removerCupom}>
                      Remover cupom
                    </button>
                  </p>
                ) : (
                  <form ref={campoCupom} className={s.par} onSubmit={aplicarCupom} noValidate>
                    <TextField
                      id="cupom"
                      label="Código do cupom"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={40}
                      value={cupomCampo}
                      onChange={(e) => setCupomCampo(e.target.value)}
                      error={erroDoCupom}
                    />
                    <button type="submit" className={s.aplicar}>
                      Aplicar
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Com o resumo recolhido (celular), o total atualizado aparece aqui, antes de confirmar. */}
            <dl className={s.totalMovel} data-pendente={!totais}>
              <dt>Total</dt>
              <dd>{totais ? formatBRL(totais.totalCents) : calculando ? 'Calculando…' : 'A calcular'}</dd>
            </dl>

            <div className={s.acoes}>
              <button
                type="submit"
                form="pagamento-form"
                className="btn btn--primary btn--block"
                disabled={pending || calculando || !ok?.canCheckout}
                aria-busy={pending || undefined}
                aria-describedby="confirmar-nota"
              >
                {pending ? 'Confirmando…' : 'Confirmar pedido'}
              </button>
              <button type="button" className={s.voltar} onClick={() => goTo(2)}>
                Voltar para entrega
              </button>
            </div>

            {erroDeCalculo ? (
              <p className="field-error" role="alert" style={{ margin: '10px 0 0' }}>
                {erroDeCalculo}{' '}
                <button type="button" className={s.linkDiscreto} onClick={recalcular}>
                  Tentar de novo
                </button>
              </p>
            ) : null}
            {pendencia === 'itens' && retomada ? (
              <div className={s.nota}>
                <p role="status">
                  Um item deste pedido não tem mais estoque suficiente. Leve à sacola o que ainda está disponível para
                  fazer outra compra.
                </p>
                <RebuyButton orderId={retomada.orderId} />
              </div>
            ) : pendencia ? (
              <p className={s.nota} role="status">
                {pendencia === 'itens' ? (
                  <>
                    Há itens que precisam de ajuste. <Link href="/sacola">Rever a sacola</Link>
                  </>
                ) : pendencia === 'cupom' ? (
                  'Corrija ou remova o cupom para confirmar.'
                ) : (
                  <>
                    Falta definir a entrega.{' '}
                    <button type="button" className={s.linkDiscreto} onClick={() => goTo(2)}>
                      Voltar para entrega
                    </button>
                  </>
                )}
              </p>
            ) : null}
            <p id="confirmar-nota" className={s.nota}>
              O estoque fica reservado por 15 minutos enquanto o pagamento não é confirmado.
            </p>
            {jaComprada ? (
              <div className={`notice notice--alerta ${s.erros}`} role="alert">
                <p>
                  Você acabou de comprar estas mesmas peças: o pedido #{jaComprada.orderNumber} já está pago. Nada foi
                  cobrado agora.
                </p>
                <p className={s.avisoPixLinks}>
                  <Link href={`/pedido/${jaComprada.orderId}`}>Ver o pedido #{jaComprada.orderNumber}</Link>
                  <button type="button" className={s.linkDiscreto} disabled={pending} onClick={() => confirmar(true)}>
                    Fazer outro pedido igual
                  </button>
                </p>
              </div>
            ) : null}
            {submitErrors.length > 0 ? (
              <div className={`notice notice--erro ${s.erros}`} role="alert">
                {submitErrors.map((erro) => (
                  <p key={erro}>{erro}</p>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
