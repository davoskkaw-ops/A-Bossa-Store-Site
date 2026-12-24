// Prazo para pagar. A reserva do estoque dura o mesmo que o Pix: a peça não sai da reserva com o código ainda valendo.
import type { PaymentMethod } from '@/lib/data/types';

export const PRAZO_DO_PAGAMENTO_MIN = 30;

/** Por quanto tempo a peça fica guardada, na linguagem do checkout. No cartão, não há prazo: vale até a resposta. */
export function avisoDaReserva(method: PaymentMethod): string {
  return method === 'pix'
    ? `O estoque fica reservado por ${PRAZO_DO_PAGAMENTO_MIN} minutos, o mesmo prazo do Pix.`
    : 'O estoque fica reservado até a resposta do cartão.';
}
