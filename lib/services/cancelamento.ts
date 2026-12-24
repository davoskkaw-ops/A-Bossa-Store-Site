// Cancelar um pedido tem duas partes: o pedido fecha e solta a peça na hora; depois o provedor encerra a cobrança.
// O histórico só diz que a cobrança foi encerrada quando o provedor confirma.
import { write } from '@/lib/data/repository';
import type { StoreState } from '@/lib/data/types';
import { cancelCharge } from '@/lib/payments/provider';
import { log, type Resultado } from './fulfillment';
import { recordIntegrationAlert } from './payments';

type Cancelamento = (Extract<Resultado, { ok: true }> & { cobrancaAberta: boolean }) | Extract<Resultado, { ok: false }>;

/** Encerra a cobrança de um pedido já cancelado. Sem a confirmação, a gestão é avisada. Retorna true quando encerrou. */
export async function encerrarCobranca(orderId: string, ref: string, now: Date, env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  const encerrada = await cancelCharge(ref, env).then(() => true, () => false);
  const numero = await write((s) => {
    const o = s.orders.find((x) => x.id === orderId);
    // Paga enquanto o provedor respondia: o pagamento já levou o pedido para a conciliação.
    if (o?.chargeToClose?.ref !== ref) return null;
    if (encerrada) o.chargeToClose = undefined;
    log(s, o, 'pagamento', encerrada ? 'Cobrança encerrada.' : 'O provedor não confirmou o encerramento da cobrança. Ela ainda pode ser paga.', now, !encerrada);
    return o.number;
  });
  if (!encerrada && numero !== null) {
    await recordIntegrationAlert(`Pedido #${numero} cancelado: o provedor não confirmou o encerramento da cobrança, e ela ainda pode ser paga.`, now);
  }
  return encerrada;
}

/** Cancela o pedido e, se havia cobrança em aberto, pede ao provedor que a encerre. */
export async function cancelarPedidoComCobranca(
  orderId: string,
  cancelar: (state: StoreState) => Resultado,
  now: Date,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Cancelamento> {
  const { resultado, ref } = await write((s) => {
    const resultado = cancelar(s);
    return { resultado, ref: resultado.ok ? s.orders.find((o) => o.id === orderId)?.chargeToClose?.ref : undefined };
  });
  if (!resultado.ok) return resultado;
  if (!ref || (await encerrarCobranca(orderId, ref, now, env))) return { ...resultado, cobrancaAberta: false };
  return { ok: true, mensagem: 'Pedido cancelado, mas o provedor não confirmou o encerramento da cobrança. Ela ainda pode ser paga.', cobrancaAberta: true };
}
