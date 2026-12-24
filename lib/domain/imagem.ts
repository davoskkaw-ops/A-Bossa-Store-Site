// Leitura do cabeçalho de uma imagem enviada pelo painel: tipo real e medidas, pelos bytes, e não pelo que o envio declara.
// Funções puras, sem DOM e sem biblioteca: servem ao servidor e ao navegador.

export type TipoDeImagem = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ImagemLida {
  tipo: TipoDeImagem;
  width: number;
  height: number;
}

const texto = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
const u16 = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32le = (b: Uint8Array, i: number) => (u24le(b, i) | (b[i + 3] << 24)) >>> 0;
export const u32 = (b: Uint8Array, i: number) => ((u16(b, i) << 16) | u16(b, i + 2)) >>> 0;

/** Bytes de uma imagem em data URL, com o tipo que ela declara. Fora do formato aceito, null. */
export function bytesDaImagem(dataUrl: string): { declarado: string; bytes: Uint8Array } | null {
  const partes = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!partes) return null;
  try {
    return { declarado: partes[1], bytes: Uint8Array.from(atob(partes[2]), (c) => c.charCodeAt(0)) };
  } catch {
    return null;
  }
}

function lerPng(b: Uint8Array): ImagemLida | null {
  if (b.length < 33 || u32(b, 0) !== 0x89504e47 || u32(b, 4) !== 0x0d0a1a0a || texto(b, 12, 4) !== 'IHDR') return null;
  return { tipo: 'image/png', width: u32(b, 16), height: u32(b, 20) };
}

/** As medidas do JPEG ficam no marcador SOF, depois de blocos de tamanho variável. */
function lerJpeg(b: Uint8Array): ImagemLida | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marca = b[i + 1];
    if (marca === 0xff) {
      i += 1;
      continue;
    }
    if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) {
      return { tipo: 'image/jpeg', width: u16(b, i + 7), height: u16(b, i + 5) };
    }
    i += 2 + u16(b, i + 2);
  }
  return null;
}

/** Blocos do WebP. Arquivo cortado no meio, ou sem imagem dentro, dá null. */
function lerWebp(b: Uint8Array): (ImagemLida & { alfa: boolean }) | null {
  if (b.length < 20 || texto(b, 0, 4) !== 'RIFF' || texto(b, 8, 4) !== 'WEBP' || u32le(b, 4) + 8 > b.length) return null;
  let medidas: { width: number; height: number } | undefined;
  let tela: { width: number; height: number } | undefined;
  let declaraAlfa = false;
  let camadaAlfa = false;
  for (let i = 12; i + 8 <= b.length; ) {
    const bloco = texto(b, i, 4);
    const tamanho = u32le(b, i + 4);
    const d = i + 8;
    if (d + tamanho > b.length) return null;
    if (bloco === 'VP8X' && tamanho >= 10) {
      declaraAlfa = (b[d] & 0x10) !== 0;
      tela = { width: u24le(b, d + 4) + 1, height: u24le(b, d + 7) + 1 };
    } else if (bloco === 'ALPH') {
      camadaAlfa = declaraAlfa;
    } else if (bloco === 'VP8L' && tamanho >= 5 && b[d] === 0x2f) {
      const v = u32le(b, d + 1);
      medidas = { width: (v & 0x3fff) + 1, height: ((v >>> 14) & 0x3fff) + 1 };
      camadaAlfa = ((v >>> 28) & 1) === 1;
    } else if (bloco === 'VP8 ' && tamanho >= 10) {
      medidas = { width: (b[d + 6] | (b[d + 7] << 8)) & 0x3fff, height: (b[d + 8] | (b[d + 9] << 8)) & 0x3fff };
    }
    i = d + tamanho + (tamanho % 2);
  }
  return medidas ? { tipo: 'image/webp', ...(tela ?? medidas), alfa: camadaAlfa } : null;
}

/** Tipo e medidas reais. O que não for JPEG, PNG ou WebP legível dá null. */
export function lerImagem(b: Uint8Array): ImagemLida | null {
  const lida = lerPng(b) ?? lerJpeg(b) ?? lerWebp(b);
  return lida && lida.width > 0 && lida.height > 0 ? { tipo: lida.tipo, width: lida.width, height: lida.height } : null;
}

/** O WebP traz mesmo a camada de transparência. */
export const webpTemAlfa = (b: Uint8Array): boolean => lerWebp(b)?.alfa === true;

/** Imagem enviada pelo painel, aceita só quando o conteúdo é do tipo que ela declara. */
export function lerImagemEnviada(dataUrl: string): (ImagemLida & { bytes: Uint8Array }) | null {
  const envio = bytesDaImagem(dataUrl);
  const lida = envio && lerImagem(envio.bytes);
  return lida && lida.tipo === envio.declarado ? { ...lida, bytes: envio.bytes } : null;
}
