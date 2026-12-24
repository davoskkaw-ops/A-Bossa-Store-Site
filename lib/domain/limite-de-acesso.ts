// Limites de tentativas, por endereço IP e por conta. Funções puras: guardam só o necessário, e o que venceu sai da lista.
import type { AccessAttempt, AccountFailures } from '@/lib/data/types';

const MINUTO_MS = 60 * 1000;

export const LIMITES: Record<AccessAttempt['kind'], { maximo: number; janelaMs: number }> = {
  /** Entradas malsucedidas: senha errada e código errado do segundo passo. */
  entrada: { maximo: 20, janelaMs: 15 * MINUTO_MS },
  /** Pedidos de código de cadastro e de nova senha. */
  codigo: { maximo: 10, janelaMs: 60 * MINUTO_MS },
};

function naJanela(t: AccessAttempt, agora: Date): boolean {
  return agora.getTime() - Date.parse(t.at) <= LIMITES[t.kind].janelaMs;
}

/** Segundos até o endereço poder tentar de novo. Zero quando está abaixo do limite. */
export function segundosDeEspera(tentativas: AccessAttempt[], ip: string, kind: AccessAttempt['kind'], agora: Date): number {
  const { maximo, janelaMs } = LIMITES[kind];
  const horas = tentativas.filter((t) => t.ip === ip && t.kind === kind && naJanela(t, agora)).map((t) => Date.parse(t.at)).sort((a, b) => a - b);
  if (horas.length < maximo) return 0;
  // A tentativa que precisa sair da janela para a conta ficar abaixo do limite. No instante exato ela ainda conta.
  const saida = horas[horas.length - maximo] + janelaMs + 1;
  return Math.ceil((saida - agora.getTime()) / 1000);
}

/** Lista com a nova tentativa e sem as vencidas. */
export function acrescentar(tentativas: AccessAttempt[], ip: string, kind: AccessAttempt['kind'], agora: Date): AccessAttempt[] {
  return [...tentativas.filter((t) => naJanela(t, agora)), { ip, kind, at: agora.toISOString() }];
}

// Por conta: espera crescente, e não bloqueio. Quem erra de propósito não tranca a conta de outra pessoa por mais de 15 minutos.

export type FatorDaConta = AccountFailures['kind'];

/** Falhas seguidas, dentro da janela da entrada, que começam a espera. */
const FALHAS_ATE_A_ESPERA = 5;
/** Espera de cada patamar, em segundos. A última é o teto. */
const ESPERAS = [30, 60, 120, 240, 480, 900];
/** Contas guardadas ao mesmo tempo: e-mails inventados não fazem a lista crescer sem fim. */
export const TETO_DE_CONTAS = 2000;

/** A contagem vale por uma janela depois da última falha ou do fim da espera. */
function venceEm(f: AccountFailures): number {
  return Date.parse(f.until ?? f.times[f.times.length - 1]) + LIMITES.entrada.janelaMs;
}

const daConta = (f: AccountFailures, conta: string, fator: FatorDaConta) => f.account === conta && f.kind === fator;

/** Segundos até a conta poder tentar de novo. Zero quando não há espera. */
export function esperaDaConta(lista: AccountFailures[], conta: string, fator: FatorDaConta, agora: Date): number {
  const until = lista.find((f) => daConta(f, conta, fator))?.until;
  return until ? Math.max(0, Math.ceil((Date.parse(until) - agora.getTime()) / 1000)) : 0;
}

/** Soma uma falha. `novoPatamar`: a espera começou ou aumentou agora. */
export function somarFalha(
  lista: AccountFailures[],
  conta: string,
  fator: FatorDaConta,
  agora: Date,
): { lista: AccountFailures[]; novoPatamar: boolean; patamar: number; esperaSegundos: number } {
  const vigentes = lista.filter((f) => venceEm(f) >= agora.getTime());
  const atual = vigentes.find((f) => daConta(f, conta, fator));
  let outras = vigentes.filter((f) => f !== atual);
  if (outras.length >= TETO_DE_CONTAS) {
    // Sai quem está mais longe de esperar e, entre iguais, quem vence antes.
    const sobra = outras.reduce((a, b) => (a.level - b.level || a.times.length - b.times.length || venceEm(a) - venceEm(b)) <= 0 ? a : b);
    outras = outras.filter((f) => f !== sobra);
  }
  const anterior = atual?.level ?? 0;
  const times = anterior > 0 ? [] : [...(atual?.times ?? []).filter((t) => agora.getTime() - Date.parse(t) <= LIMITES.entrada.janelaMs), agora.toISOString()];
  const patamar = anterior > 0 || times.length >= FALHAS_ATE_A_ESPERA ? Math.min(anterior + 1, ESPERAS.length) : 0;
  const esperaSegundos = patamar > 0 ? ESPERAS[patamar - 1] : 0;
  const nova: AccountFailures =
    patamar > 0
      ? { account: conta, kind: fator, times: [], level: patamar, until: new Date(agora.getTime() + esperaSegundos * 1000).toISOString() }
      : { account: conta, kind: fator, times, level: 0 };
  return { lista: [...outras, nova], novoPatamar: patamar > anterior, patamar, esperaSegundos };
}

/** O acerto zera a contagem da conta naquele fator. */
export function contaLiberada(lista: AccountFailures[], conta: string, fator: FatorDaConta): AccountFailures[] {
  return lista.filter((f) => !daConta(f, conta, fator));
}

/** "30 segundos", "2 minutos", "1 minuto e 5 segundos". */
export function duracaoEmTexto(segundos: number): string {
  const um = (n: number, nome: string) => `${n} ${nome}${n === 1 ? '' : 's'}`;
  const minutos = Math.floor(segundos / 60);
  const resto = segundos % 60;
  if (minutos === 0) return um(resto, 'segundo');
  return resto === 0 ? um(minutos, 'minuto') : `${um(minutos, 'minuto')} e ${um(resto, 'segundo')}`;
}
