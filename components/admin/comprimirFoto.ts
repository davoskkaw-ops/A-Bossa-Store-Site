'use client';

// Compressão da foto no próprio aparelho: reduz o lado maior e a qualidade JPEG até caber em 300 KB.
// A imagem não é enviada em tamanho original. O resultado é uma data URL que vai para o servidor.
import { MAX_FOTO_BYTES, bytesDoDataUrl } from '@/lib/domain/packing';
import { ALFA_TRANSPARENTE, cantosOpacos, MINIMO_TRANSPARENTE, RECORTE_COM_FUNDO, RECORTE_MAX_BYTES } from '@/lib/domain/recorte';

const LADOS_MAXIMOS = [1600, 1280, 1024, 800];
const QUALIDADES = [0.85, 0.75, 0.65, 0.5];

export class FotoNaoLida extends Error {}
export class FotoGrande extends Error {}

function carregar(arquivo: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new FotoNaoLida('Não foi possível ler esta imagem. Tire outra foto.'));
    };
    img.src = url;
  });
}

export interface FotoPronta {
  src: string;
  width: number;
  height: number;
}

/** Retorna data URL JPEG com até 300 KB (ou o limite pedido). Lança FotoNaoLida ou FotoGrande com mensagem para a tela. */
export async function comprimirFoto(arquivo: File, limite = MAX_FOTO_BYTES): Promise<string> {
  return (await prepararFoto(arquivo, limite)).src;
}

/** O mesmo, com as medidas da foto pronta. */
export async function prepararFoto(arquivo: File, limite = MAX_FOTO_BYTES): Promise<FotoPronta> {
  if (!arquivo.type.startsWith('image/')) throw new FotoNaoLida('O arquivo escolhido não é uma imagem.');
  const img = await carregar(arquivo);
  for (const ladoMax of LADOS_MAXIMOS) {
    const escala = Math.min(1, ladoMax / Math.max(img.naturalWidth, img.naturalHeight));
    const largura = Math.max(1, Math.round(img.naturalWidth * escala));
    const altura = Math.max(1, Math.round(img.naturalHeight * escala));
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new FotoNaoLida('Este navegador não consegue preparar a foto.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, largura, altura);
    ctx.drawImage(img, 0, 0, largura, altura);
    for (const qualidade of QUALIDADES) {
      const dataUrl = canvas.toDataURL('image/jpeg', qualidade);
      if (bytesDoDataUrl(dataUrl) <= limite) return { src: dataUrl, width: largura, height: altura };
    }
  }
  throw new FotoGrande('A foto continua grande demais mesmo comprimida. Tire outra captura, mais de perto.');
}

/** Lados tentados para a foto recortada. Abaixo de 600 px a peça perderia nitidez na abertura do computador. */
const LADOS_DO_RECORTE = [1600, 1280, 1024, 900, 800, 700, 600];

function desenhar(img: HTMLImageElement, area: { x: number; y: number; w: number; h: number }, ladoMax: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const escala = Math.min(1, ladoMax / Math.max(area.w, area.h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.w * escala));
  canvas.height = Math.max(1, Math.round(area.h * escala));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new FotoNaoLida('Este navegador não consegue preparar a foto.');
  ctx.drawImage(img, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height);
  return [canvas, ctx];
}

/** Confere a transparência e devolve a área da peça, com um respiro mínimo: sem isso, a peça flutuaria acima da sombra. */
function areaDaPeca(img: HTMLImageElement) {
  const inteira = { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const [{ width, height }, ctx] = desenhar(img, inteira, LADOS_DO_RECORTE[0]);
  const pontos = ctx.getImageData(0, 0, width, height).data;
  const alfa = (x: number, y: number) => pontos[(y * width + x) * 4 + 3];
  let transparentes = 0;
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alfa(x, y) <= ALFA_TRANSPARENTE) {
        transparentes++;
        continue;
      }
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) throw new FotoNaoLida('Esta foto está vazia: não há peça sobre o fundo transparente.');
  if (cantosOpacos(width, height, alfa) || transparentes < width * height * MINIMO_TRANSPARENTE) throw new FotoNaoLida(RECORTE_COM_FUNDO);
  const respiro = Math.ceil(Math.max(x1 - x0, y1 - y0) * 0.01);
  const k = img.naturalWidth / width;
  const x = Math.max(0, x0 - respiro) * k;
  const y = Math.max(0, y0 - respiro) * k;
  return { x, y, w: Math.min(inteira.w, (x1 + 1 + respiro) * k) - x, h: Math.min(inteira.h, (y1 + 1 + respiro) * k) - y };
}

/**
 * Prepara a foto recortada sem perder a transparência: WebP ou, no navegador que não gera WebP (Safari), PNG.
 * Lança FotoNaoLida ou FotoGrande com mensagem para a tela.
 */
export async function prepararRecorte(arquivo: File): Promise<FotoPronta> {
  if (!['image/png', 'image/webp'].includes(arquivo.type)) throw new FotoNaoLida('Envie um arquivo PNG ou WebP, com o fundo transparente.');
  const img = await carregar(arquivo);
  const area = areaDaPeca(img);
  for (const lado of LADOS_DO_RECORTE) {
    const [canvas] = desenhar(img, area, lado);
    const src = canvas.toDataURL('image/webp', 0.9);
    if (bytesDoDataUrl(src) <= RECORTE_MAX_BYTES) return { src, width: canvas.width, height: canvas.height };
  }
  throw new FotoGrande('A foto recortada continua grande demais mesmo reduzida. Envie outra, com menos detalhes.');
}
