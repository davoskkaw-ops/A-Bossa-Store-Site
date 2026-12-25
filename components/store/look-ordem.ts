// Ordem dos blocos do painel "Neste look" no HTML: a mesma em que aparecem na tela, para o Tab e o leitor de tela
// seguirem o que se vê. Sem DOM: serve ao componente e aos testes.

/**
 * Junta as linhas das peças e o bloco da ação (total, botão e aviso) em uma lista só. `depoisDe` é o índice da linha
 * em que o bloco se apoia, quando o painel abre ao lado da foto; null = por último, preso à base do painel.
 * Com uma chave em cada bloco, o React muda o nó de lugar em vez de recriá-lo e devolve o foco a quem o tinha.
 */
export function ordemDoPainel<T>(linhas: readonly T[], acao: T, depoisDe: number | null): T[] {
  if (depoisDe === null) return [...linhas, acao];
  return [...linhas.slice(0, depoisDe + 1), acao, ...linhas.slice(depoisDe + 1)];
}
