// Endereço pelo CEP. O provedor fica atrás de consultarCep: trocar de serviço não muda as telas.
// BOSSA_CEP_SERVICO: "viacep" (padrão), "teste" (três CEPs fixos, sem rede) ou "desligado".
import { isValidCep, normalizeCep } from '@/lib/domain/validation';

export interface EnderecoDoCep {
  /** Vazio quando o CEP vale para a cidade toda. */
  street: string;
  district: string;
  city: string;
  uf: string;
}

export type ConsultaCep =
  | { status: 'ok'; endereco: EnderecoDoCep; teste?: true }
  | { status: 'nao_encontrado' }
  | { status: 'indisponivel' }
  | { status: 'desligado' };

const VIACEP_TIMEOUT_MS = 4000;

const ENDERECOS_DE_TESTE: Record<string, EnderecoDoCep> = {
  '50030230': { street: 'Rua de Teste Um', district: 'Recife', city: 'Recife', uf: 'PE' },
  '01310100': { street: 'Avenida de Teste Dois', district: 'Bela Vista', city: 'São Paulo', uf: 'SP' },
  // Como nas cidades de CEP único: só cidade e UF.
  '50050000': { street: '', district: '', city: 'Recife', uf: 'PE' },
};

export function servicoDeCep(env: NodeJS.ProcessEnv): 'viacep' | 'teste' | 'desligado' {
  const valor = (env.BOSSA_CEP_SERVICO ?? '').trim().toLowerCase();
  if (valor === '' || valor === 'viacep') return 'viacep';
  return valor === 'teste' ? 'teste' : 'desligado';
}

export async function consultarCep(raw: string, env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): Promise<ConsultaCep> {
  if (!isValidCep(raw)) return { status: 'nao_encontrado' };
  const cep = normalizeCep(raw);
  const servico = servicoDeCep(env);
  if (servico === 'desligado') return { status: 'desligado' };
  if (servico === 'teste') {
    const endereco = ENDERECOS_DE_TESTE[cep];
    return endereco ? { status: 'ok', endereco, teste: true } : { status: 'nao_encontrado' };
  }
  try {
    const res = await fetchImpl(`https://viacep.com.br/ws/${cep}/json/`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(VIACEP_TIMEOUT_MS),
    });
    if (!res.ok) return { status: 'indisponivel' };
    return lerRespostaViaCep(await res.json(), cep);
  } catch {
    // Fora do ar, lento demais ou resposta que não é JSON: a pessoa preenche à mão.
    return { status: 'indisponivel' };
  }
}

/** Confere a resposta antes de usar: outro CEP, ou sem cidade e UF válidas, conta como serviço indisponível. */
function lerRespostaViaCep(dados: unknown, cep: string): ConsultaCep {
  if (!dados || typeof dados !== 'object') return { status: 'indisponivel' };
  const d = dados as Record<string, unknown>;
  if (d.erro === true || d.erro === 'true') return { status: 'nao_encontrado' };
  const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const endereco: EnderecoDoCep = {
    street: texto(d.logradouro, 160),
    district: texto(d.bairro, 80),
    city: texto(d.localidade, 80),
    uf: texto(d.uf, 2).toUpperCase(),
  };
  if (normalizeCep(texto(d.cep, 9)) !== cep || !endereco.city || !/^[A-Z]{2}$/.test(endereco.uf)) return { status: 'indisponivel' };
  return { status: 'ok', endereco };
}
