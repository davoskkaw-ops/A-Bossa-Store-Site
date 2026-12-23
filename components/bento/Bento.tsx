'use client';

// Bento: assistente da Bossa. Bolinha no canto inferior direito que abre um painel de conversa.
// Expressões mudam por eventos do carrinho (item adicionado, indisponível). Respostas vêm da server action bentoReply.
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/cart/CartProvider';
import { bentoReply } from '@/app/actions/bento';
import { nextExpression, type BentoExpression } from '@/lib/domain/bento';
import { BentoMascot } from './BentoMascot';
import styles from './bento.module.css';

export interface BentoAction {
  label: string;
  href: string;
}

interface BentoMessage {
  id: number;
  from: 'bento' | 'pessoa';
  text: string;
  actions?: BentoAction[];
}

const REDUCE_KEY = 'bossa.bento.reduzir';
const GREETING = 'Oi, eu sou o Bento. Posso ajudar com produtos, pedidos e trocas.';
const IDLE_MS = 8000;

export function Bento({ isLoggedIn }: { isLoggedIn: boolean }) {
  void isLoggedIn; // A resposta usa a sessão no servidor. A prop fica para a casca da vitrine.
  const { count, announcement, ready } = useCart();
  const pathname = usePathname() ?? '';
  const panelId = useId();
  const titleId = useId();
  const inputId = useId();
  const hintId = useId();

  const [open, setOpen] = useState(false);
  const [expression, setExpression] = useState<BentoExpression>('neutro');
  const [messages, setMessages] = useState<BentoMessage[]>([]);
  const [draft, setDraft] = useState('');
  // Celular: o atalho some enquanto a página rola e volta logo depois, para não cobrir nomes de peças nem botões de compra.
  const [rolando, setRolando] = useState(false);
  useEffect(() => {
    if (!window.matchMedia('(max-width: 640px)').matches) return;
    let parar: number | undefined;
    const aoRolar = () => {
      setRolando(true);
      window.clearTimeout(parar);
      parar = window.setTimeout(() => setRolando(false), 900);
    };
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => {
      window.removeEventListener('scroll', aoRolar);
      window.clearTimeout(parar);
    };
  }, []);
  const [pending, setPending] = useState(false);
  const [reducePref, setReducePref] = useState(false);
  const [reduceSystem, setReduceSystem] = useState(false);
  const nextId = useRef(1);
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);
  const prevCount = useRef(0);

  const reduced = reducePref || reduceSystem;
  // Telas de compra (checkout e pedido) não mostram o atalho: o Bento não cobre a compra.
  const emCompra = /^\/(checkout|pedido)(\/|$)/.test(pathname);

  // Preferências: redução de movimento do sistema e a escolha da pessoa (guardada no navegador).
  useEffect(() => {
    try {
      setReducePref(window.localStorage.getItem(REDUCE_KEY) === '1');
    } catch {
      /* navegador sem armazenamento: segue com o padrão */
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceSystem(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Carrinho: item adicionado -> feliz. A primeira leitura da sacola salva não conta como adição.
  useEffect(() => {
    if (!ready) return;
    if (!seeded.current) {
      seeded.current = true;
      prevCount.current = count;
      return;
    }
    if (count > prevCount.current) setExpression((e) => nextExpression(e, { type: 'item_added' }));
    prevCount.current = count;
  }, [count, ready]);

  // Carrinho: variante esgotada ou erro -> triste.
  useEffect(() => {
    if (announcement && /esgotad|indispon|erro/i.test(announcement)) {
      setExpression((e) => nextExpression(e, { type: 'unavailable' }));
    }
  }, [announcement]);

  // Depois de um momento, volta ao neutro. Com redução de movimento a expressão final fica parada.
  useEffect(() => {
    if (expression === 'neutro' || expression === 'irritado' || reduced) return;
    const t = window.setTimeout(() => setExpression((e) => nextExpression(e, { type: 'idle_return' })), IDLE_MS);
    return () => window.clearTimeout(t);
  }, [expression, reduced]);

  // Foco: entra no campo ao abrir; volta ao atalho ao fechar. Esc fecha.
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (open && messages.length === 0) {
      setMessages([{ id: nextId.current++, from: 'bento', text: GREETING }]);
    }
  }, [open, messages.length]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  function close() {
    setOpen(false);
    bubbleRef.current?.focus();
  }

  function toggleReduce(checked: boolean) {
    setReducePref(checked);
    try {
      window.localStorage.setItem(REDUCE_KEY, checked ? '1' : '0');
    } catch {
      /* sem armazenamento: a escolha vale só nesta página */
    }
  }

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || pending) return;
    setMessages((m) => [...m, { id: nextId.current++, from: 'pessoa', text }]);
    setDraft('');
    setPending(true);
    try {
      const reply = await bentoReply(text);
      // "irritado" nunca vai para o cliente.
      setExpression(reply.expression === 'irritado' ? 'neutro' : reply.expression);
      setMessages((m) => [
        ...m,
        { id: nextId.current++, from: 'bento', text: reply.text, actions: reply.actions },
      ]);
    } catch {
      setExpression((x) => nextExpression(x, { type: 'error' }));
      setMessages((m) => [
        ...m,
        {
          id: nextId.current++,
          from: 'bento',
          text: 'Não consegui responder agora. Tente de novo ou fale com a equipe.',
          actions: [{ label: 'Fale conosco', href: '/ajuda' }],
        },
      ]);
    } finally {
      setPending(false);
    }
  }

  if (emCompra) return null;

  return (
    <div className={styles.root} data-reduced={reduced ? 'true' : 'false'} data-rolando={rolando ? 'true' : 'false'}>
      {open && (
        <section id={panelId} role="dialog" aria-labelledby={titleId} className={styles.panel}>
          <header className={styles.head}>
            <div>
              <h2 id={titleId} className={styles.title}>
                Bento
              </h2>
            </div>
            <button type="button" className={styles.close} onClick={close}>
              Fechar
            </button>
          </header>

          <div ref={listRef} className={styles.messages} role="log" aria-live="polite" aria-relevant="additions" aria-label="Conversa com o Bento">
            {messages.map((m) => (
              <div key={m.id}>
                <p className={`${styles.msg} ${m.from === 'bento' ? styles.msgBento : styles.msgPessoa}`}>
                  <span className="sr-only">{m.from === 'bento' ? 'Bento: ' : 'Você: '}</span>
                  {m.text}
                </p>
                {m.actions && m.actions.length > 0 && (
                  <div className={styles.msgActions}>
                    {m.actions.map((a) => (
                      <Link key={`${a.href}-${a.label}`} href={a.href} className="btn btn--small">
                        {a.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {pending && (
              <p className={styles.pending} role="status">
                Conferindo na loja…
              </p>
            )}
          </div>

          <form className={styles.form} onSubmit={send}>
            <label htmlFor={inputId} className="label">
              Sua pergunta
            </label>
            <div className={styles.row}>
              <input
                id={inputId}
                ref={inputRef}
                className="input"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={500}
                autoComplete="off"
                aria-describedby={hintId}
                placeholder="Ex.: prazo para o meu CEP"
              />
              <button type="submit" className="btn btn--primary" disabled={!draft.trim() || pending}>
                Enviar
              </button>
            </div>
            <p id={hintId} className="hint">
              Não informe senha, código ou dados de cartão. O Bento nunca pede esses dados.
            </p>
          </form>

          <label className={styles.toggle}>
            <input type="checkbox" checked={reducePref} onChange={(e) => toggleReduce(e.target.checked)} />
            Reduzir movimento
          </label>
        </section>
      )}

      <button
        ref={bubbleRef}
        type="button"
        className={styles.bubble}
        aria-label="Abrir o Bento, assistente da Bossa"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <BentoMascot expression={expression} />
      </button>
    </div>
  );
}
