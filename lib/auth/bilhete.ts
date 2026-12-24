// Bilhete entre os dois passos da entrada: diz que a senha conferiu, vale cinco minutos e não abre nada sozinho.
// Só leva o id da tentativa guardada no servidor. A assinatura tem prefixo próprio: um bilhete nunca serve de sessão.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { SEGUNDO_PASSO_VALIDADE_MS } from '@/lib/services/acesso';

function assinar(dado: string, segredo: string): string {
  return createHmac('sha256', segredo).update(`segundo-passo.${dado}`).digest('base64url');
}

export function criarBilhete(id: string, segredo: string, agoraSegundos: number): string {
  const dado = Buffer.from(JSON.stringify({ id, exp: agoraSegundos + SEGUNDO_PASSO_VALIDADE_MS / 1000 })).toString('base64url');
  return `${dado}.${assinar(dado, segredo)}`;
}

/** Id da tentativa, ou null se o bilhete foi alterado ou venceu. */
export function lerBilhete(bilhete: string, segredo: string, agoraSegundos: number): string | null {
  const [dado, assinatura] = bilhete.split('.');
  if (!dado || !assinatura) return null;
  const esperada = Buffer.from(assinar(dado, segredo));
  const recebida = Buffer.from(assinatura);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null;
  const { id, exp } = JSON.parse(Buffer.from(dado, 'base64url').toString('utf8')) as { id: string; exp: number };
  return exp >= agoraSegundos ? id : null;
}
