// Códigos de recuperação da verificação em duas etapas: dez, de uso único. Só o hash fica guardado.
import { randomBytes } from 'node:crypto';
import { hashPassword, verifyPassword } from './password';
import { paraBase32 } from './totp';

export const TOTAL_CODIGOS_RECUPERACAO = 10;
const TAMANHO = 10;

/** Aceita minúsculas, espaços e hífen. Zero e um não existem nos códigos: quem os digita leu O e I. */
export function normalizarCodigoRecuperacao(texto: string): string {
  return texto.toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/[^A-Z2-7]/g, '');
}

/** `codigos` aparece uma vez para a pessoa; `hashes` é o que se guarda. */
export function gerarCodigosRecuperacao(): { codigos: string[]; hashes: string[] } {
  const puros = Array.from({ length: TOTAL_CODIGOS_RECUPERACAO }, () => paraBase32(randomBytes(7)).slice(0, TAMANHO));
  return { codigos: puros.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`), hashes: puros.map(hashPassword) };
}

/** Posição do código digitado entre os hashes guardados, ou -1. Quem chama retira o hash usado. */
export function conferirCodigoRecuperacao(texto: string, hashes: readonly string[]): number {
  const codigo = normalizarCodigoRecuperacao(texto);
  return codigo.length === TAMANHO ? hashes.findIndex((h) => verifyPassword(codigo, h)) : -1;
}
