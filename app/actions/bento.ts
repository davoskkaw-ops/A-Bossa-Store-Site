'use server';

// Bento: respostas do assistente. A entrada é só texto. O login vem da sessão no servidor, nunca do navegador.
// Respostas sobre preço, prazo ou estoque consultam a loja quando possível; se não der, o Bento diz que não confirmou.
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { replyFor, type BentoReply } from '@/lib/domain/bento';
import { filterCatalog, availableCount, normalizeText } from '@/lib/domain/catalog';
import { formatBRL } from '@/lib/domain/money';
import { quoteShipping } from '@/lib/domain/shipping';

const MAX_MESSAGE = 500;
const CEP_RE = /\b(\d{5})-?(\d{3})\b/;

export async function bentoReply(message: string): Promise<BentoReply> {
  const text = typeof message === 'string' ? message.trim().slice(0, MAX_MESSAGE) : '';
  if (!text) {
    return { intent: 'desconhecido', text: 'Escreva uma pergunta e eu ajudo.', expression: 'neutro', actions: [], needsStoreData: false };
  }
  const user = await getSessionUser();
  const base = replyFor(text, { isLoggedIn: !!user });

  if (base.intent === 'entrega') {
    const match = CEP_RE.exec(text);
    if (!match) return base;
    const cep = `${match[1]}${match[2]}`;
    const settings = await read((s) => s.settings);
    const quote = quoteShipping(cep, 0, settings);
    if (quote.status === 'ok') {
      return {
        ...base,
        text: `Para este CEP: ${quote.label}, a partir de ${formatBRL(quote.priceCents)}. O valor final aparece na sacola. ${quote.days}.`,
        needsStoreData: false,
      };
    }
    return { ...base, text: quote.message, needsStoreData: false };
  }

  if (base.intent === 'produto') {
    const alvo = normalizeText(text);
    const matches = await read((s) => {
      // Quando a pergunta traz o nome inteiro de uma peça, a resposta fica só com ela.
      const nomeadas = s.products
        .filter((p) => p.status === 'publicado' && alvo.includes(normalizeText(p.name)))
        .sort((x, y) => y.name.length - x.name.length);
      const exatas = nomeadas.filter((p, i) => !nomeadas.slice(0, i).some((maior) => normalizeText(maior.name).includes(normalizeText(p.name))));
      return (exatas.length > 0 ? exatas : filterCatalog(s.products, { query: text }))
        .slice(0, 3)
        .map((p) => ({ name: p.name, slug: p.slug, priceCents: p.priceCents, available: availableCount(p) }));
    });
    if (matches.length === 0) {
      return {
        ...base,
        text: 'Não consegui confirmar isso agora. Fale com a equipe para conferir preço e estoque.',
        actions: [{ label: 'Fale conosco', href: '/ajuda#contato' }],
        needsStoreData: false,
      };
    }
    const list = matches
      .map((m) => `${m.name} (${formatBRL(m.priceCents)}, ${m.available > 0 ? 'com estoque' : 'esgotado no momento'})`)
      .join('; ');
    return {
      ...base,
      text: `Encontrei: ${list}. Confirme tamanho e cor na página da peça.`,
      actions: matches.map((m) => ({ label: m.name, href: `/produto/${m.slug}` })),
      needsStoreData: false,
    };
  }

  return base;
}
