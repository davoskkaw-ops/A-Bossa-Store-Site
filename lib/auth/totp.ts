// Código do aplicativo autenticador (TOTP, RFC 6238): SHA-1, seis dígitos, passo de 30 segundos.
// Funções puras: o relógio entra por parâmetro, e quem chama guarda o último passo aceito.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const PASSO_MS = 30_000;
const DIGITOS = 6;
/** Passos vizinhos aceitos, para relógio adiantado ou atrasado. */
const FOLGA = 1;
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function paraBase32(bytes: Uint8Array): string {
  let bits = 0;
  let valor = 0;
  let saida = '';
  for (const b of bytes) {
    valor = (valor << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      saida += ALFABETO[(valor >>> bits) & 31];
    }
    valor &= (1 << bits) - 1;
  }
  return bits > 0 ? saida + ALFABETO[(valor << (5 - bits)) & 31] : saida;
}

export function deBase32(texto: string): Buffer {
  const bytes: number[] = [];
  let bits = 0;
  let valor = 0;
  for (const letra of texto) {
    const n = ALFABETO.indexOf(letra);
    if (n < 0) throw new Error('Segredo fora do formato Base32.');
    valor = (valor << 5) | n;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((valor >>> bits) & 255);
      valor &= (1 << bits) - 1;
    }
  }
  return Buffer.from(bytes);
}

/** Segredo novo, de 20 bytes aleatórios, em Base32. */
export function gerarSegredo(): string {
  return paraBase32(randomBytes(20));
}

export function passoTotp(agoraMs: number): number {
  return Math.floor(agoraMs / PASSO_MS);
}

function codigoDoPasso(chave: Buffer, passo: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(passo));
  const mac = createHmac('sha1', chave).update(contador).digest();
  const inicio = mac[mac.length - 1] & 15;
  const numero = (mac.readUInt32BE(inicio) & 0x7fffffff) % 10 ** DIGITOS;
  return String(numero).padStart(DIGITOS, '0');
}

export function codigoTotp(segredo: string, agoraMs: number): string {
  return codigoDoPasso(deBase32(segredo), passoTotp(agoraMs));
}

export type ConferenciaTotp = { ok: true; passo: number } | { ok: false; repetido: boolean };

/**
 * Confere o código no passo atual e nos vizinhos. `ultimoPasso` é o do último código aceito: ele e os anteriores não
 * valem de novo, mesmo dentro da folga.
 */
export function conferirTotp(segredo: string, codigo: string, agoraMs: number, ultimoPasso = -1): ConferenciaTotp {
  if (!/^\d{6}$/.test(codigo)) return { ok: false, repetido: false };
  const chave = deBase32(segredo);
  const dado = Buffer.from(codigo);
  const atual = passoTotp(agoraMs);
  let repetido = false;
  for (let passo = atual - FOLGA; passo <= atual + FOLGA; passo++) {
    if (!timingSafeEqual(Buffer.from(codigoDoPasso(chave, passo)), dado)) continue;
    if (passo > ultimoPasso) return { ok: true, passo };
    repetido = true;
  }
  return { ok: false, repetido };
}

/** Endereço que o QR Code leva ao aplicativo autenticador. */
export function enderecoOtpauth(email: string, segredo: string): string {
  return `otpauth://totp/Bossa:${encodeURIComponent(email)}?secret=${segredo}&issuer=Bossa`;
}
