// Limite de tentativas por endereço IP. Funções puras: guardam só endereço, tipo e horário, e o que venceu sai da lista.
import type { AccessAttempt } from '@/lib/data/types';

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
