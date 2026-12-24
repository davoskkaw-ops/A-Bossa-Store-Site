/** Endereço pedido nas áreas internas, posto pelo middleware.ts: um layout não sabe em que página está. */
export const CABECALHO_DO_ENDERECO = 'x-bossa-endereco';

// Só aceita caminhos internos para evitar redirecionamento para outro site.
export function safeNext(next: FormDataEntryValue | string | null): string {
  const value = typeof next === 'string' ? next : '';
  // O navegador ignora tabulação e quebra de linha dentro do endereço: "/<tab>/fora.com" viraria "//fora.com".
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\') || /[\u0000-\u001f]/.test(value)) return '/conta';
  return value;
}
