// O segundo fator como a pessoa o digitou: o código do aplicativo ou um código de recuperação.
import { normalizarCodigo } from './verificacao-email';

export interface SegundoFator {
  codigo?: string;
  recuperacao?: string;
}

export function lerSegundoFator(formData: FormData): SegundoFator {
  const recuperacao = formData.get('recuperacao');
  if (typeof recuperacao === 'string') return { recuperacao: recuperacao.slice(0, 40) };
  return { codigo: normalizarCodigo(String(formData.get('codigo') ?? '')) };
}
