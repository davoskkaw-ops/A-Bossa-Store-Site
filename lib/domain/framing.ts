// Enquadramento de fotos e posição de coordenadas do look (HOM-13, HOM-27 e 22.10). Funções puras, sem DOM.
// Coordenadas de imagem e de palco ficam entre 0 e 1 (topo e esquerda valem 0).
import type { Enquadramento, PosicaoFoto } from '@/lib/data/types';

export const ENQUADRAMENTO_PADRAO: Enquadramento = { scale: 1, offsetX: 0, offsetY: 0 };

export const POSICAO_FOTO_PADRAO: PosicaoFoto = { desktop: { x: 50, y: 50 }, mobile: { x: 50, y: 50 } };

/** Escala de 1 a 3 e deslocamento de -0,5 a 0,5, como em salvarLook. */
export function enquadramentoValido(e: Enquadramento): boolean {
  return (
    [e.scale, e.offsetX, e.offsetY].every(Number.isFinite) &&
    e.scale >= 1 &&
    e.scale <= 3 &&
    Math.abs(e.offsetX) <= 0.5 &&
    Math.abs(e.offsetY) <= 0.5
  );
}

/** Ponto da imagem (0 a 1) depois do enquadramento. O centro da foto continua no centro. */
export function pontoNoPalco(p: { x: number; y: number }, e: Enquadramento = ENQUADRAMENTO_PADRAO): { x: number; y: number } {
  return { x: 0.5 + (p.x - 0.5) * e.scale + e.offsetX, y: 0.5 + (p.y - 0.5) * e.scale + e.offsetY };
}

/** Inverso de pontoNoPalco: converte um toque no palco na coordenada da imagem original. */
export function pontoNaImagem(p: { x: number; y: number }, e: Enquadramento = ENQUADRAMENTO_PADRAO): { x: number; y: number } {
  return { x: (p.x - 0.5 - e.offsetX) / e.scale + 0.5, y: (p.y - 0.5 - e.offsetY) / e.scale + 0.5 };
}

/** Coordenada de marcador dentro da imagem original (0 a 1). */
export function pontoDentroDaImagem(p: { x: number; y: number }): boolean {
  return [p.x, p.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
}

/** Enquadramento que vale para a tela: a versão do celular, quando existe, ou a do computador. */
export function enquadramentoDaTela(look: { frame?: Enquadramento; frameMobile?: Enquadramento }, celular: boolean): Enquadramento {
  return (celular && look.frameMobile ? look.frameMobile : look.frame) ?? ENQUADRAMENTO_PADRAO;
}

/** Estilo CSS que aplica o enquadramento a uma imagem (transform com origem no centro). */
export function transformDoEnquadramento(e: Enquadramento): string {
  return `translate(${e.offsetX * 100}%, ${e.offsetY * 100}%) scale(${e.scale})`;
}

/** Posição da foto por tela, em percentual de 0 a 100. */
export function posicaoFotoValida(p: PosicaoFoto): boolean {
  return [p.desktop.x, p.desktop.y, p.mobile.x, p.mobile.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100);
}

/** Ajuste da peça na abertura: -1 a 1 para os lados, 0 a 1 para subir e para descer. O CSS transforma em medida. */
function ajusteDaTela(p: { x: number; y: number }) {
  const fracao = (v: number) => (Math.min(100, Math.max(0, v)) - 50) / 50;
  const y = fracao(p.y);
  return { x: fracao(p.x), sobe: Math.max(0, -y), desce: Math.max(0, y) };
}

/**
 * Variáveis de CSS com o recorte da peça em cada tela, lidas por .momento e .sombra em home.module.css.
 * 50 não desloca nada. Os limites do deslocamento ficam no CSS: a peça continua no eixo e BOSSA, legível.
 */
export function varsDoRecorte(p: PosicaoFoto): Record<string, number> {
  const amplo = ajusteDaTela(p.desktop);
  const estreito = ajusteDaTela(p.mobile);
  return {
    '--x-amplo': amplo.x,
    '--sobe-amplo': amplo.sobe,
    '--desce-amplo': amplo.desce,
    '--x-estreito': estreito.x,
    '--sobe-estreito': estreito.sobe,
    '--desce-estreito': estreito.desce,
  };
}

/** Posição da foto de um momento; sem valor salvo, vale o centro. */
export function posicaoFotoDe(p: PosicaoFoto | undefined): PosicaoFoto {
  return p ?? POSICAO_FOTO_PADRAO;
}
