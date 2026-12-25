const FILA = '/admin/expedicao';

/**
 * Endereço de volta do registro para a fila, com a página e os filtros de onde a pessoa saiu. Vem no endereço da página,
 * então só vale o da própria fila: qualquer outro caminho, ou outro site, vira o começo dela.
 */
export function voltaDaExpedicao(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith(FILA)) return FILA;
  const url = new URL(raw, 'http://loja.interna');
  return url.pathname === FILA ? url.pathname + url.search : FILA;
}
