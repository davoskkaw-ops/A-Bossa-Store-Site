// Limites por endereço IP e por conta aplicados ao estado, e os alertas de acesso que a gestão vê.
import { createHmac } from 'node:crypto';
import { resolveAuthSecret } from '@/lib/auth/session-token';
import type { AccessAttempt, AuditEntry, StoreState } from '@/lib/data/types';
import {
  acrescentar,
  contaLiberada,
  duracaoEmTexto,
  esperaDaConta,
  type FatorDaConta,
  LIMITES,
  segundosDeEspera,
  somarFalha,
} from '@/lib/domain/limite-de-acesso';
import { normalizeEmail } from '@/lib/domain/validation';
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

/** Conta que a tentativa atinge, pelo e-mail digitado, e o que será conferido. */
export interface ContaDoLimite {
  email: string;
  fatores: FatorDaConta[];
}

/** Chave da conta na lista: um resumo do e-mail, para não guardar o que alguém digitou. */
function chaveDaConta(email: string): string {
  return createHmac('sha256', resolveAuthSecret(process.env)).update(`limite-da-conta.${normalizeEmail(email)}`).digest('base64url');
}

function recusaDaConta(s: StoreState, conta: ContaDoLimite, agora: Date): { ok: false; error: string; campo: FatorDaConta } | null {
  const chave = chaveDaConta(conta.email);
  for (const fator of conta.fatores) {
    const segundos = esperaDaConta(s.accountFailures ?? [], chave, fator, agora);
    if (segundos > 0) return { ok: false, error: `Muitas tentativas seguidas. Espere ${duracaoEmTexto(segundos)} para tentar de novo.`, campo: fator };
  }
  return null;
}

/** Soma a falha da conta. Cada patamar novo da espera avisa a gestão, se o e-mail tiver conta. */
function registrarFalhaDaConta(s: StoreState, email: string, fator: FatorDaConta, agora: Date): void {
  const r = somarFalha(s.accountFailures ?? [], chaveDaConta(email), fator, agora);
  s.accountFailures = r.lista;
  const user = r.novoPatamar ? s.users.find((u) => u.email === normalizeEmail(email)) : undefined;
  if (!user) return;
  const erros = fator === 'senha' ? 'senhas erradas' : 'códigos errados';
  const oQue = r.patamar > 1 ? `${fator === 'senha' ? 'Novas' : 'Novos'} ${erros}` : `Cinco ${erros} ${fator === 'senha' ? 'seguidas' : 'seguidos'}`;
  alertarAcesso(s, 'sistema', `${oQue} na conta de ${user.name} (${user.email}). A próxima tentativa espera ${duracaoEmTexto(r.esperaSegundos)}.`, agora);
}

/** A senha certa ou nova, ou o código certo, zera a contagem da conta. */
export function liberarConta(s: StoreState, conta: ContaDoLimite): void {
  const chave = chaveDaConta(conta.email);
  for (const fator of conta.fatores) s.accountFailures = contaLiberada(s.accountFailures ?? [], chave, fator);
}

/**
 * Tentativa de senha ou de código sob os limites de entrada: com o endereço bloqueado ou a conta em espera, nada é
 * conferido; o erro conta nos dois e o acerto zera o da conta. `conta` é null quando não há segredo da conta em jogo.
 */
export function comLimiteDeEntrada<T extends { ok: true } | { ok: false; tentativaErrada?: boolean; campo?: FatorDaConta }>(
  s: StoreState,
  ip: string,
  conta: ContaDoLimite | null,
  agora: Date,
  tentar: () => T,
): T | { ok: false; error: string; campo?: FatorDaConta } {
  const recusa = recusaPorLimite(s, ip, 'entrada', agora);
  if (recusa) return { ok: false, error: recusa.error };
  const espera = conta && recusaDaConta(s, conta, agora);
  if (espera) return espera;
  const r = tentar();
  if (r.ok) {
    if (conta) liberarConta(s, conta);
  } else if (r.tentativaErrada) {
    registrarTentativa(s, ip, 'entrada', agora);
    if (conta) registrarFalhaDaConta(s, conta.email, r.campo ?? conta.fatores[0], agora);
  }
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
