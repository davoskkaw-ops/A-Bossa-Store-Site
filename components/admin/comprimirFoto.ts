'use client';

// Compressão da foto no próprio aparelho: reduz o lado maior e a qualidade JPEG até caber em 300 KB.
// A imagem não é enviada em tamanho original. O resultado é uma data URL que vai para o servidor.
import { MAX_FOTO_BYTES, bytesDoDataUrl } from '@/lib/domain/packing';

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

/** Retorna data URL JPEG com até 300 KB (ou o limite pedido). Lança FotoNaoLida ou FotoGrande com mensagem para a tela. */
export async function comprimirFoto(arquivo: File, limite = MAX_FOTO_BYTES): Promise<string> {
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
      if (bytesDoDataUrl(dataUrl) <= limite) return dataUrl;
    }
  }
  throw new FotoGrande('A foto continua grande demais mesmo comprimida. Tire outra captura, mais de perto.');
}
