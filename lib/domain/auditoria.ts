// Conteúdo gravado em registros sensíveis (eventos de pagamento, auditoria): só campos de uma lista.
// Recusa qualquer campo de cartão, segredo ou senha, mesmo aninhado. Item 22.16 do guia.
export const CAMPOS_AUDITORIA_PERMITIDOS = ['id', 'status', 'valor', 'moeda'] as const;

const PROIBIDO = /cart(a|ão|_?numero|_?number)|card|cvv|cvc|security[_-]?code|cod(igo)?[_-]?seguranca|senha|password|passwd|secret|segredo|token|api[_-]?key|authorization|access[_-]?key/i;

export type ConteudoAuditoria = Partial<Record<(typeof CAMPOS_AUDITORIA_PERMITIDOS)[number], string | number | boolean | null>>;

function encontrarProibido(v: unknown, caminho: string): string | null {
  if (v === null || typeof v !== 'object') return null;
  for (const [chave, valor] of Object.entries(v as Record<string, unknown>)) {
    if (PROIBIDO.test(chave)) return `${caminho}${chave}`;
    const achado = encontrarProibido(valor, `${caminho}${chave}.`);
    if (achado) return achado;
  }
  return null;
}

/**
 * Devolve só os campos permitidos. Se houver campo proibido em qualquer nível, recusa o registro inteiro.
 */
export function conteudoAuditoria(
  entrada: Record<string, unknown>,
): { ok: true; conteudo: ConteudoAuditoria } | { ok: false; erro: string } {
  const proibido = encontrarProibido(entrada, '');
  if (proibido) return { ok: false, erro: `Campo não permitido no registro de auditoria: ${proibido}.` };
  const conteudo: ConteudoAuditoria = {};
  for (const campo of CAMPOS_AUDITORIA_PERMITIDOS) {
    const v = entrada[campo];
    if (v === undefined) continue;
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) {
      (conteudo as Record<string, unknown>)[campo] = v;
    }
  }
  return { ok: true, conteudo };
}
