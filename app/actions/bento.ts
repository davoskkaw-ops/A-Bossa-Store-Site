'use server';

// Bento: respostas do assistente. A entrada é só texto. O login vem da sessão no servidor, nunca do navegador.
// Respostas sobre preço, prazo ou estoque consultam a loja quando possível; se não der, o Bento diz que não confirmou.
import { getSessionUser } from '@/lib/auth/session';
import { read } from '@/lib/data/repository';
import { replyFor, type BentoReply } from '@/lib/domain/bento';
import { citaPeca, responderSobrePecas } from '@/lib/domain/bento-produto';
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

  // "Tem blusa?" e "polo" não trazem palavra de regra nenhuma: quem diz que é pergunta de peça é o catálogo.
  const semAssunto = base.intent === 'desconhecido' || base.intent === 'saudacao';
  if (base.intent === 'produto' || semAssunto) {
    const resposta = await read((s) => (semAssunto && !citaPeca(s.products, text) ? null : responderSobrePecas(s.products, text)));
    return resposta ? { intent: 'produto', expression: 'neutro', ...resposta, needsStoreData: false } : base;
  }

  return base;
}
