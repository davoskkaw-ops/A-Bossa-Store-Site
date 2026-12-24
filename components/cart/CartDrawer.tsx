'use client';

// Sacola lateral (prompt, seção 12; guia, página 11): desliza pela direita sobre a página, que escurece de leve.
// Mostra a mesma seleção da revisão ampliada (/sacola), para onde leva o botão principal: o painel não tem
// atalho direto para o checkout. Fechar, Esc, tocar fora ou "Continuar comprando" devolvem a pessoa, e o foco,
// ao ponto em que ela estava.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { quoteCartAction } from '@/app/actions/checkout';
import { CloseIcon } from '@/components/site/Icons';
import type { PixAbertoView } from '@/components/store/checkout-rules';
import { avisoDePreco, lineKey, priceChanges } from '@/lib/domain/cart';
import { formatBRL } from '@/lib/domain/money';
import { useCart } from './CartProvider';
import { LinhaSacola } from './LinhaSacola';
import s from './sacola.module.css';

// Só quem tem um Pix aberto baixa o aviso: o painel existe em todas as páginas.
const AvisoPixAberto = dynamic(() => import('@/components/store/AvisoPixAberto').then((m) => m.AvisoPixAberto));

/** Tempo da saída (ms), igual ao da animação em sacola.module.css: o painel sai da tela antes de sair do documento. */
const SAIDA_MS = 200;

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

type Fase = 'fechada' | 'aberta' | 'saindo';

export function CartDrawer() {
  const { lines, catalog, drawerOpen, closeDrawer, setQty, remove, count, announcement } = useCart();
  const caminho = usePathname();
  const [fase, setFase] = useState<Fase>('fechada');
  const [pix, setPix] = useState<PixAbertoView>();
  const painel = useRef<HTMLDivElement>(null);
  const botaoFechar = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  /** Elemento que tinha o foco quando o painel abriu: recebe o foco de volta ao fechar. */
  const origem = useRef<HTMLElement | null>(null);
  /** Último controle tocado fora do painel (há navegadores que não dão foco ao botão clicado). */
  const ultimoToque = useRef<HTMLElement | null>(null);
  const caminhoAnterior = useRef(caminho);

  useEffect(() => {
    const aoApontar = (e: PointerEvent) => {
      const alvo = e.target instanceof Element ? e.target.closest<HTMLElement>('button, a[href], [tabindex]') : null;
      if (alvo && !painel.current?.contains(alvo)) ultimoToque.current = alvo;
    };
    document.addEventListener('pointerdown', aoApontar, true);
    return () => document.removeEventListener('pointerdown', aoApontar, true);
  }, []);

  // Abrir guarda o ponto de origem; fechar devolve o foco a ele e deixa o painel sair da tela.
  useEffect(() => {
    if (drawerOpen) {
      const ativo = document.activeElement;
      origem.current = ativo instanceof HTMLElement && ativo !== document.body ? ativo : ultimoToque.current;
      setFase('aberta');
      return;
    }
    const alvo = origem.current;
    origem.current = null;
    if (alvo && alvo.isConnected) alvo.focus({ preventScroll: true });
    setFase((f) => (f === 'aberta' ? 'saindo' : f));
  }, [drawerOpen]);

  useEffect(() => {
    if (fase === 'aberta') botaoFechar.current?.focus({ preventScroll: true });
    if (fase !== 'saindo') return;
    const t = window.setTimeout(() => setFase('fechada'), SAIDA_MS);
    return () => window.clearTimeout(t);
  }, [fase]);

  // Pix ainda no prazo, conferido no servidor ao abrir o painel e a cada mudança na sacola. Sem resposta, não há aviso.
  useEffect(() => {
    if (fase === 'fechada') setPix(undefined);
    if (fase !== 'aberta' || lines.length === 0) return;
    let vale = true;
    const espera = window.setTimeout(() => {
      quoteCartAction({ lines, cep: '', method: 'pix' })
        .then((r) => vale && setPix(r.ok ? r.pixAberto : undefined))
        .catch(() => undefined);
    }, 250);
    return () => {
      vale = false;
      window.clearTimeout(espera);
    };
  }, [fase, lines]);

  // Mudou de página com o painel aberto (voltar do navegador, link de uma peça): o painel fecha.
  useEffect(() => {
    if (caminhoAnterior.current === caminho) return;
    caminhoAnterior.current = caminho;
    closeDrawer();
  }, [caminho, closeDrawer]);

  // Com o painel aberto: Esc fecha, Tab circula só dentro dele e a página de trás não rola.
  useEffect(() => {
    if (fase !== 'aberta') return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // O painel é a camada de cima: o Esc fecha só ele, não o que estiver aberto por baixo.
        e.stopPropagation();
        closeDrawer();
        return;
      }
      if (e.key !== 'Tab') return;
      const caixa = painel.current;
      if (!caixa) return;
      const itens = Array.from(caixa.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((el) => el.tabIndex >= 0);
      if (itens.length === 0) return;
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      const ativo = document.activeElement;
      if (!caixa.contains(ativo)) {
        e.preventDefault();
        primeiro.focus();
      } else if (e.shiftKey && (ativo === primeiro || ativo === titulo.current)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && ativo === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener('keydown', aoTeclar, true);

    const { body, documentElement } = document;
    const antes = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    const barra = window.innerWidth - documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (barra > 0) body.style.paddingRight = `${barra}px`;

    return () => {
      document.removeEventListener('keydown', aoTeclar, true);
      body.style.overflow = antes.overflow;
      body.style.paddingRight = antes.paddingRight;
    };
  }, [fase, closeDrawer]);

  // Mensagens da sacola ("adicionado", "removido", "esgotado") para leitores de tela, com o painel aberto ou não.
  const aviso = (
    <p className="sr-only" role="status" aria-live="polite">
      {announcement}
    </p>
  );

  if (fase === 'fechada') return aviso;

  const itens = lines.map((line) => {
    const product = catalog.find((p) => p.id === line.productId);
    const variant = product?.variants.find((v) => v.sku === line.variantId);
    return { line, product, variant };
  });
  const subtotal = itens.reduce((soma, i) => soma + (i.product && i.variant ? i.product.priceCents * i.line.qty : 0), 0);
  const saindo = fase === 'saindo';

  // Ao tirar um item, o botão que tinha o foco some: o foco vai para o título, que traz a nova quantidade.
  const focarTitulo = () => window.requestAnimationFrame(() => titulo.current?.focus({ preventScroll: true }));

  return (
    <>
      {aviso}
      <div className={s.fundo} data-saindo={saindo} onClick={closeDrawer} aria-hidden="true" />
      <div
        ref={painel}
        className={s.gaveta}
        data-saindo={saindo}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sacola-lateral-titulo"
      >
        <div className={s.topo}>
          <h2 ref={titulo} id="sacola-lateral-titulo" className={s.titulo} tabIndex={-1}>
            <em>Sacola</em>
            {count > 0 ? ` (${count})` : null}
          </h2>
          <button ref={botaoFechar} type="button" className={s.fechar} onClick={closeDrawer} aria-label="Fechar sacola">
            <CloseIcon />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className={s.vazia}>
            <p className={s.vaziaTexto}>Sua sacola está vazia.</p>
            <button type="button" className="btn btn--primary btn--block" onClick={closeDrawer}>
              Continuar comprando
            </button>
          </div>
        ) : (
          <>
            <div className={s.corpo}>
              {pix ? <AvisoPixAberto pix={pix} aoSair={closeDrawer} /> : null}
              <ul className={s.lista} aria-label="Itens da sacola">
                {itens.map(({ line, product, variant }) => {
                  const avisos: string[] = [];
                  // O preço é aceito na revisão, para onde o painel leva; aqui a pessoa já fica sabendo.
                  const [mudanca] = priceChanges([line], () => product?.priceCents);
                  if (mudanca) avisos.push(avisoDePreco(mudanca));
                  if (variant && line.qty > variant.available) {
                    avisos.push(
                      variant.available > 0
                        ? `Restam ${variant.available} ${variant.available === 1 ? 'unidade' : 'unidades'} desta variação.`
                        : 'Esta variação esgotou. Remova para seguir com a compra.',
                    );
                  }
                  return (
                    <LinhaSacola
                      key={lineKey(line)}
                      product={product}
                      variant={variant}
                      qty={line.qty}
                      sizes="(max-width: 599px) 96px, 124px"
                      avisos={avisos}
                      onQty={(qty) => {
                        setQty(line.productId, line.variantId, qty);
                        if (qty <= 0) focarTitulo();
                      }}
                      onRemove={() => {
                        remove(line.productId, line.variantId);
                        focarTitulo();
                      }}
                      onAbrirPeca={closeDrawer}
                    />
                  );
                })}
              </ul>
            </div>

            {/* Só a revisão leva à finalização: o painel não tem atalho direto para o checkout. */}
            <div className={s.base}>
              <p className={s.subtotal}>
                <span>Subtotal</span>
                <span>{formatBRL(subtotal)}</span>
              </p>
              <Link href="/sacola" className="btn btn--primary btn--block" onClick={closeDrawer}>
                Revisar sacola
              </Link>
              <button type="button" className={s.continuar} onClick={closeDrawer}>
                Continuar comprando
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
