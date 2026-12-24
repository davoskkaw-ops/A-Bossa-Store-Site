'use server';

// Endereço pelo CEP, para o checkout e os endereços da conta. A consulta sai do servidor, e só para quem entrou.
import { getSessionUser } from '@/lib/auth/session';
import { consultarCep, type ConsultaCep } from '@/lib/integrations/cep';

export async function buscarEnderecoPorCepAction(cep: string): Promise<ConsultaCep> {
  if (typeof cep !== 'string' || !/^\d{8}$/.test(cep)) return { status: 'nao_encontrado' };
  if (!(await getSessionUser())) return { status: 'desligado' };
  return consultarCep(cep);
}
