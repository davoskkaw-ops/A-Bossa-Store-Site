// Aviso de Pix ainda no prazo, na sacola e no checkout: quem já tem um Pix aberto sabe disso antes de confirmar outro.
import Link from 'next/link';
import { formatBRL } from '@/lib/domain/money';
import type { PixAbertoView } from './checkout-rules';
import { formatDateTime } from './OrderDetails';
import s from './checkout.module.css';

export function AvisoPixAberto({ pix }: { pix: PixAbertoView }) {
  return (
    <div className={`notice ${s.avisoPix}`} role="status">
      <p>
        <strong>
          {pix.mesmaSacola ? 'Esta sacola já tem um Pix aberto' : 'Você tem um Pix aberto'}: pedido #{pix.number}
        </strong>
        , {formatBRL(pix.totalCents)}, válido até {formatDateTime(pix.expiresAt)}.{' '}
        {pix.mesmaSacola
          ? 'Se você confirmar de novo, continua no mesmo pedido.'
          : 'Esta sacola é diferente: ao confirmar, você faz outro pedido.'}
      </p>
      <p className={s.avisoPixLinks}>
        <Link href={`/pedido/${pix.id}`}>Ver o Pix aberto</Link>
        <Link href={`/checkout?retomar=${encodeURIComponent(pix.id)}`}>Trocar a forma de pagamento</Link>
      </p>
    </div>
  );
}
