'use client';

// Bento: assistente da loja. Bolinha discreta no canto inferior direito que abre a conversa.
// O lugar da bolinha (subir, recolher, sumir) é decidido em useLugarDoAtalho, para não cobrir conteúdo.
// Expressões mudam por eventos do carrinho (item adicionado, indisponível). Respostas vêm da server action bentoReply.
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/cart/CartProvider';
import { bentoReply } from '@/app/actions/bento';
import { nextExpression, type BentoExpression } from '@/lib/domain/bento';
import { CloseIcon } from '@/components/site/Icons';
import { BentoMascot } from './BentoMascot';
import { useLugarDoAtalho } from './useLugarDoAtalho';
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
  const { count, announcement, ready, drawerOpen } = useCart();
  const pathname = usePathname() ?? '';
  const panelId = useId();
  const titleId = useId();
  const inputId = useId();
  const hintId = useId();

  const [open, setOpen] = useState(false);
  const [expression, setExpression] = useState<BentoExpression>('neutro');
  const [messages, setMessages] = useState<BentoMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [reducePref, setReducePref] = useState(false);
  const [reduceSystem, setReduceSystem] = useState(false);
  const nextId = useRef(1);
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const devolverFoco = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const seeded = useRef(false);
  const prevCount = useRef(0);
  const alegriaPendente = useRef(false);

  const reduced = reducePref || reduceSystem;
  const lugar = useLugarDoAtalho(rootRef, bubbleRef, pathname);
  const emPedido = /^\/pedido(\/|$)/.test(pathname);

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

  const oculto = open || drawerOpen || lugar.oculto;
  const aVista = !oculto && !lugar.passando;

  // Carrinho: item adicionado -> feliz. A leitura da sacola salva, ao abrir a página ou ao entrar, não conta como adição.
  useEffect(() => {
    if (!ready) {
      seeded.current = false;
      return;
    }
    if (!seeded.current) {
      seeded.current = true;
      prevCount.current = count;
      return;
    }
    if (count > prevCount.current) alegriaPendente.current = true;
    // A sacola só se esvazia sozinha na página do pedido quando o pagamento é confirmado.
    else if (emPedido && count === 0 && prevCount.current > 0) setExpression((e) => nextExpression(e, { type: 'order_confirmed' }));
    prevCount.current = count;
  }, [count, ready, emPedido]);

  // A comemoração espera a lateral da sacola fechar: com o Bento escondido, ninguém veria a subida.
  useEffect(() => {
    if (!alegriaPendente.current) return;
    if (aVista) {
      alegriaPendente.current = false;
      setExpression((e) => nextExpression(e, { type: 'item_added' }));
    } else if (drawerOpen) setExpression('neutro');
  }, [count, aVista, drawerOpen]);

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

  // Foco: entra na conversa ao abrir, circula dentro dela e volta ao atalho ao fechar. Esc fecha.
  useEffect(() => {
    if (!open) {
      if (devolverFoco.current) bubbleRef.current?.focus({ preventScroll: true });
      devolverFoco.current = false;
      return;
    }
    // Em tela de toque o foco vai para o painel, para o teclado virtual não subir sem a pessoa pedir.
    if (window.matchMedia('(pointer: coarse)').matches) panelRef.current?.focus({ preventScroll: true });
    else inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !panel) return;
      const focaveis = Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled)'));
      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      const atual = document.activeElement;
      const fora = !panel.contains(atual) || atual === panel;
      if (e.shiftKey ? fora || atual === primeiro : fora || atual === ultimo) {
        e.preventDefault();
        (e.shiftKey ? ultimo : primeiro)?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // Teclado virtual: a conversa encolhe e sobe para o campo continuar à vista.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!open || !vv) return;
    const ajustar = () => {
      const el = rootRef.current;
      if (!el) return;
      const ampliada = vv.scale > 1.05;
      el.style.setProperty('--bento-altura', ampliada ? '100dvh' : `${Math.round(vv.height)}px`);
      el.style.setProperty('--bento-teclado', ampliada ? '0px' : `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
    };
    ajustar();
    vv.addEventListener('resize', ajustar);
    vv.addEventListener('scroll', ajustar);
    return () => {
      vv.removeEventListener('resize', ajustar);
      vv.removeEventListener('scroll', ajustar);
    };
  }, [open]);

  // Um link da resposta leva a outra página: no celular a conversa dá lugar a ela (as mensagens ficam guardadas).
  // A sacola lateral aberta também fecha a conversa.
  useEffect(() => {
    if (window.matchMedia('(max-width: 760px)').matches) setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (drawerOpen) setOpen(false);
  }, [drawerOpen]);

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
    devolverFoco.current = true;
    setOpen(false);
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
          actions: [{ label: 'Fale conosco', href: '/ajuda#contato' }],
        },
      ]);
    } finally {
      setPending(false);
    }
  }

  return (
    <div ref={rootRef} className={styles.root} data-reduced={reduced ? 'true' : 'false'}>
      {open && (
        <section
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={styles.panel}
        >
          <header className={styles.head}>
            <span className={styles.rosto}>
              <BentoMascot expression={expression} parado={reduced} />
            </span>
            <h2 id={titleId} className={styles.title}>
              Bento
            </h2>
            <button type="button" className={styles.close} onClick={close} aria-label="Fechar conversa">
              <CloseIcon />
            </button>
          </header>

          <div
            ref={listRef}
            className={styles.messages}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label="Conversa com o Bento"
          >
            {messages.map((m) => (
              <div key={m.id} className={m.from === 'bento' ? styles.doBento : styles.daPessoa}>
                <p className={styles.msg}>
                  <span className="sr-only">{m.from === 'bento' ? 'Bento: ' : 'Você: '}</span>
                  {m.text}
                </p>
                {m.actions && m.actions.length > 0 && (
                  <div className={styles.msgActions}>
                    {m.actions.map((a) => (
                      <Link key={`${a.href}-${a.label}`} href={a.href} className={styles.msgLink}>
                        {a.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {pending && <p className={styles.pending}>Conferindo na loja…</p>}
          </div>

          <form className={styles.form} onSubmit={send}>
            <div className={styles.row}>
              <div className={`field field--flutua ${styles.campo}`}>
                <input
                  id={inputId}
                  ref={inputRef}
                  className="input"
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={500}
                  autoComplete="off"
                  enterKeyHint="send"
                  aria-describedby={hintId}
                  placeholder=" "
                />
                <label htmlFor={inputId} className="label">
                  Sua pergunta
                </label>
              </div>
              <button type="submit" className={`btn btn--primary ${styles.enviar}`} disabled={!draft.trim() || pending}>
                Enviar
              </button>
            </div>
            <p id={hintId} className={styles.dica}>
              Não informe senha, código ou dados de cartão. O Bento nunca pede esses dados.
            </p>
            <label className={styles.toggle}>
              <input type="checkbox" checked={reducePref} onChange={(e) => toggleReduce(e.target.checked)} />
              Reduzir movimento
            </label>
          </form>
        </section>
      )}

      <button
        ref={bubbleRef}
        type="button"
        className={styles.bubble}
        data-oculto={oculto ? 'true' : 'false'}
        data-recolhido={lugar.recolhido ? 'true' : 'false'}
        data-passando={lugar.passando ? 'true' : undefined}
        style={{ '--subida': `${-lugar.subida}px` } as CSSProperties}
        aria-label="Abrir conversa com o Bento"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <BentoMascot expression={expression} parado={reduced} />
      </button>
    </div>
  );
}
