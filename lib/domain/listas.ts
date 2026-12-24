// Filtros e páginas das listas do painel e do estúdio: tudo fica no endereço, para sobreviver a recarregar, voltar e compartilhar.

export type Parametro = string | string[] | undefined;
/** O que está escolhido numa tela, pelo nome do parâmetro. Vazio ou ausente = sem escolha. */
export type Escolhas = Record<string, string | undefined>;

/** Texto digitado num filtro. Parâmetro repetido vale o primeiro. */
export const textoDoFiltro = (v: Parametro): string => ((Array.isArray(v) ? v[0] : v) ?? '').trim().slice(0, 80);

/** Opção escolhida, só se for uma das que a tela oferece. */
export function opcaoDoFiltro<T extends string>(v: Parametro, opcoes: readonly T[]): T | '' {
  const lido = textoDoFiltro(v);
  return opcoes.find((o) => o === lido) ?? '';
}

export const temEscolha = (escolhas: Escolhas): boolean => Object.values(escolhas).some(Boolean);

/** Endereço de uma lista só com o que foi escolhido. A âncora leva à seção, em tela com mais de uma lista. */
export function enderecoDaLista(base: string, escolhas: Escolhas = {}, ancora?: string): string {
  const query = new URLSearchParams(Object.entries(escolhas).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return `${base}${query ? `?${query}` : ''}${ancora ? `#${ancora}` : ''}`;
}

/** "27 lançamentos" ou, com filtro, "3 de 27 lançamentos". */
export function textoDaContagem(total: number, deTotal: number, um: string, varios: string): string {
  return `${total === deTotal ? '' : `${total} de `}${deTotal} ${deTotal === 1 ? um : varios}`;
}

/**
 * Volta da ficha para a lista de onde ela foi aberta. O endereço traz só os filtros: o caminho é sempre o da própria lista,
 * por isso nada que venha nele leva a outro site ou a outra tela.
 */
export function enderecoDeVolta(lista: string, volta: Parametro): string {
  const lido = new URLSearchParams(((Array.isArray(volta) ? volta[0] : volta) ?? '').slice(0, 1000));
  return enderecoDaLista(lista, Object.fromEntries([...lido].filter(([nome]) => /^[a-zA-Z]{1,30}$/.test(nome))));
}

/** O que a linha leva para a ficha, para ela saber voltar. Sem filtro e na primeira página, não leva nada. */
export function comVolta(ficha: string, escolhas: Escolhas): string {
  const volta = enderecoDaLista('', escolhas).slice(1);
  return volta ? `${ficha}${ficha.includes('?') ? '&' : '?'}${new URLSearchParams({ volta })}` : ficha;
}
