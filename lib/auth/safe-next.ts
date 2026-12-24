/** Endereço pedido nas áreas internas, posto pelo middleware.ts: um layout não sabe em que página está. */
export const CABECALHO_DO_ENDERECO = 'x-bossa-endereco';

// Base de mentira só para resolver o caminho como o navegador resolve. O domínio ".invalid" nunca existe.
const BASE = 'http://loja.invalid';

// Só aceita caminhos internos para evitar redirecionamento para outro site.
export function safeNext(next: FormDataEntryValue | string | null): string {
  const value = typeof next === 'string' ? next : '';
  // O navegador ignora tabulação e quebra de linha dentro do endereço: "/<tab>/fora.com" viraria "//fora.com".
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\') || /[\u0000-\u001f]/.test(value)) return '/conta';
  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return '/conta';
  }
  // O navegador resolve "/..//fora.com" e "/./\fora.com" para "//fora.com", que ele lê como outro site.
  // Confere o endereço já resolvido e devolve esse mesmo, para o que foi conferido ser o que é usado.
  if (url.origin !== BASE || url.pathname.startsWith('//')) return '/conta';
  return url.pathname + url.search + url.hash;
}
