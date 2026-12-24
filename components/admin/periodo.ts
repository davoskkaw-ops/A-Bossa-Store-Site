// Período do painel. "Hoje" começa à meia-noite de Recife (UTC-3, sem horário de verão).
import { diaLocal } from '@/lib/services/admin-catalog';

export const PERIODOS = ['hoje', '7', '30', '90'] as const;
export type Periodo = (typeof PERIODOS)[number];
export const PERIODO_LABEL: Record<Periodo, string> = { hoje: 'Hoje', '7': '7 dias', '30': '30 dias', '90': '90 dias' };

export const lerPeriodo = (v: string | undefined): Periodo | undefined => PERIODOS.find((p) => p === v);

/** Dias corridos até agora. Para "Hoje" é a fração do dia já passada, e a fila usa a mesma conta do indicador. */
export function diasDoPeriodo(p: Periodo, agora: Date): number {
  if (p !== 'hoje') return Number(p);
  return (agora.getTime() - Date.parse(`${diaLocal(agora)}T00:00:00-03:00`)) / 86_400_000;
}
