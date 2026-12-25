// Limites por endereço IP e por conta aplicados ao estado, e os alertas de acesso que a gestão vê.
import { createHmac, randomUUID } from 'node:crypto';
import { enderecoValido } from '@/lib/auth/endereco';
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
import { falha, ok, type Resultado } from './fulfillment';

const DIAS_DE_ALERTA = 7;

const BLOQUEIO: Record<AccessAttempt['kind'], (endereco: string) => string> = {
  entrada: (endereco) => `Entrada bloqueada para ${endereco}: ${LIMITES.entrada.maximo} tentativas sem sucesso em 15 minutos.`,
  codigo: (endereco) => `Pedidos de código bloqueados para ${endereco}: ${LIMITES.codigo.maximo} pedidos em 1 hora.`,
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
  const text = BLOQUEIO[kind](enderecoValido(ip) ? `o endereço ${ip}` : 'endereço não informado');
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

/** Alerta de acesso: fica na auditoria e aparece em Avisos até a gestão marcar como visto. */
export function alertarAcesso(s: StoreState, actor: string, text: string, agora: Date): void {
  s.audit.push({ at: agora.toISOString(), actor, area: 'acesso', text, id: randomUUID() });
}

/** Alertas de acesso dos últimos sete dias ainda não vistos, do mais novo para o mais antigo. */
export function alertasDeAcesso(s: StoreState, agora: Date): AuditEntry[] {
  const desde = agora.getTime() - DIAS_DE_ALERTA * 86_400_000;
  return s.audit.filter((a) => a.area === 'acesso' && !a.seen && Date.parse(a.at) >= desde).reverse();
}

/** Tira o alerta da contagem. O registro continua na auditoria, com quem viu e quando. */
export function marcarAlertaVisto(s: StoreState, gestor: string, id: string, agora: Date): Resultado {
  const alerta = s.audit.find((a) => a.area === 'acesso' && a.id === id);
  if (!alerta) return falha('Alerta não encontrado. Atualize a página.');
  if (alerta.seen) return falha(`Este alerta já foi marcado como visto por ${alerta.seen.by}.`);
  alerta.seen = { at: agora.toISOString(), by: gestor };
  s.audit.push({ at: agora.toISOString(), actor: gestor, area: 'conta', text: `Alerta de acesso marcado como visto: ${alerta.text}` });
  return ok('Alerta marcado como visto.');
}

/** Marca todos até `ate`, o horário do mais novo na tela: o que chegou depois ninguém viu ainda. */
export function marcarAlertasVistos(s: StoreState, gestor: string, ate: string, agora: Date): Resultado {
  const limite = Date.parse(ate);
  const alertas = alertasDeAcesso(s, agora).filter((a) => Date.parse(a.at) <= limite);
  if (alertas.length === 0) return falha('Estes alertas já foram marcados como vistos. Atualize a página.');
  for (const a of alertas) a.seen = { at: agora.toISOString(), by: gestor };
  const um = alertas.length === 1;
  s.audit.push({
    at: agora.toISOString(),
    actor: gestor,
    area: 'conta',
    text: um ? `Alerta de acesso marcado como visto: ${alertas[0].text}` : `${alertas.length} alertas de acesso marcados como vistos.`,
  });
  return ok(um ? 'Alerta marcado como visto.' : `${alertas.length} alertas marcados como vistos.`);
}
