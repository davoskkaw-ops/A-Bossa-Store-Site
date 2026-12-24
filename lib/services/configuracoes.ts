// Regras comerciais da loja (Configurações). Reúne as do catálogo, que já têm serviço próprio, e as da compra,
// para o formulário salvar tudo de uma vez ou nada.
import type { StoreState } from '@/lib/data/types';
import { parseBRLToCents } from '@/lib/domain/money';
import { MAX_PARCELAS } from '@/lib/domain/parcelas';
import { MAX_INSTRUCOES_RETIRADA } from '@/lib/domain/retirada';
import { salvarConfig, type ConfigInput } from './admin-catalog';
import type { Resultado } from './fulfillment';

export interface ConfigLojaInput extends ConfigInput {
  /** Número máximo de parcelas no cartão. 1 = só à vista. */
  parcelasMax: string;
  /** Valor mínimo de cada parcela, em reais. Vazio = sem mínimo. */
  parcelaMinima: string;
  /** Oferece a retirada combinada na compra. */
  retirada: boolean;
  /** Onde e como retirar, como o cliente vai ler. */
  retiradaInstrucoes: string;
}

export function salvarConfiguracoes(state: StoreState, input: ConfigLojaInput, actor: string, now: Date): Resultado {
  const erros: Record<string, string> = {};
  const max = input.parcelasMax.trim();
  if (!/^\d{1,2}$/.test(max) || Number(max) < 1 || Number(max) > MAX_PARCELAS) erros.parcelasMax = `Número inteiro de 1 a ${MAX_PARCELAS}.`;
  const minima = input.parcelaMinima.trim() ? parseBRLToCents(input.parcelaMinima) : 0;
  if (minima === null || minima < 0) erros.parcelaMinima = 'Valor em reais, por exemplo 50,00, ou deixe em branco.';

  const instrucoes = input.retiradaInstrucoes.trim();
  if (input.retirada && !instrucoes) erros.retiradaInstrucoes = 'Escreva onde e como retirar antes de ligar a retirada.';
  else if (instrucoes.length > MAX_INSTRUCOES_RETIRADA) erros.retiradaInstrucoes = `Use até ${MAX_INSTRUCOES_RETIRADA} caracteres.`;

  // O serviço do catálogo grava num rascunho: com qualquer erro, nada muda; sem erro, os campos que ele não conhece ficam.
  const rascunho: StoreState = { ...state, audit: [...state.audit] };
  const r = salvarConfig(rascunho, input, actor, now);
  const todos = { ...(r.ok ? {} : r.erros), ...erros };
  if (!r.ok || Object.keys(todos).length > 0) return { ok: false, erro: 'Revise os campos destacados.', erros: todos };
  state.audit = rascunho.audit;
  state.settings = {
    ...state.settings,
    ...rascunho.settings,
    installments: { max: Number(max), minCents: minima as number },
    pickup: { enabled: input.retirada === true, instructions: instrucoes },
  };
  return r;
}
