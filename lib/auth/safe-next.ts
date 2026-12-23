// Só aceita caminhos internos para evitar redirecionamento para outro site.
export function safeNext(next: FormDataEntryValue | string | null): string {
  const value = typeof next === 'string' ? next : '';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/conta';
  return value;
}
