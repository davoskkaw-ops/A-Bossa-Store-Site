// Confere no servidor se a foto recortada tem transparência de verdade, sem biblioteca de imagem. Só servidor (node:zlib).
// PNG: abre os pontos e olha os cantos. WebP: confere a camada de transparência do arquivo, sem abrir os pontos.
import { inflateSync } from 'node:zlib';
import { lerImagemEnviada, u32, webpTemAlfa } from '@/lib/domain/imagem';
import { cantosOpacos, RECORTE_COM_FUNDO, RECORTE_GRANDE, RECORTE_LADO_MAXIMO, RECORTE_MAX_BYTES } from '@/lib/domain/recorte';

/** Canais por tipo de cor que pode ter transparência: paleta, cinza com alfa e cor com alfa. */
const CANAIS: Record<number, number> = { 3: 1, 4: 2, 6: 4 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Desfaz os filtros do PNG. Devolve os pontos em linhas, ou null se o arquivo estiver incompleto ou inválido. */
function linhasDoPng(comprimido: Uint8Array, height: number, porLinha: number, porPonto: number): Uint8Array | null {
  const esperado = (porLinha + 1) * height;
  let bruto: Uint8Array;
  try {
    bruto = inflateSync(comprimido, { maxOutputLength: esperado });
  } catch {
    return null;
  }
  if (bruto.length !== esperado) return null;
  const pontos = new Uint8Array(porLinha * height);
  for (let y = 0; y < height; y++) {
    const filtro = bruto[y * (porLinha + 1)];
    if (filtro > 4) return null;
    const linha = y * porLinha;
    for (let x = 0; x < porLinha; x++) {
      const a = x >= porPonto ? pontos[linha + x - porPonto] : 0;
      const b = y > 0 ? pontos[linha + x - porLinha] : 0;
      const c = y > 0 && x >= porPonto ? pontos[linha + x - porLinha - porPonto] : 0;
      const soma = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filtro];
      pontos[linha + x] = bruto[y * (porLinha + 1) + 1 + x] + soma;
    }
  }
  return pontos;
}

function pngTemCantosTransparentes(b: Uint8Array, width: number, height: number): boolean {
  const [bits, cor, entrelacado] = [b[24], b[25], b[28]];
  const canais = CANAIS[cor];
  if (!canais || entrelacado || !(cor === 3 ? [1, 2, 4, 8] : [8, 16]).includes(bits)) return false;
  const partes: Uint8Array[] = [];
  let paleta: Uint8Array | undefined;
  let fim = false;
  for (let i = 8; i + 12 <= b.length && !fim; ) {
    const tamanho = u32(b, i);
    const dados = b.subarray(i + 8, i + 8 + tamanho);
    if (i + 12 + tamanho > b.length) return false;
    const bloco = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (bloco === 'IDAT') partes.push(dados);
    if (bloco === 'tRNS') paleta = dados;
    fim = bloco === 'IEND';
    i += 12 + tamanho;
  }
  if (!fim || (cor === 3 && !paleta)) return false;
  const porLinha = Math.ceil((width * canais * bits) / 8);
  const pontos = linhasDoPng(Buffer.concat(partes), height, porLinha, Math.max(1, (canais * bits) / 8));
  if (!pontos) return false;
  const alfa = (x: number, y: number) => {
    if (cor !== 3) return pontos[y * porLinha + ((x * canais + canais - 1) * bits) / 8];
    const indice = (pontos[y * porLinha + ((x * bits) >> 3)] >> (8 - bits - ((x * bits) % 8))) & ((1 << bits) - 1);
    return paleta?.[indice] ?? 255;
  };
  return !cantosOpacos(width, height, alfa);
}

export type RecorteConferido = { ok: true; width: number; height: number } | { ok: false; erro: string };

/** Confere o arquivo enviado: tamanho, tipo real e transparência. */
export function conferirRecorte(dataUrl: string): RecorteConferido {
  // Quatro letras do texto valem três bytes: o tamanho é conferido antes de abrir o arquivo.
  if (dataUrl.length > Math.ceil(RECORTE_MAX_BYTES / 3) * 4 + 30) return { ok: false, erro: RECORTE_GRANDE };
  const lida = lerImagemEnviada(dataUrl);
  if (!lida) return { ok: false, erro: RECORTE_COM_FUNDO };
  const { tipo, width, height, bytes } = lida;
  if (Math.max(width, height) > RECORTE_LADO_MAXIMO) return { ok: false, erro: RECORTE_GRANDE };
  const semFundo = tipo === 'image/png' ? pngTemCantosTransparentes(bytes, width, height) : tipo === 'image/webp' && webpTemAlfa(bytes);
  return semFundo ? { ok: true, width, height } : { ok: false, erro: RECORTE_COM_FUNDO };
}
