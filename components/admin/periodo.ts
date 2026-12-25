// Período do painel. Todo período começa à meia-noite do Recife (UTC-3, sem horário de verão).
import { inicioDoPeriodo } from '@/lib/services/admin-catalog';

export const PERIODOS = ['hoje', '7', '30', '90'] as const;
export type Periodo = (typeof PERIODOS)[number];
export const PERIODO_LABEL: Record<Periodo, string> = { hoje: 'Hoje', '7': '7 dias', '30': '30 dias', '90': '90 dias' };

export const lerPeriodo = (v: string | undefined): Periodo | undefined => PERIODOS.find((p) => p === v);

/** Dias de calendário do período, contando hoje. */
export const diasDoPeriodo = (p: Periodo): number => (p === 'hoje' ? 1 : Number(p));

/** A mesma janela do indicador, na medida que filtrarPedidos usa: os dias corridos desde a meia-noite em que ela começa. */
export function janelaDosPedidos(dias: number, agora: Date): { dias: number; agora: Date } {
  return { dias: (agora.getTime() - inicioDoPeriodo(agora, dias)) / 86_400_000, agora };
}
