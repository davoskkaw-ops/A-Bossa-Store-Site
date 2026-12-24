'use server';

// Verificação em duas etapas da própria conta (só contas internas). Senha e código nunca voltam para a tela.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { write } from '@/lib/data/repository';
import { normalizarCodigo } from '@/lib/domain/verificacao-email';
import {
  autorizarTroca,
  cancelarTroca,
  confirmarAplicativo,
  desligarVerificacao,
  gerarNovosCodigos,
  type SegundoFator,
} from '@/lib/services/acesso';

export interface VerificacaoState {
  error?: string;
  campo?: 'senha' | 'codigo';
  /** Códigos de recuperação recém-criados. Só vêm nesta resposta: o servidor guarda os hashes. */
  codigos?: string[];
}

function lerSegundoFator(formData: FormData): SegundoFator {
  const recuperacao = formData.get('recuperacao');
  if (typeof recuperacao === 'string') return { recuperacao: recuperacao.slice(0, 40) };
  return { codigo: normalizarCodigo(String(formData.get('codigo') ?? '')) };
}

/** Pelo campo `acao`: 'confirmar' o aplicativo novo, 'trocar' de aparelho, 'cancelar' a troca, novos 'codigos' ou 'desligar'. */
export async function verificacaoAction(_prev: VerificacaoState, formData: FormData): Promise<VerificacaoState> {
  const user = await getSessionUser();
  if (!user) redirect('/entrar?next=/verificacao');
  const acao = String(formData.get('acao') ?? '');
  const fator = lerSegundoFator(formData);
  const dados = { ...fator, senha: String(formData.get('password') ?? '') };
  const agora = new Date();

  const resposta = await write((s): VerificacaoState => {
    const quem = [user.id, user.sessionId] as const;
    if (acao === 'confirmar') return resumir(confirmarAplicativo(s, ...quem, fator.codigo ?? '', agora));
    if (acao === 'trocar') return resumir(autorizarTroca(s, ...quem, dados, agora));
    if (acao === 'codigos') return resumir(gerarNovosCodigos(s, ...quem, fator.codigo ?? '', agora));
    if (acao === 'desligar') return resumir(desligarVerificacao(s, ...quem, dados, agora));
    if (acao === 'cancelar') cancelarTroca(s, ...quem);
    return {};
  });
  if (resposta.error) return resposta;
  if (acao === 'desligar') redirect('/conta/dados');
  revalidatePath('/verificacao');
  return resposta;
}

function resumir(r: { ok: true; codigos?: string[] } | { ok: false; error: string; campo?: 'senha' | 'codigo' }): VerificacaoState {
  return r.ok ? { codigos: r.codigos } : { error: r.error, campo: r.campo };
}
