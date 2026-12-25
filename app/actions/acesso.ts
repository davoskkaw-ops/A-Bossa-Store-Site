'use server';

// Verificação em duas etapas da própria conta (só contas internas) e o acesso da equipe, pela gestão. Senha e código
// nunca voltam para a tela.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ipDoPedido } from '@/lib/auth/limite';
import { getSessionUser, requireRole } from '@/lib/auth/session';
import { write } from '@/lib/data/repository';
import type { FatorDaConta } from '@/lib/domain/limite-de-acesso';
import { lerSegundoFator } from '@/lib/domain/segundo-fator';
import {
  autorizarTroca,
  cancelarTroca,
  confirmarAplicativo,
  desligarVerificacao,
  encerrarSessoesDaConta,
  gerarNovosCodigos,
  redefinirVerificacao,
  type FalhaDeAcesso,
} from '@/lib/services/acesso';
import type { Resultado } from '@/lib/services/fulfillment';
import { comLimiteDeEntrada, marcarAlertasVistos, marcarAlertaVisto } from '@/lib/services/limite-de-acesso';

export interface VerificacaoState {
  error?: string;
  campo?: 'senha' | 'codigo';
  /** Códigos de recuperação recém-criados. Só vêm nesta resposta: o servidor guarda os hashes. */
  codigos?: string[];
}

/** Pelo campo `acao`: 'confirmar' o aplicativo novo, 'trocar' de aparelho, 'cancelar' a troca, novos 'codigos' ou 'desligar'. */
export async function verificacaoAction(_prev: VerificacaoState, formData: FormData): Promise<VerificacaoState> {
  const user = await getSessionUser();
  if (!user) redirect('/entrar?next=/verificacao');
  const acao = String(formData.get('acao') ?? '');
  const fator = lerSegundoFator(formData);
  const dados = { ...fator, senha: String(formData.get('password') ?? '') };
  const agora = new Date();
  const ip = await ipDoPedido();

  const resposta = await write((s): VerificacaoState => {
    const quem = [user.id, user.sessionId] as const;
    // Senha e código errados aqui somam nos mesmos limites da entrada: a tela não serve para adivinhá-los.
    const limitar = (fatores: FatorDaConta[], tentar: () => Resposta) =>
      resumir(comLimiteDeEntrada(s, ip, fatores.length > 0 ? { email: user.email, fatores } : null, agora, tentar));
    // O código que confirma um aplicativo novo vem da chave que está na tela: não há segredo da conta a adivinhar.
    if (acao === 'confirmar') return limitar([], () => confirmarAplicativo(s, ...quem, fator.codigo ?? '', agora));
    if (acao === 'trocar') return limitar(['senha', 'codigo'], () => autorizarTroca(s, ...quem, dados, agora));
    if (acao === 'codigos') return limitar(['codigo'], () => gerarNovosCodigos(s, ...quem, fator.codigo ?? '', agora));
    if (acao === 'desligar') return limitar(['senha', 'codigo'], () => desligarVerificacao(s, ...quem, dados, agora));
    if (acao === 'cancelar') cancelarTroca(s, ...quem);
    return {};
  });
  if (resposta.error) return resposta;
  if (acao === 'desligar') redirect('/conta/dados');
  revalidatePath('/verificacao');
  return resposta;
}

type Resposta = { ok: true; codigos?: string[] } | FalhaDeAcesso;

function resumir(r: Resposta): VerificacaoState {
  return r.ok ? { codigos: r.codigos } : { error: r.error, campo: r.campo };
}

async function pelaGestao(mudar: typeof encerrarSessoesDaConta, userId: string): Promise<Resultado> {
  const gestor = await requireRole(['gestao'], '/admin/configuracoes/equipe');
  const r = await write((s) => mudar(s, gestor, String(userId), new Date()));
  if (r.ok) revalidatePath('/admin', 'layout');
  return r;
}

export async function encerrarSessoesDaContaAction(userId: string): Promise<Resultado> {
  return pelaGestao(encerrarSessoesDaConta, userId);
}

export async function redefinirVerificacaoAction(userId: string): Promise<Resultado> {
  return pelaGestao(redefinirVerificacao, userId);
}

async function verAlertas(marcar: typeof marcarAlertaVisto, qual: string): Promise<Resultado> {
  const gestor = await requireRole(['gestao'], '/admin/avisos');
  const r = await write((s) => marcar(s, gestor.name, String(qual), new Date()));
  if (r.ok) revalidatePath('/admin', 'layout');
  return r;
}

export async function marcarAlertaVistoAction(id: string): Promise<Resultado> {
  return verAlertas(marcarAlertaVisto, id);
}

/** `ate`: horário do alerta mais novo que estava na tela. */
export async function marcarAlertasVistosAction(ate: string): Promise<Resultado> {
  return verAlertas(marcarAlertasVistos, ate);
}
