// Limite por endereço IP aplicado ao estado, e os alertas de acesso que a gestão vê.
import type { AccessAttempt, AuditEntry, StoreState } from '@/lib/data/types';
import { acrescentar, LIMITES, segundosDeEspera } from '@/lib/domain/limite-de-acesso';
import { horaDepoisDe, quandoPedirCodigo } from '@/lib/domain/verificacao-email';

const DIAS_DE_ALERTA = 7;

const BLOQUEIO: Record<AccessAttempt['kind'], (ip: string) => string> = {
  entrada: (ip) => `Entrada bloqueada para o endereço ${ip}: ${LIMITES.entrada.maximo} tentativas sem sucesso em 15 minutos.`,
  codigo: (ip) => `Pedidos de código bloqueados para o endereço ${ip}: ${LIMITES.codigo.maximo} pedidos em 1 hora.`,
};

export function recusaPorLimite(s: StoreState, ip: string, kind: AccessAttempt['kind'], agora: Date): { error: string; segundos: number } | null {
  const segundos = segundosDeEspera(s.accessAttempts ?? [], ip, kind, agora);
  if (segundos <= 0) return null;
  const iso = agora.toISOString();
  const error =
    kind === 'entrada'
      ? `Muitas tentativas de entrada. Você pode tentar de novo a partir das ${horaDepoisDe(iso, segundos)}.`
      : `Muitos pedidos de código. ${quandoPedirCodigo(iso, segundos)}`;
  return { error, segundos };
}

/** Conta a tentativa. A que chega ao limite avisa a gestão, uma vez por janela. */
export function registrarTentativa(s: StoreState, ip: string, kind: AccessAttempt['kind'], agora: Date): void {
  s.accessAttempts = acrescentar(s.accessAttempts ?? [], ip, kind, agora);
  if (segundosDeEspera(s.accessAttempts, ip, kind, agora) <= 0) return;
  const text = BLOQUEIO[kind](ip);
  const jaAvisado = s.audit.some((a) => a.text === text && agora.getTime() - Date.parse(a.at) <= LIMITES[kind].janelaMs);
  if (!jaAvisado) alertarAcesso(s, 'sistema', text, agora);
}

/**
 * Tentativa de senha ou de código sob o limite de entradas: com o endereço bloqueado, nada é conferido; o erro conta e
 * o acerto não.
 */
export function comLimiteDeEntrada<T extends { ok: true } | { ok: false; tentativaErrada?: boolean }>(
  s: StoreState,
  ip: string,
  agora: Date,
  tentar: () => T,
): T | { ok: false; error: string } {
  const recusa = recusaPorLimite(s, ip, 'entrada', agora);
  if (recusa) return { ok: false, error: recusa.error };
  const r = tentar();
  if (!r.ok && r.tentativaErrada) registrarTentativa(s, ip, 'entrada', agora);
  return r;
}

/** Alerta de acesso: fica na auditoria e aparece em Avisos. */
export function alertarAcesso(s: StoreState, actor: string, text: string, agora: Date): void {
  s.audit.push({ at: agora.toISOString(), actor, area: 'acesso', text });
}

/** Alertas de acesso dos últimos sete dias, do mais novo para o mais antigo. */
export function alertasDeAcesso(s: StoreState, agora: Date): AuditEntry[] {
  const desde = agora.getTime() - DIAS_DE_ALERTA * 86_400_000;
  return s.audit.filter((a) => a.area === 'acesso' && Date.parse(a.at) >= desde).reverse();
}
