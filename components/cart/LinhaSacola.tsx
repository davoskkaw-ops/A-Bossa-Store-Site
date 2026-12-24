'use client';

// Linha de item da sacola, igual no painel lateral e na revisão ampliada (guia, página 11): miniatura fiel à
// variação, nome, cor e tamanho ou volume, preço, quantidade e remoção. Os avisos de preço, estoque e
// indisponibilidade ficam junto do item, em texto.
import Link from 'next/link';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { MAX_QTY_PER_LINE } from '@/lib/domain/cart';
import { formatBRL } from '@/lib/domain/money';
import type { SnapshotProduct, SnapshotVariant } from '@/lib/domain/snapshot';
import { miniaturaDaLinha, miniaturaDaRevisao, PROPORCAO_MINIATURA } from './miniatura';
import s from './sacola.module.css';

export interface LinhaSacolaProps {
  product: SnapshotProduct | undefined;
  variant: SnapshotVariant | undefined;
  qty: number;
  /** Largura que a miniatura ocupa na tela, no formato do atributo sizes. */
  sizes: string;
  /** Revisão ampliada: a peça recortada aparece direto sobre o marfim, sem quadro. */
  ampliada?: boolean;
  /** Nome, opções e total da linha vindos do cálculo do servidor, quando já chegaram. */
  nome?: string;
  opcoes?: string;
  totalCents?: number;
  /** Unidades disponíveis agora (cálculo do servidor ou, na falta dele, o catálogo da página). */
  disponivel?: number;
  /** Avisos do item: preço alterado, estoque menor que o pedido, indisponível. */
  avisos?: string[];
  onQty: (qty: number) => void;
  onRemove: () => void;
  /** Chamado ao seguir para a página da peça (o painel lateral fecha antes de navegar). */
  onAbrirPeca?: () => void;
}

function Menos() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d="M2 7h10" />
    </svg>
  );
}

function Mais() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d="M2 7h10M7 2v10" />
    </svg>
  );
}

function Xis() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M3 3l10 10M13 3L3 13" />
    </svg>
  );
}

export function LinhaSacola({
  product,
  variant,
  qty,
  sizes,
  ampliada = false,
  nome,
  opcoes,
  totalCents,
  disponivel,
  avisos = [],
  onQty,
  onRemove,
  onAbrirPeca,
}: LinhaSacolaProps) {
  // Peça ou variação que saiu do catálogo: sem foto e sem preço, sobra só o aviso e a remoção.
  if (!product || !variant) {
    return (
      <li className={s.ausente}>
        <p role="status">Um item não está mais disponível. Remova para seguir com a compra.</p>
        <button type="button" className={s.linkDiscreto} onClick={onRemove}>
          Remover item
        </button>
      </li>
    );
  }

  const titulo = nome ?? product.name;
  const rotulo = opcoes || variant.label;
  const foto = (ampliada ? miniaturaDaRevisao : miniaturaDaLinha)(product, variant.label);
  const teto = Math.min(MAX_QTY_PER_LINE, disponivel ?? variant.available);
  const total = totalCents ?? product.priceCents * qty;
  const href = `/produto/${product.slug}`;

  return (
    <li className={s.linha}>
      <Link href={href} className={s.foto} tabIndex={-1} aria-hidden="true" onClick={onAbrirPeca}>
        <FotoPeca
          src={foto.src}
          alt=""
          proporcao={PROPORCAO_MINIATURA}
          sizes={sizes}
          foco={foto.foco}
          fundo={ampliada ? 'nenhum' : 'estudio'}
        />
      </Link>

      <div className={s.dados}>
        <p className={s.nome}>
          <Link href={href} onClick={onAbrirPeca}>
            {titulo}
          </Link>
        </p>
        {rotulo ? <p className={s.opcoes}>{rotulo}</p> : null}
        <p className={s.preco}>
          {formatBRL(total)}
          {qty > 1 ? <span className={s.precoCada}>{formatBRL(Math.round(total / qty))} cada</span> : null}
        </p>

        {avisos.map((texto) => (
          <p key={texto} className={s.aviso} role="alert">
            {texto}
          </p>
        ))}

        <div className={s.qtd} role="group" aria-label={`Quantidade de ${titulo}`}>
          <button type="button" onClick={() => onQty(qty - 1)} aria-label="Diminuir quantidade">
            <Menos />
          </button>
          <span className={s.qtdValor} aria-live="polite" aria-atomic="true">
            <span className="sr-only">Quantidade: </span>
            {qty}
          </span>
          <button type="button" onClick={() => onQty(qty + 1)} disabled={qty >= teto} aria-label="Aumentar quantidade">
            <Mais />
          </button>
        </div>
      </div>

      <button type="button" className={s.remover} onClick={onRemove} aria-label={`Remover ${titulo}`}>
        <Xis />
      </button>
    </li>
  );
}
