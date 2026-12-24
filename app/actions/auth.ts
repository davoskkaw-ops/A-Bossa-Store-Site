'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { read, write } from '@/lib/data/repository';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { clearSessionCookie, endCurrentSession, getSessionUser, writeSessionCookie } from '@/lib/auth/session';
import { isAccountActive, revokeAllSessions, revokeSession } from '@/lib/domain/sessions';
import { checkPasswordPolicy, isValidEmail, normalizeEmail, requireText } from '@/lib/domain/validation';
import { codigoTemFormato, normalizarCodigo } from '@/lib/domain/verificacao-email';
import {
  camposVisiveisDaEmissao,
  cancelarCodigoCadastro,
  emitirCodigoCadastro,
  reenviarCodigoCadastro,
  validarCodigoCadastro,
} from '@/lib/services/verificacao-email';
import { emitirCodigoRecuperacao, redefinirSenhaComCodigo, reenviarCodigoRecuperacao } from '@/lib/services/recuperacao-senha';
import { safeNext } from '@/lib/auth/safe-next';

export interface AuthState {
  error?: string;
  fields?: Record<string, string>;
}

/** Estado do cadastro em duas etapas. A senha nunca volta ao navegador. */
export interface CadastroState {
  etapa?: 'cadastro' | 'verificar';
  error?: string;
  fields?: Record<string, string>;
  verificacaoId?: string;
  email?: string;
  /** Só vem quando o envio é simulado e o código pode ser exibido (fora de produção, ou com BOSSA_PREVIEW_MOSTRAR_CODIGO=1). */
  codigoSimulado?: string;
  /** Segundos até o reenvio ser liberado, contados pelo servidor no momento da resposta. */
  reenvioEmSegundos?: number;
  tentativasRestantes?: number;
  aviso?: string;
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const password = String(formData.get('password') ?? '');
  if (!isValidEmail(email)) return { error: 'Informe um e-mail válido.', fields: { email } };
  if (!password) return { error: 'Informe sua senha.', fields: { email } };

  const user = await read((s) => s.users.find((u) => u.email === email));
  // Mensagem genérica: não revela se o e-mail existe.
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return { error: 'E-mail ou senha incorretos.', fields: { email } };
  }
  if (!isAccountActive(user)) {
    return { error: 'Esta conta está desativada. Fale com a Bossa para reativá-la.', fields: { email } };
  }
  await writeSessionCookie(user.id, user.roles);
  redirect(safeNext(formData.get('next')));
}

/**
 * Cadastro em etapas, pelo campo `acao`: 'cadastro' envia o código; 'validar' confere e cria a conta;
 * 'reenviar' manda outro código depois do intervalo; 'corrigir' invalida o código atual para refazer o e-mail.
 * A conta só existe depois de validar o código.
 */
export async function cadastroAction(prev: CadastroState, formData: FormData): Promise<CadastroState> {
  const acao = String(formData.get('acao') ?? 'cadastro');
  if (acao === 'validar') return validarEtapa(prev, formData);
  if (acao === 'reenviar') return reenviarEtapa(prev, formData);
  if (acao === 'corrigir') return corrigirEtapa(prev, formData);
  return enviarCadastro(formData);
}

async function enviarCadastro(formData: FormData): Promise<CadastroState> {
  const name = String(formData.get('name') ?? '').trim();
  const email = normalizeEmail(String(formData.get('email') ?? ''));
  const password = String(formData.get('password') ?? '');
  const fields = { name, email };
  const nameError = requireText(name, 'Nome completo', 120);
  if (nameError) return { etapa: 'cadastro', error: nameError, fields };
  if (!isValidEmail(email)) return { etapa: 'cadastro', error: 'Informe um e-mail válido.', fields };
  const policy = checkPasswordPolicy(password);
  if (!policy.ok) return { etapa: 'cadastro', error: policy.message, fields };

  const emissao = await emitirCodigoCadastro({ name, email, passwordHash: hashPassword(password) });
  if (!emissao.ok) {
    return { etapa: 'cadastro', error: emissao.error, fields, reenvioEmSegundos: emissao.reenvioEmSegundos };
  }
  return {
    etapa: 'verificar',
    fields,
    email: emissao.email,
    verificacaoId: emissao.verificacaoId,
    ...camposVisiveisDaEmissao(emissao),
    reenvioEmSegundos: emissao.reenvioEmSegundos,
  };
}

function manterVerificacao(prev: CadastroState): CadastroState {
  return {
    etapa: 'verificar',
    fields: prev.fields,
    email: prev.email,
    verificacaoId: prev.verificacaoId,
    codigoSimulado: prev.codigoSimulado,
  };
}

async function validarEtapa(prev: CadastroState, formData: FormData): Promise<CadastroState> {
  const verificacaoId = String(formData.get('verificacaoId') ?? '');
  const codigo = normalizarCodigo(String(formData.get('codigo') ?? ''));
  if (!codigoTemFormato(codigo)) return { ...manterVerificacao(prev), error: 'Digite os seis números do código.' };
  const validacao = await validarCodigoCadastro(verificacaoId, codigo);
  if (!validacao.ok) {
    return {
      ...manterVerificacao(prev),
      error: validacao.error,
      tentativasRestantes: validacao.tentativasRestantes,
      reenvioEmSegundos: validacao.reenvioEmSegundos,
    };
  }
  await writeSessionCookie(validacao.userId, ['cliente']);
  // Volta para onde a pessoa estava (ex.: o checkout). A sacola do navegador se une à da conta.
  redirect(safeNext(formData.get('next')));
}

async function reenviarEtapa(prev: CadastroState, formData: FormData): Promise<CadastroState> {
  const verificacaoId = String(formData.get('verificacaoId') ?? '');
  const emissao = await reenviarCodigoCadastro(verificacaoId);
  if (!emissao.ok) {
    return { ...manterVerificacao(prev), error: emissao.error, reenvioEmSegundos: emissao.reenvioEmSegundos };
  }
  return {
    etapa: 'verificar',
    fields: prev.fields,
    email: emissao.email,
    verificacaoId: emissao.verificacaoId,
    ...camposVisiveisDaEmissao(emissao),
    reenvioEmSegundos: emissao.reenvioEmSegundos,
    aviso: 'Enviamos um novo código. O anterior não vale mais.',
  };
}

async function corrigirEtapa(prev: CadastroState, formData: FormData): Promise<CadastroState> {
  const verificacaoId = String(formData.get('verificacaoId') ?? '');
  if (verificacaoId) await cancelarCodigoCadastro(verificacaoId);
  return { etapa: 'cadastro', fields: prev.fields };
}

/** Estado da recuperação de senha em duas etapas. A senha nunca volta ao navegador. */
export interface RecuperarState {
  etapa?: 'pedir' | 'redefinir';
  error?: string;
  /** Campo a que o erro pertence. Sem campo, o erro vale para a etapa inteira. */
  campo?: 'email' | 'codigo' | 'password';
  email?: string;
  verificacaoId?: string;
  /** Só vem quando o envio é simulado e o código pode ser exibido (fora de produção, ou com BOSSA_PREVIEW_MOSTRAR_CODIGO=1). */
  codigoSimulado?: string;
  reenvioEmSegundos?: number;
  aviso?: string;
}

/**
 * Recuperação de senha em etapas, pelo campo `acao`: 'pedir' envia o código para o e-mail; 'redefinir' confere o
 * código e grava a nova senha; 'reenviar' manda outro código depois do intervalo; 'corrigir' volta ao e-mail.
 * O pedido responde do mesmo jeito com ou sem conta: não revela se o e-mail está cadastrado.
 */
export async function recuperarAction(prev: RecuperarState, formData: FormData): Promise<RecuperarState> {
  const acao = String(formData.get('acao') ?? 'pedir');
  const verificacaoId = String(formData.get('verificacaoId') ?? '');
  const manter: RecuperarState = {
    etapa: 'redefinir',
    email: prev.email,
    verificacaoId: prev.verificacaoId,
    codigoSimulado: prev.codigoSimulado,
  };

  if (acao === 'redefinir') {
    const codigo = normalizarCodigo(String(formData.get('codigo') ?? ''));
    const password = String(formData.get('password') ?? '');
    if (!codigoTemFormato(codigo)) return { ...manter, error: 'Digite os seis números do código.', campo: 'codigo' };
    // A senha é conferida antes do código, para um erro de senha não gastar uma tentativa.
    const policy = checkPasswordPolicy(password);
    if (!policy.ok) return { ...manter, error: policy.message, campo: 'password' };
    const resultado = await redefinirSenhaComCodigo(verificacaoId, codigo, password);
    if (!resultado.ok) {
      return { ...manter, error: resultado.error, campo: 'codigo', reenvioEmSegundos: resultado.reenvioEmSegundos };
    }
    await writeSessionCookie(resultado.userId, resultado.roles);
    // Volta para onde a pessoa estava (ex.: o checkout). A sacola do navegador se une à da conta.
    redirect(safeNext(formData.get('next')));
  }

  if (acao === 'reenviar') {
    const emissao = await reenviarCodigoRecuperacao(verificacaoId);
    if (!emissao.ok) return { ...manter, error: emissao.error, reenvioEmSegundos: emissao.reenvioEmSegundos };
    return {
      etapa: 'redefinir',
      email: emissao.email,
      verificacaoId: emissao.verificacaoId,
      ...camposVisiveisDaEmissao(emissao),
      reenvioEmSegundos: emissao.reenvioEmSegundos,
      aviso: 'Enviamos um novo código. O anterior não vale mais.',
    };
  }

  if (acao === 'corrigir') {
    if (verificacaoId) await cancelarCodigoCadastro(verificacaoId);
    return { etapa: 'pedir', email: prev.email };
  }

  const email = normalizeEmail(String(formData.get('email') ?? ''));
  if (!isValidEmail(email)) return { etapa: 'pedir', error: 'Informe um e-mail válido.', campo: 'email', email };
  const emissao = await emitirCodigoRecuperacao(email);
  if (!emissao.ok) return { etapa: 'pedir', error: emissao.error, email, reenvioEmSegundos: emissao.reenvioEmSegundos };
  return {
    etapa: 'redefinir',
    email: emissao.email,
    verificacaoId: emissao.verificacaoId,
    ...camposVisiveisDaEmissao(emissao),
    reenvioEmSegundos: emissao.reenvioEmSegundos,
  };
}

/** Sai deste navegador: a sessão atual é revogada no servidor, não só o cookie apagado. */
export async function logoutAction(): Promise<void> {
  await endCurrentSession();
  redirect('/');
}

/** Encerra uma sessão da própria conta. Se for a deste navegador, sai também. */
export async function revokeSessionAction(sid: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Entre na sua conta para gerenciar sessões.' };
  if (typeof sid !== 'string' || sid.length === 0 || sid.length > 80) {
    return { ok: false, error: 'Sessão inválida.' };
  }
  if (sid === user.sessionId) {
    await endCurrentSession();
    redirect('/entrar');
  }
  const done = await write((s) => revokeSession(s.sessions ?? [], sid, user.id, new Date().toISOString()));
  if (!done) return { ok: false, error: 'Essa sessão já foi encerrada.' };
  revalidatePath('/conta/dados');
  return { ok: true };
}

/** Encerra todas as sessões da conta, inclusive a deste navegador. */
export async function revokeAllSessionsAction(): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect('/entrar?next=/conta/dados');
  await write((s) => {
    revokeAllSessions(s.sessions ?? [], user.id, new Date().toISOString());
  });
  await clearSessionCookie();
  redirect('/entrar');
}
