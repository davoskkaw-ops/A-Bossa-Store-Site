// Código de verificação do cadastro por e-mail. Funções puras: quem chama lê e grava o estado.
// Não importa nada de servidor, para que a normalização também rode no navegador.
import type { EmailVerificationRecord } from '@/lib/data/types';

export const CODIGO_TAMANHO = 6;
/** Validade do código: 10 minutos a partir da emissão. */
export const CODIGO_VALIDADE_MS = 10 * 60 * 1000;
/** Intervalo mínimo entre envios para o mesmo e-mail (reenvio e novo cadastro). */
export const REENVIO_INTERVALO_MS = 60 * 1000;
/** Tentativas erradas por código. Ao esgotar, o código deixa de valer. */
export const CODIGO_MAX_TENTATIVAS = 5;
/** Janela em que as tentativas erradas somam por e-mail, nos códigos emitidos dentro dela. */
export const JANELA_TENTATIVAS_MS = 60 * 60 * 1000;
/** Soma de tentativas erradas, por e-mail, na janela, a partir da qual um novo código é recusado. */
export const LIMITE_TENTATIVAS_POR_EMAIL = CODIGO_MAX_TENTATIVAS;

/** Gera um código de seis dígitos com zeros à esquerda. Em produção, o gerador é crypto.randomInt. */
export function gerarCodigo(randomInt: (max: number) => number): string {
  return String(randomInt(10 ** CODIGO_TAMANHO)).padStart(CODIGO_TAMANHO, '0');
}

/** Aceita colagem com espaços, hífens ou outros caracteres: mantém só os dígitos. */
export function normalizarCodigo(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function codigoTemFormato(codigo: string): boolean {
  return codigo.length === CODIGO_TAMANHO && /^\d+$/.test(codigo);
}

export function calcularExpiracao(emitidoEmIso: string): string {
  return new Date(Date.parse(emitidoEmIso) + CODIGO_VALIDADE_MS).toISOString();
}

/** Segundos que faltam para liberar um novo envio para o e-mail. Zero quando já pode. */
export function segundosParaReenvio(registros: EmailVerificationRecord[], email: string, agoraIso: string): number {
  let ultimoEnvio = 0;
  for (const r of registros) {
    if (r.email === email) ultimoEnvio = Math.max(ultimoEnvio, Date.parse(r.createdAt));
  }
  if (!ultimoEnvio) return 0;
  const falta = REENVIO_INTERVALO_MS - (Date.parse(agoraIso) - ultimoEnvio);
  return falta > 0 ? Math.ceil(falta / 1000) : 0;
}

/**
 * Soma as tentativas erradas do e-mail nos códigos emitidos na última hora. Um reenvio não zera a conta:
 * cada código novo herda a soma dos anteriores dentro da janela.
 */
export function tentativasRecentes(registros: EmailVerificationRecord[], email: string, agoraIso: string): number {
  const inicio = Date.parse(agoraIso) - JANELA_TENTATIVAS_MS;
  let total = 0;
  for (const r of registros) {
    if (r.email === email && Date.parse(r.createdAt) >= inicio) total += r.attempts;
  }
  return total;
}

/**
 * Segundos até o e-mail poder pedir outro código depois do limite de erros. Zero quando está abaixo do limite.
 * O pedido volta a ser aceito quando os códigos mais antigos saem da janela e a soma dos demais fica abaixo dele.
 */
export function segundosPeloLimite(registros: EmailVerificationRecord[], email: string, agoraIso: string): number {
  const agora = Date.parse(agoraIso);
  let soma = tentativasRecentes(registros, email, agoraIso);
  if (soma < LIMITE_TENTATIVAS_POR_EMAIL) return 0;
  const recentes = registros
    .filter((r) => r.email === email && Date.parse(r.createdAt) >= agora - JANELA_TENTATIVAS_MS)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  let saida = agora;
  for (const r of recentes) {
    if (soma < LIMITE_TENTATIVAS_POR_EMAIL) break;
    soma -= r.attempts;
    saida = Date.parse(r.createdAt) + JANELA_TENTATIVAS_MS;
  }
  // No instante exato da saída o código ainda conta: por isso o milissegundo a mais. O intervalo entre envios
  // também vale aqui, para a hora informada não terminar em outra recusa.
  return Math.max(Math.ceil((saida + 1 - agora) / 1000), segundosParaReenvio(registros, email, agoraIso));
}

const HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit' });

/** Hora do Recife depois da espera, no minuto cheio seguinte: nela, o pedido já é aceito. */
export function horaDepoisDe(agoraIso: string, segundos: number): string {
  const minuto = 60 * 1000;
  return HORA.format(Math.ceil((Date.parse(agoraIso) + segundos * 1000) / minuto) * minuto);
}

export function quandoPedirCodigo(agoraIso: string, segundos: number): string {
  return `Você pode pedir um novo código a partir das ${horaDepoisDe(agoraIso, segundos)}.`;
}

/** Cópia do registro sem a senha guardada. O original não muda. */
export function removerSenha(registro: EmailVerificationRecord): EmailVerificationRecord {
  const copia = { ...registro };
  delete copia.passwordHash;
  return copia;
}

/**
 * Marca como usados os códigos ainda válidos do e-mail, e tira deles a senha guardada.
 * Um novo código ou uma correção substitui os anteriores, então a senha deixa de ficar no registro.
 */
export function encerrarCodigosAtivos(
  registros: EmailVerificationRecord[],
  email: string,
  agoraIso: string,
): EmailVerificationRecord[] {
  return registros.map((r) => (r.email === email && !r.usedAt ? { ...removerSenha(r), usedAt: agoraIso } : r));
}

export type MotivoFalhaCodigo = 'nao_encontrado' | 'usado' | 'expirado' | 'esgotado' | 'incorreto';

export type ResultadoCodigo =
  | { ok: true; registro: EmailVerificationRecord }
  | { ok: false; motivo: MotivoFalhaCodigo; registro?: EmailVerificationRecord; tentativasRestantes?: number };

/**
 * Confere um código digitado. `confere` compara o código com o hash guardado; quem chama fornece a função.
 * Ordem das verificações: existe, não foi usado, não expirou, não esgotou tentativas, código certo.
 * Acerto marca usedAt. Erro soma uma tentativa; a quinta tentativa errada esgota o código.
 */
export function conferirCodigo(
  registro: EmailVerificationRecord | undefined,
  codigo: string,
  agoraIso: string,
  confere: (codigo: string, codeHash: string) => boolean,
): ResultadoCodigo {
  if (!registro) return { ok: false, motivo: 'nao_encontrado' };
  if (registro.usedAt) return { ok: false, motivo: 'usado', registro };
  if (Date.parse(agoraIso) >= Date.parse(registro.expiresAt)) return { ok: false, motivo: 'expirado', registro };
  if (registro.attempts >= CODIGO_MAX_TENTATIVAS) return { ok: false, motivo: 'esgotado', registro };
  if (codigoTemFormato(codigo) && confere(codigo, registro.codeHash)) {
    return { ok: true, registro: { ...registro, usedAt: agoraIso } };
  }
  const atualizado: EmailVerificationRecord = { ...registro, attempts: registro.attempts + 1 };
  if (atualizado.attempts >= CODIGO_MAX_TENTATIVAS) return { ok: false, motivo: 'esgotado', registro: atualizado };
  return {
    ok: false,
    motivo: 'incorreto',
    registro: atualizado,
    tentativasRestantes: CODIGO_MAX_TENTATIVAS - atualizado.attempts,
  };
}
