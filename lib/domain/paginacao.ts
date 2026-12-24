export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  paginas: number;
}

/** Recorta uma lista já filtrada. Página inválida ou fora do intervalo cai na mais próxima que existe. */
export function paginar<T>(lista: readonly T[], pagina: number | undefined, porPagina: number): Pagina<T> {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const pedida = Number.isFinite(pagina) ? Math.floor(pagina as number) : 1;
  const atual = Math.min(Math.max(1, pedida), paginas);
  return { itens: lista.slice((atual - 1) * porPagina, atual * porPagina), total: lista.length, pagina: atual, paginas };
}
