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

/** Valor de object-position para uma tela, por exemplo "50% 30%". */
export function objectPositionCss(p: { x: number; y: number }): string {
  const limite = (v: number) => Math.min(100, Math.max(0, v));
  return `${limite(p.x)}% ${limite(p.y)}%`;
}

/** Posição da foto de um momento; sem valor salvo, vale o centro. */
export function posicaoFotoDe(p: PosicaoFoto | undefined): PosicaoFoto {
  return p ?? POSICAO_FOTO_PADRAO;
}
