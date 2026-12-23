// Simulação de pagamento: só existe em modo simulado e fora de produção (ou em prévia com BOSSA_PREVIEW=1).
import { paymentsMode } from '@/lib/payments/provider';

export function canSimulatePayment(env: NodeJS.ProcessEnv): boolean {
  return paymentsMode(env) === 'simulado' && (env.NODE_ENV !== 'production' || env.BOSSA_PREVIEW === '1');
}
