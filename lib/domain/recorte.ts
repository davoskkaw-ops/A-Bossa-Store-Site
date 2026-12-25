// Regras da foto recortada, sem fundo, que a gestão envia para a abertura. Funções puras: o aparelho confere os pixels
// antes de enviar, e o servidor confere de novo pelos bytes (lib/integrations/transparencia.ts).

/** Limite do arquivo: em PNG (Safari), 800 px de altura ainda cabem, contra os 598 px da peça na abertura em 1440 x 900. */
export const RECORTE_MAX_BYTES = 640 * 1024;
/** Maior lado aceito, em pixels. O aparelho reduz para 1600 antes de enviar. */
export const RECORTE_LADO_MAXIMO = 2000;
/** Alfa (0 a 255) até o qual um ponto conta como transparente. */
export const ALFA_TRANSPARENTE = 16;
/** Parte da imagem que precisa ser transparente. */
export const MINIMO_TRANSPARENTE = 0.08;

export const RECORTE_COM_FUNDO = 'Esta foto tem fundo. A abertura só aceita a peça recortada, com fundo transparente.';
export const RECORTE_GRANDE = 'A foto recortada passou do tamanho aceito. Envie um arquivo menor.';

/** Os quatro cantos opacos denunciam um fundo. `alfa` lê a transparência do ponto. */
export function cantosOpacos(width: number, height: number, alfa: (x: number, y: number) => number): boolean {
  return [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]].every(([x, y]) => alfa(x, y) > ALFA_TRANSPARENTE);
}
