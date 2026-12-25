// Girar o aparelho muda a largura da janela e, com ela, a altura da abertura, da faixa e do look: a mesma rolagem em
// pixels passa a apontar para outro trecho da página. Estas contas guardam o que a pessoa via (a seção e a posição da
// janela dentro dela) e dizem para onde rolar depois do giro. Sem DOM: servem ao componente e aos testes.

/** Uma seção na janela: distância do topo da janela até o topo da seção, e a altura dela, em pixels. */
export interface Caixa {
  topo: number;
  altura: number;
}

/** O que a pessoa via: qual seção e que fração da altura dela já tinha passado pelo encosto (ver `marcar`). */
export interface Marca {
  indice: number;
  fracao: number;
}

/** Pixels da seção dentro da área útil (entre a base do cabeçalho e a base da janela). */
function aVista(caixa: Caixa, topoUtil: number, baseUtil: number): number {
  return Math.max(0, Math.min(caixa.topo + caixa.altura, baseUtil) - Math.max(caixa.topo, topoUtil));
}

/**
 * Seção que a pessoa está vendo: a primeira, de cima para baixo, que mostra ao menos metade de si ou enche metade da
 * área útil (num tablet em pé a faixa e o look cabem juntos: vale a que está no alto). Sem nenhuma assim, a que mais
 * aparece. A `preferida` (o look com o painel aberto) vence as outras enquanto tiver qualquer parte na tela.
 * null = nenhuma delas aparece.
 */
export function secaoEmVista(caixas: readonly (Caixa | null)[], topoUtil: number, baseUtil: number, preferida?: number): number | null {
  const visivel = caixas.map((c) => (c && c.altura > 0 ? aVista(c, topoUtil, baseUtil) : 0));
  if (preferida !== undefined && (visivel[preferida] ?? 0) > 0) return preferida;
  const metadeDaTela = (baseUtil - topoUtil) / 2;
  const principal = visivel.findIndex((v, i) => v > 0 && (v >= metadeDaTela || v >= (caixas[i]?.altura ?? 0) / 2));
  if (principal >= 0) return principal;
  let melhor: number | null = null;
  visivel.forEach((v, i) => {
    if (v > 0 && (melhor === null || v > visivel[melhor])) melhor = i;
  });
  return melhor;
}

/**
 * Posição da janela dentro da seção, em fração da altura dela: 0 = a seção está encostada no alto; 0,5 = metade dela
 * já passou; negativa = ela começa mais abaixo na tela. O `encosto` é onde a página para ao ir até a seção: a base do
 * cabeçalho ou, no look em celular pequeno, um pouco acima dela.
 */
export function marcar(caixa: Caixa, encosto: number): number {
  return caixa.altura > 0 ? (encosto - caixa.topo) / caixa.altura : 0;
}

/** Rolagem da página que devolve a seção, já com a medida nova, à posição guardada. Nunca negativa. */
export function rolagemPara(caixa: Caixa, fracao: number, encosto: number, rolagemAtual: number): number {
  return Math.max(0, Math.round(rolagemAtual + caixa.topo - encosto + fracao * caixa.altura));
}
