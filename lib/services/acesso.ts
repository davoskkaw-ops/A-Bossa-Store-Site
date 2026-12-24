// Verificação em duas etapas das contas internas: ligar, trocar de aparelho, códigos de recuperação, desligar e o
// segundo passo da entrada.
// Recebe o estado e o relógio; quem chama faz a escrita e confere a sessão. Segredo e código nunca vão para a auditoria.
import { randomUUID } from 'node:crypto';
import { conferirCodigoRecuperacao, gerarCodigosRecuperacao } from '@/lib/auth/codigos-recuperacao';
import { verifyPassword } from '@/lib/auth/password';
import { conferirTotp, gerarSegredo } from '@/lib/auth/totp';
import { DEV_ACCOUNTS } from '@/lib/data/seed';
import { contasDemoHabilitadas } from '@/lib/data/store';
import type { AuditEntry, Role, SessionRecord, StoreState, TwoFactor, UserAccount } from '@/lib/data/types';
import type { SegundoFator } from '@/lib/domain/segundo-fator';
import { isAccountActive, isInternalAccount, revokeAllSessions, sessoesVigentes } from '@/lib/domain/sessions';
import { falha, ok, type Resultado } from './fulfillment';
import { alertarAcesso } from './limite-de-acesso';

/** Tempo para ler a chave no aplicativo e confirmar. Depois disso, a tela mostra outra. */
const CADASTRO_VALIDADE_MS = 30 * 60 * 1000;
/** Tempo entre a senha e o código. */
export const SEGUNDO_PASSO_VALIDADE_MS = 5 * 60 * 1000;
/** Códigos errados que encerram a tentativa: a pessoa recomeça pela senha. */
const SEGUNDO_PASSO_TENTATIVAS = 5;

export type FalhaDeAcesso = {
  ok: false;
  error: string;
  campo?: 'senha' | 'codigo';
  /** Senha ou código errado, e não um campo vazio: conta como tentativa malsucedida. */
  tentativaErrada?: boolean;
};

const SEM_ACESSO: FalhaDeAcesso = { ok: false, error: 'Entre de novo para mudar a verificação em duas etapas.' };

/** Contas de demonstração da prévia: os dados voltam ao início a cada partida, e um segredo guardado se perderia. */
export function contaDeDemonstracao(user: Pick<UserAccount, 'id' | 'email'>, env: { BOSSA_CONTAS_DEMO?: string }): boolean {
  return contasDemoHabilitadas(env) && DEV_ACCOUNTS.some((a) => a.id === user.id && a.email === user.email);
}

function ambiente(): { BOSSA_CONTAS_DEMO?: string } {
  return { BOSSA_CONTAS_DEMO: process.env.BOSSA_CONTAS_DEMO };
}

/** O que falta a uma sessão interna: 'ligar' a verificação da conta, ou 'entrar' de novo passando pelo código. */
export type PendenciaDeAcesso = 'ligar' | 'entrar';

/**
 * A verificação é obrigatória para a equipe: sem ela, a sessão não vale nas áreas internas. Null = nada pendente.
 * Só as contas de demonstração entram com a senha apenas, enquanto não ligarem a verificação por vontade própria.
 */
export function pendenciaDeAcesso(user: UserAccount, sessao: Pick<SessionRecord, 'verifiedAt'>): PendenciaDeAcesso | null {
  if (!isInternalAccount(user.roles)) return null;
  if (user.twoFactor) return sessao.verifiedAt ? null : 'entrar';
  return contaDeDemonstracao(user, ambiente()) ? null : 'ligar';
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
  if (!conferido.ok) return { ok: false, error: 'Código incorreto. Confira se o aplicativo leu esta chave.', campo: 'codigo', tentativaErrada: true };
  const troca = !!user.twoFactor;
  const { codigos, hashes } = gerarCodigosRecuperacao();
  user.twoFactor = { secret: cadastro.secret, enabledAt: agora.toISOString(), lastStep: conferido.passo, recoveryHashes: hashes };
  sessao.verifiedAt = agora.toISOString();
  concluirMudanca(s, user, sessao, troca ? 'Aplicativo autenticador trocado' : 'Verificação em duas etapas ligada', agora);
  return { ok: true, codigos };
}

/** Encerra as sessões da conta, menos a de `exceto`, e a entrada que ainda espera o código. Devolve quantas sessões caíram. */
export function encerrarAcessos(s: StoreState, userId: string, agora: Date, exceto?: string): number {
  s.pendingEntries = (s.pendingEntries ?? []).filter((e) => e.userId !== userId);
  return revokeAllSessions(s.sessions, userId, agora.toISOString(), exceto);
}

/** Encerra as outras sessões da conta e registra. A sessão que fez a mudança continua. */
function concluirMudanca(s: StoreState, user: UserAccount, sessao: SessionRecord, oQue: string, agora: Date): void {
  delete sessao.twoFactorSetup;
  const encerradas = encerrarAcessos(s, user.id, agora, sessao.id);
  auditar(s, 'conta', user.name, `${oQue}.${encerradas > 0 ? ' As outras sessões da conta foram encerradas.' : ''}`, agora);
}

/** Confere o segundo fator e o consome: o código do aplicativo não vale de novo, e o de recuperação sai da lista. */
export function usarSegundoFator(f: TwoFactor, fator: SegundoFator, agora: Date): { ok: true; recuperacao: boolean } | FalhaDeAcesso {
  if (fator.recuperacao !== undefined) {
    if (!fator.recuperacao.trim()) return { ok: false, error: 'Digite um dos códigos de recuperação.', campo: 'codigo' };
    const i = conferirCodigoRecuperacao(fator.recuperacao, f.recoveryHashes);
    if (i < 0) return { ok: false, error: 'Código de recuperação incorreto ou já usado.', campo: 'codigo', tentativaErrada: true };
    f.recoveryHashes.splice(i, 1);
    return { ok: true, recuperacao: true };
  }
  const codigo = fator.codigo ?? '';
  if (!/^\d{6}$/.test(codigo)) return { ok: false, error: 'Digite os seis números do código.', campo: 'codigo' };
  const conferido = conferirTotp(f.secret, codigo, agora.getTime(), f.lastStep);
  if (!conferido.ok) {
    const error = conferido.repetido ? 'Este código já foi usado. Espere o próximo aparecer no aplicativo.' : 'Código incorreto.';
    return { ok: false, error, campo: 'codigo', tentativaErrada: true };
  }
  f.lastStep = conferido.passo;
  return { ok: true, recuperacao: false };
}

/** Senha antes do código: um erro de senha não gasta o código. */
function confirmarPessoa(user: UserAccount, dados: SegundoFator & { senha: string }, agora: Date): FalhaDeAcesso | null {
  if (!user.twoFactor) return SEM_ACESSO;
  if (!dados.senha) return { ok: false, error: 'Informe sua senha.', campo: 'senha' };
  if (!verifyPassword(dados.senha, user.passwordHash)) return { ok: false, error: 'Senha incorreta.', campo: 'senha', tentativaErrada: true };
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

/** Hash que nenhuma senha satisfaz. */
const SEM_CONTA = `scrypt$${'A'.repeat(22)}$${'A'.repeat(86)}`;

/**
 * Primeiro passo da entrada. A resposta não revela se o e-mail existe: a mensagem é uma só e, sem conta, o cálculo da
 * senha é feito do mesmo jeito, para o tempo também não revelar.
 */
export function conferirSenha(s: StoreState, email: string, senha: string): { ok: true; userId: string } | FalhaDeAcesso {
  const user = s.users.find((u) => u.email === email);
  if (!verifyPassword(senha, user?.passwordHash ?? SEM_CONTA) || !user) {
    return { ok: false, error: 'E-mail ou senha incorretos.', tentativaErrada: true };
  }
  if (!isAccountActive(user)) return { ok: false, error: 'Esta conta está desativada. Fale com a Bossa para reativá-la.' };
  return { ok: true, userId: user.id };
}

/** Guarda a entrada que espera o código. Só depois de a senha conferir. Devolve o id que vai no bilhete. */
export function abrirSegundoPasso(s: StoreState, userId: string, agora: Date): string {
  const id = randomUUID();
  s.pendingEntries = [
    ...(s.pendingEntries ?? []).filter((e) => Date.parse(e.expiresAt) > agora.getTime()),
    { id, userId, expiresAt: new Date(agora.getTime() + SEGUNDO_PASSO_VALIDADE_MS).toISOString(), attempts: 0 },
  ];
  return id;
}

export function segundoPassoAberto(s: StoreState, id: string, agora: Date): boolean {
  return (s.pendingEntries ?? []).some((e) => e.id === id && Date.parse(e.expiresAt) > agora.getTime());
}

/** E-mail da conta que está no segundo passo. Null quando a entrada venceu ou não existe: aí não há o que contar. */
export function emailDoSegundoPasso(s: StoreState, id: string, agora: Date): string | null {
  if (!segundoPassoAberto(s, id, agora)) return null;
  const entrada = (s.pendingEntries ?? []).find((e) => e.id === id);
  return s.users.find((u) => u.id === entrada?.userId)?.email ?? null;
}

export type FimDoSegundoPasso = { ok: true; user: UserAccount } | (FalhaDeAcesso & { encerrada?: 'tempo' | 'tentativas' });

/** Confere o código da entrada. Acerto e quinto erro encerram a tentativa: ela não vale outra vez. */
export function concluirSegundoPasso(s: StoreState, id: string, fator: SegundoFator, agora: Date): FimDoSegundoPasso {
  const entrada = (s.pendingEntries ?? []).find((e) => e.id === id);
  const user = s.users.find((u) => u.id === entrada?.userId);
  const encerrar = () => {
    s.pendingEntries = (s.pendingEntries ?? []).filter((e) => e.id !== id);
  };
  if (!entrada || !segundoPassoAberto(s, id, agora) || !user?.twoFactor || !isAccountActive(user)) {
    encerrar();
    return { ok: false, error: 'O tempo para digitar o código acabou.', encerrada: 'tempo' };
  }
  const conferido = usarSegundoFator(user.twoFactor, fator, agora);
  if (conferido.ok) {
    encerrar();
    if (conferido.recuperacao) {
      auditar(s, 'conta', user.name, `Entrada com um código de recuperação. Restam ${user.twoFactor.recoveryHashes.length}.`, agora);
    }
    return { ok: true, user };
  }
  if (!conferido.tentativaErrada) return conferido;
  entrada.attempts += 1;
  const restam = SEGUNDO_PASSO_TENTATIVAS - entrada.attempts;
  if (restam <= 0) {
    encerrar();
    return { ...conferido, encerrada: 'tentativas' };
  }
  return { ...conferido, error: `${conferido.error} ${restam === 1 ? 'Resta 1 tentativa.' : `Restam ${restam} tentativas.`}` };
}

export interface ContaDaEquipe {
  id: string;
  nome: string;
  email: string;
  papeis: Role[];
  ativa: boolean;
  verificacao: boolean;
  /** Conta de demonstração sem a verificação: entra só com a senha. */
  soSenha: boolean;
  sessoesAbertas: number;
  ultimoAcesso?: string;
}

/** Contas internas para a gestão, sem nada do que prova quem a pessoa é. */
export function equipe(s: StoreState, agora: Date): ContaDaEquipe[] {
  return s.users
    .filter((u) => isInternalAccount(u.roles))
    .map((u) => ({
      id: u.id,
      nome: u.name,
      email: u.email,
      papeis: u.roles.filter((r) => r !== 'cliente'),
      ativa: isAccountActive(u),
      verificacao: !!u.twoFactor,
      soSenha: !u.twoFactor && contaDeDemonstracao(u, ambiente()),
      sessoesAbertas: sessoesVigentes(s.sessions, u, agora).length,
      ultimoAcesso: s.sessions.filter((x) => x.userId === u.id).map((x) => x.createdAt).sort().at(-1),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

type Gestor = { id: string; name: string };
const NAO_E_DA_EQUIPE = 'Esta conta não é da equipe. Atualize a página.';


export function encerrarSessoesDaConta(s: StoreState, gestor: Gestor, userId: string, agora: Date): Resultado {
  const user = s.users.find((u) => u.id === userId);
  if (!user || !isInternalAccount(user.roles)) return falha(NAO_E_DA_EQUIPE);
  const abertas = sessoesVigentes(s.sessions, user, agora).length;
  if (abertas === 0) return falha(`${user.name} não tem sessões abertas.`);
  encerrarAcessos(s, userId, agora);
  alertarAcesso(s, gestor.name, `Sessões de ${user.name} (${user.email}) encerradas pela gestão.`, agora);
  return ok(abertas === 1 ? `1 sessão de ${user.name} encerrada.` : `${abertas} sessões de ${user.name} encerradas.`);
}

/** Para quem perdeu o aparelho e os códigos: apaga a verificação e as sessões. A pessoa cadastra o aplicativo de novo. */
export function redefinirVerificacao(s: StoreState, gestor: Gestor, userId: string, agora: Date): Resultado {
  const user = s.users.find((u) => u.id === userId);
  if (!user || !isInternalAccount(user.roles)) return falha(NAO_E_DA_EQUIPE);
  if (user.id === gestor.id) return falha('Para a sua própria conta, use Trocar o aplicativo autenticador.');
  if (!user.twoFactor) return falha(`${user.name} não tem a verificação em duas etapas ligada.`);
  delete user.twoFactor;
  encerrarAcessos(s, userId, agora);
  alertarAcesso(s, gestor.name, `Verificação em duas etapas de ${user.name} (${user.email}) redefinida pela gestão.`, agora);
  return ok(
    contaDeDemonstracao(user, ambiente())
      ? `Verificação de ${user.name} redefinida. Esta conta de demonstração volta a entrar só com a senha.`
      : `Verificação de ${user.name} redefinida. Na próxima entrada, a pessoa cadastra o aplicativo de novo.`,
  );
}
