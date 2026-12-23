// Preferências de comunicação do cliente (C-21). Funções puras: normalizam a entrada e decidem se um alerta pode sair.
import type { CustomerPreferences } from '@/lib/data/types';

export const PREFERENCIAS_PADRAO: CustomerPreferences = {
  canais: { email: true, whatsapp: false },
  alertas: { precoBaixou: false, reposicao: false, sacolaAbandonada: false },
  frequencia: 'semanal',
};

export type TipoAlerta = keyof CustomerPreferences['alertas'];

const INTERVALO_DIAS: Record<CustomerPreferences['frequencia'], number> = { semanal: 7, mensal: 30 };

function bool(v: unknown, padrao: boolean): boolean {
  return typeof v === 'boolean' ? v : padrao;
}

/** Aceita qualquer entrada e devolve preferências válidas. Campos inválidos voltam ao padrão. */
export function normalizarPreferencias(raw: unknown): CustomerPreferences {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const canais = (r.canais && typeof r.canais === 'object' ? r.canais : {}) as Record<string, unknown>;
  const alertas = (r.alertas && typeof r.alertas === 'object' ? r.alertas : {}) as Record<string, unknown>;
  return {
    canais: {
      email: bool(canais.email, PREFERENCIAS_PADRAO.canais.email),
      whatsapp: bool(canais.whatsapp, PREFERENCIAS_PADRAO.canais.whatsapp),
    },
    alertas: {
      precoBaixou: bool(alertas.precoBaixou, PREFERENCIAS_PADRAO.alertas.precoBaixou),
      reposicao: bool(alertas.reposicao, PREFERENCIAS_PADRAO.alertas.reposicao),
      sacolaAbandonada: bool(alertas.sacolaAbandonada, PREFERENCIAS_PADRAO.alertas.sacolaAbandonada),
    },
    frequencia: r.frequencia === 'mensal' ? 'mensal' : 'semanal',
  };
}

export interface DecisaoAlerta {
  pode: boolean;
  motivo?: string;
}

/**
 * Alerta só sai se: o tipo estiver ligado, houver ao menos um canal ativo, o cliente não tiver comprado
 * depois da última sinalização (encerra lembretes após a compra) e o intervalo mínimo entre avisos já passou.
 */
export function decidirAlerta(input: {
  prefs: CustomerPreferences;
  tipo: TipoAlerta;
  now: Date;
  ultimoAvisoEm?: string;
  compraEm?: string;
}): DecisaoAlerta {
  const { prefs, tipo, now } = input;
  if (!prefs.alertas[tipo]) return { pode: false, motivo: 'Alerta desligado pelo cliente.' };
  if (!prefs.canais.email && !prefs.canais.whatsapp) return { pode: false, motivo: 'Nenhum canal ativo.' };
  if (input.compraEm && (!input.ultimoAvisoEm || input.compraEm >= input.ultimoAvisoEm)) {
    return { pode: false, motivo: 'Cliente comprou depois do último aviso.' };
  }
  if (input.ultimoAvisoEm) {
    const dias = (now.getTime() - new Date(input.ultimoAvisoEm).getTime()) / 86_400_000;
    if (dias < INTERVALO_DIAS[prefs.frequencia]) return { pode: false, motivo: 'Limite de frequência atingido.' };
  }
  return { pode: true };
}
