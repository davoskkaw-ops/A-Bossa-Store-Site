// Busca das listas do painel: palavras em qualquer ordem, sem acento nem maiúsculas.
import { normalizeText } from './catalog';

/**
 * Verdadeiro quando o texto tem todas as palavras procuradas ("camisa marfim" acha "Camisa de linho, Marfim").
 * Uma letra sozinha é um tamanho, por isso só vale como palavra inteira. Busca vazia vale para tudo.
 */
export function contemPalavras(texto: string, busca: string): boolean {
  const alvo = normalizeText(texto);
  const inteiras = new Set(alvo.split(/[^a-z0-9]+/));
  return normalizeText(busca)
    .split(/[\s,]+/)
    .filter(Boolean)
    .every((palavra) => (palavra.length === 1 ? inteiras.has(palavra) : alvo.includes(palavra)));
}
