// Validações de formulário usadas no cadastro, checkout e painel.

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Tamanho máximo de um endereço de e-mail. */
const EMAIL_MAX = 254;

/**
 * Um @ só, sem espaço nem sinal de lista ou aspas; cada parte do domínio tem letras, números e hífen no meio (assim não há
 * ponto sobrando nem dobrado) e a última tem duas letras ou mais.
 */
const FORMATO_DE_EMAIL = /^[^\s@<>()[\]\\,;:"]+@(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+\p{L}{2,}$/u;

/** Regra única de formato: cadastro, entrada, checkout, atendimento e aviso de reposição. */
export function isValidEmail(email: string): boolean {
  const e = normalizeEmail(email);
  return e.length <= EMAIL_MAX && FORMATO_DE_EMAIL.test(e);
}

/** Verifica os dígitos verificadores do CPF. Aceita com ou sem pontuação. */
export function isValidCpf(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(digits[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(digits[9]) && calc(10) === Number(digits[10]);
}

export function normalizeCep(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function isValidCep(raw: string): boolean {
  return /^\d{8}$/.test(normalizeCep(raw));
}

export interface PasswordCheck {
  ok: boolean;
  message?: string;
}

/** Senha com 8 caracteres ou mais, com letra e número. */
export function checkPasswordPolicy(password: string): PasswordCheck {
  if (password.length < 8) return { ok: false, message: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { ok: false, message: 'Use letras e números na senha.' };
  }
  return { ok: true };
}

/** `vazio` é a frase para o campo em branco: a padrão só concorda com rótulos no masculino. */
export function requireText(value: string | null | undefined, label: string, max = 200, vazio = `${label} é obrigatório.`): string | null {
  const v = (value ?? '').trim();
  if (!v) return vazio;
  if (v.length > max) return `${label} tem no máximo ${max} caracteres.`;
  return null;
}
