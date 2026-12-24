// Verificação em duas etapas das contas internas: ligar, trocar de aparelho, códigos de recuperação e desligar.
// Recebe o estado e o relógio; quem chama faz a escrita e confere a sessão. Segredo e código nunca vão para a auditoria.
import { conferirCodigoRecuperacao, gerarCodigosRecuperacao } from '@/lib/auth/codigos-recuperacao';
import { verifyPassword } from '@/lib/auth/password';
import { conferirTotp, gerarSegredo } from '@/lib/auth/totp';
import { DEV_ACCOUNTS } from '@/lib/data/seed';
import { contasDemoHabilitadas } from '@/lib/data/store';
import type { AuditEntry, SessionRecord, StoreState, TwoFactor, UserAccount } from '@/lib/data/types';
import { isInternalAccount, revokeAllSessions } from '@/lib/domain/sessions';

/** Tempo para ler a chave no aplicativo e confirmar. Depois disso, a tela mostra outra. */
const CADASTRO_VALIDADE_MS = 30 * 60 * 1000;

export type FalhaDeAcesso = {
  ok: false;
  error: string;
  campo?: 'senha' | 'codigo';
  /** Senha ou código errado, e não um campo vazio: conta como tentativa malsucedida. */
  falhaDeCodigo?: boolean;
};

/** O segundo fator digitado: o código do aplicativo ou um código de recuperação. */
export interface SegundoFator {
  codigo?: string;
  recuperacao?: string;
}

const SEM_ACESSO: FalhaDeAcesso = { ok: false, error: 'Entre de novo para mudar a verificação em duas etapas.' };

/** Contas de demonstração da prévia: os dados voltam ao início a cada partida, e um segredo guardado se perderia. */
export function contaDeDemonstracao(user: Pick<UserAccount, 'id' | 'email'>, env: { BOSSA_CONTAS_DEMO?: string }): boolean {
  return contasDemoHabilitadas(env) && DEV_ACCOUNTS.some((a) => a.id === user.id && a.email === user.email);
}

function ambiente(): { BOSSA_CONTAS_DEMO?: string } {
  return { BOSSA_CONTAS_DEMO: process.env.BOSSA_CONTAS_DEMO };
}

function auditar(s: StoreState, area: AuditEntry['area'], actor: string, text: string, agora: Date): void {
  s.audit.push({ at: agora.toISOString(), actor, area, text });
}

function encontrar(s: StoreState, userId: string, sid: string): { user: UserAccount; sessao: SessionRecord } | null {
  const user = s.users.find((u) => u.id === userId);
  const sessao = s.sessions.find((x) => x.id === sid && x.userId === userId && !x.revokedAt);
  if (!user || !sessao || !isInternalAccount(user.roles)) return null;
  // Com a verificação ligada, só mexe nela quem já passou por ela nesta sessão.
  if (user.twoFactor && !sessao.verifiedAt) return null;
  return { user, sessao };
}

function cadastroAberto(sessao: SessionRecord, agora: Date): SessionRecord['twoFactorSetup'] {
  const c = sessao.twoFactorSetup;
  return c && agora.getTime() - Date.parse(c.createdAt) < CADASTRO_VALIDADE_MS ? c : undefined;
}

export interface TelaDaVerificacao {
  email: string;
  /** Chave a cadastrar no aplicativo. Ausente quando a verificação está ligada e nenhuma troca foi autorizada. */
  cadastro?: { segredo: string };
  ligadaEm?: string;
  codigosRestantes: number;
  podeDesligar: boolean;
}

/** O que a tela mostra. Com a verificação desligada, abre um cadastro preso a esta sessão. Null = conta sem essa tela. */
export function abrirVerificacao(s: StoreState, userId: string, sid: string, agora: Date): TelaDaVerificacao | null {
  const achado = encontrar(s, userId, sid);
  if (!achado) return null;
  const { user, sessao } = achado;
  let cadastro = cadastroAberto(sessao, agora);
  if (!cadastro && !user.twoFactor) {
    cadastro = sessao.twoFactorSetup = { secret: gerarSegredo(), createdAt: agora.toISOString() };
  }
  return {
    email: user.email,
    cadastro: cadastro && { segredo: cadastro.secret },
    ligadaEm: user.twoFactor?.enabledAt,
    codigosRestantes: user.twoFactor?.recoveryHashes.length ?? 0,
    podeDesligar: contaDeDemonstracao(user, ambiente()),
  };
}

/** Liga a verificação (ou troca o aplicativo) quando o código do novo aplicativo confere. */
export function confirmarAplicativo(
  s: StoreState,
  userId: string,
  sid: string,
  codigo: string,
  agora: Date,
): { ok: true; codigos: string[] } | FalhaDeAcesso {
  const achado = encontrar(s, userId, sid);
  if (!achado) return SEM_ACESSO;
  const { user, sessao } = achado;
  const cadastro = cadastroAberto(sessao, agora);
  if (!cadastro) return { ok: false, error: 'Esta chave não vale mais. Recarregue a página para receber outra.', campo: 'codigo' };
  const conferido = conferirTotp(cadastro.secret, codigo, agora.getTime());
  if (!conferido.ok) return { ok: false, error: 'Código incorreto. Confira se o aplicativo leu esta chave.', campo: 'codigo', falhaDeCodigo: true };
  const troca = !!user.twoFactor;
  const { codigos, hashes } = gerarCodigosRecuperacao();
  user.twoFactor = { secret: cadastro.secret, enabledAt: agora.toISOString(), lastStep: conferido.passo, recoveryHashes: hashes };
  sessao.verifiedAt = agora.toISOString();
  concluirMudanca(s, user, sessao, troca ? 'Aplicativo autenticador trocado' : 'Verificação em duas etapas ligada', agora);
  return { ok: true, codigos };
}

/** Encerra as outras sessões da conta e registra. A sessão que fez a mudança continua. */
function concluirMudanca(s: StoreState, user: UserAccount, sessao: SessionRecord, oQue: string, agora: Date): void {
  delete sessao.twoFactorSetup;
  const encerradas = revokeAllSessions(s.sessions, user.id, agora.toISOString(), sessao.id);
  auditar(s, 'conta', user.name, `${oQue}.${encerradas > 0 ? ' As outras sessões da conta foram encerradas.' : ''}`, agora);
}

/** Confere o segundo fator e o consome: o código do aplicativo não vale de novo, e o de recuperação sai da lista. */
export function usarSegundoFator(f: TwoFactor, fator: SegundoFator, agora: Date): { ok: true; recuperacao: boolean } | FalhaDeAcesso {
  if (fator.recuperacao !== undefined) {
    if (!fator.recuperacao.trim()) return { ok: false, error: 'Digite um dos códigos de recuperação.', campo: 'codigo' };
    const i = conferirCodigoRecuperacao(fator.recuperacao, f.recoveryHashes);
    if (i < 0) return { ok: false, error: 'Código de recuperação incorreto ou já usado.', campo: 'codigo', falhaDeCodigo: true };
    f.recoveryHashes.splice(i, 1);
    return { ok: true, recuperacao: true };
  }
  const codigo = fator.codigo ?? '';
  if (!/^\d{6}$/.test(codigo)) return { ok: false, error: 'Digite os seis números do código.', campo: 'codigo' };
  const conferido = conferirTotp(f.secret, codigo, agora.getTime(), f.lastStep);
  if (!conferido.ok) {
    const error = conferido.repetido ? 'Este código já foi usado. Espere o próximo aparecer no aplicativo.' : 'Código incorreto.';
    return { ok: false, error, campo: 'codigo', falhaDeCodigo: true };
  }
  f.lastStep = conferido.passo;
  return { ok: true, recuperacao: false };
}

/** Senha antes do código: um erro de senha não gasta o código. */
function confirmarPessoa(user: UserAccount, dados: SegundoFator & { senha: string }, agora: Date): FalhaDeAcesso | null {
  if (!user.twoFactor) return SEM_ACESSO;
  if (!dados.senha) return { ok: false, error: 'Informe sua senha.', campo: 'senha' };
  if (!verifyPassword(dados.senha, user.passwordHash)) return { ok: false, error: 'Senha incorreta.', campo: 'senha', falhaDeCodigo: true };
  const fator = usarSegundoFator(user.twoFactor, dados, agora);
  return fator.ok ? null : fator;
}

/** Autoriza a troca de aparelho. O aplicativo antigo continua valendo até o novo ser confirmado. */
export function autorizarTroca(
  s: StoreState,
  userId: string,
  sid: string,
  dados: SegundoFator & { senha: string },
  agora: Date,
): { ok: true } | FalhaDeAcesso {
  const achado = encontrar(s, userId, sid);
  if (!achado) return SEM_ACESSO;
  const recusa = confirmarPessoa(achado.user, dados, agora);
  if (recusa) return recusa;
  achado.sessao.twoFactorSetup = { secret: gerarSegredo(), createdAt: agora.toISOString() };
  return { ok: true };
}

/** Desiste da troca autorizada: o aplicativo atual continua valendo. */
export function cancelarTroca(s: StoreState, userId: string, sid: string): void {
  const achado = encontrar(s, userId, sid);
  if (achado?.user.twoFactor) delete achado.sessao.twoFactorSetup;
}

/** Troca os códigos de recuperação. Só com o aplicativo: um código de recuperação não gera outros. */
export function gerarNovosCodigos(
  s: StoreState,
  userId: string,
  sid: string,
  codigo: string,
  agora: Date,
): { ok: true; codigos: string[] } | FalhaDeAcesso {
  const achado = encontrar(s, userId, sid);
  if (!achado?.user.twoFactor) return SEM_ACESSO;
  const fator = usarSegundoFator(achado.user.twoFactor, { codigo }, agora);
  if (!fator.ok) return fator;
  const { codigos, hashes } = gerarCodigosRecuperacao();
  achado.user.twoFactor.recoveryHashes = hashes;
  concluirMudanca(s, achado.user, achado.sessao, 'Novos códigos de recuperação gerados', agora);
  return { ok: true, codigos };
}

/** Só as contas de demonstração desligam. Nas demais contas internas a verificação é obrigatória. */
export function desligarVerificacao(
  s: StoreState,
  userId: string,
  sid: string,
  dados: SegundoFator & { senha: string },
  agora: Date,
): { ok: true } | FalhaDeAcesso {
  const achado = encontrar(s, userId, sid);
  if (!achado) return SEM_ACESSO;
  const { user, sessao } = achado;
  if (!contaDeDemonstracao(user, ambiente())) {
    return { ok: false, error: 'A verificação em duas etapas é obrigatória para a equipe e não pode ser desligada.' };
  }
  const recusa = confirmarPessoa(user, dados, agora);
  if (recusa) return recusa;
  delete user.twoFactor;
  delete sessao.verifiedAt;
  concluirMudanca(s, user, sessao, 'Verificação em duas etapas desligada', agora);
  return { ok: true };
}
