// Aviso de pagamento sem resposta (Pix no prazo, cartão em processamento ou valor em conferência), na sacola, no painel
// lateral e no checkout: quem já tem um pedido assim sabe disso antes de confirmar outro.
import Link from 'next/link';
import { formatBRL } from '@/lib/domain/money';
import type { PixAbertoView } from './checkout-rules';
import { formatDateTime } from './OrderDetails';
import s from './checkout.module.css';

const TEXTOS: Record<PixAbertoView['situacao'], { nome: string; espera?: string; link: string }> = {
  pix: { nome: 'um Pix aberto', link: 'Ver o Pix aberto' },
  cartao: { nome: 'um pagamento com cartão em processamento', espera: 'A operadora ainda não respondeu.', link: 'Ver o pedido' },
  conferencia: { nome: 'um pagamento em conferência', espera: 'A loja está conferindo o valor recebido.', link: 'Ver o pedido' },
};

/** No painel lateral (`aoSair` fecha o painel) o aviso é menor e leva só ao pedido: dali ninguém vai direto ao checkout. */
export function AvisoPixAberto({ pix, aoSair }: { pix: PixAbertoView; aoSair?: () => void }) {
  const { nome, espera, link } = TEXTOS[pix.situacao];
  return (
    <div className={`notice ${s.avisoPix} ${aoSair ? s.avisoPixLateral : ''}`} role="status">
      <p>
        <strong>
          {pix.mesmaSacola ? 'Esta sacola já tem' : 'Você tem'} {nome}: pedido #{pix.number}
        </strong>
        , {formatBRL(pix.totalCents)}
        {pix.situacao === 'pix' && pix.expiresAt ? `, válido até ${formatDateTime(pix.expiresAt)}` : ''}. {espera ? `${espera} ` : ''}
        {!pix.mesmaSacola
          ? 'Esta sacola é diferente: ao confirmar, você faz outro pedido.'
          : pix.situacao === 'pix'
            ? 'Se você confirmar de novo, continua no mesmo pedido.'
            : 'Se você confirmar de novo, continua no mesmo pedido, sem mudar a forma de pagamento, o cupom ou o valor.'}
      </p>
      <p className={s.avisoPixLinks}>
        <Link href={`/pedido/${pix.id}`} onClick={aoSair}>{link}</Link>
        {aoSair || pix.situacao !== 'pix' ? null : <Link href={`/checkout?retomar=${encodeURIComponent(pix.id)}`}>Trocar a forma de pagamento</Link>}
      </p>
    </div>
  );
}
