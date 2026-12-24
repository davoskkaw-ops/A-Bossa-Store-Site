// Ajuste por texto do editor. Lê pedidos simples ("encurte para 10 segundos") e muda o rascunho na tela.
// Não chama serviço externo e nunca salva: a pessoa confere na prévia e grava uma nova versão.
import { CHANNEL_LABEL, LIMITE_LEGENDA, parseCenas } from '@/lib/domain/content';
import type { ContentChannel } from '@/lib/data/types';

export interface Rascunho {
  legenda: string;
  texto: string;
  capa: string;
  duracao: string;
  cenas: string;
  formato: string;
  canais: string[];
  imagem: string;
}

const CANAIS: { canal: ContentChannel; termo: RegExp }[] = [
  { canal: 'instagram', termo: /\binstagram\b/ },
  { canal: 'tiktok', termo: /\btik ?tok\b/ },
  { canal: 'google_ads', termo: /\bgoogle\b/ },
  { canal: 'meta_ads', termo: /\b(meta|facebook)\b/ },
];

const TIRAR = /\b(tire|tirar|remova|remover|retire|retirar|exclua)\b/;
const INCLUIR = /\b(inclua|incluir|adicione|adicionar|coloque|acrescente)\b/;

function semAcento(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function interpretarAjuste(pedido: string, atual: Rascunho): { rascunho: Rascunho; mudancas: string[]; aviso?: string } {
  const original = pedido.trim();
  const r: Rascunho = { ...atual, canais: [...atual.canais] };
  const mudancas: string[] = [];

  // Texto livre depois de "legenda:", "texto na peça:" ou "capa:". O conteúdo não é lido como comando.
  const livre = /\b(legenda|texto(?: na peça)?|capa)\s*(?::|para\b)\s*["“]?(.+?)["”]?$/i.exec(original);
  if (livre && livre[1] && livre[2]) {
    const campo = livre[1].toLowerCase();
    const valor = livre[2].trim();
    if (campo === 'legenda') r.legenda = valor.slice(0, LIMITE_LEGENDA);
    else if (campo === 'capa') r.capa = valor.slice(0, 80);
    else r.texto = valor.slice(0, 500);
    mudancas.push(campo === 'legenda' ? 'legenda trocada' : campo === 'capa' ? 'capa trocada' : 'texto na peça trocado');
    return { rascunho: r, mudancas };
  }

  const t = semAcento(original);

  const segundos = /\b(\d{1,3})\s*(?:s|seg|segundos?)\b/.exec(t);
  if (segundos) {
    const n = Number(segundos[1]);
    if (r.formato !== 'video_vertical') return { rascunho: atual, mudancas: [], aviso: 'Duração só vale para vídeo vertical.' };
    if (n < 3 || n > 180) return { rascunho: atual, mudancas: [], aviso: 'A duração vai de 3 a 180 segundos.' };
    r.duracao = String(n);
    mudancas.push(`duração de ${atual.duracao || 'vazia'} para ${n} segundos`);
  }

  if (r.formato === 'video_vertical') {
    const cenas = parseCenas(r.cenas);
    const numero = Number(/\bcena\s*(\d{1,2})\b/.exec(t)?.[1] ?? 0);
    if (numero && !cenas[numero - 1]) return { rascunho: atual, mudancas: [], aviso: `Não existe a cena ${numero}.` };
    if (numero && TIRAR.test(t)) {
      if (cenas.length === 1) return { rascunho: atual, mudancas: [], aviso: 'O vídeo precisa de pelo menos uma cena.' };
      cenas.splice(numero - 1, 1);
      mudancas.push(`cena ${numero} retirada`);
    } else if (numero && /\b(comece|comecar|abra|inicie|primeiro)\b/.test(t)) {
      cenas.unshift(...cenas.splice(numero - 1, 1));
      mudancas.push(`vídeo começa pela antiga cena ${numero}`);
    } else if (/\b(inverta|inverter)\b/.test(t)) {
      cenas.reverse();
      mudancas.push('ordem das cenas invertida');
    }
    r.cenas = cenas.join('\n');
  }

  const incluir = INCLUIR.test(t);
  const tirar = TIRAR.test(t);
  if (incluir !== tirar) {
    for (const { canal, termo } of CANAIS) {
      if (!termo.test(t)) continue;
      const tem = r.canais.includes(canal);
      if (incluir && !tem) {
        r.canais.push(canal);
        mudancas.push(`${CHANNEL_LABEL[canal]} incluído`);
      } else if (tirar && tem) {
        if (r.canais.length === 1) return { rascunho: atual, mudancas: [], aviso: 'A peça precisa de pelo menos um canal.' };
        r.canais = r.canais.filter((c) => c !== canal);
        mudancas.push(`${CHANNEL_LABEL[canal]} retirado`);
      }
    }
  }

  if (/\b(encurte|encurtar|reduza|resuma)\b.*\blegenda\b/.test(t)) {
    const frase = /^.+?[.!?](?=\s)/.exec(r.legenda)?.[0];
    if (!frase) return { rascunho: atual, mudancas: [], aviso: 'A legenda já tem uma frase só.' };
    r.legenda = frase;
    mudancas.push('legenda reduzida à primeira frase');
  }

  if (mudancas.length === 0) {
    return {
      rascunho: atual,
      mudancas,
      aviso: 'Não entendi esse pedido. Tente “encurte para 10 segundos”, “comece pela cena 2”, “retire o TikTok” ou “legenda: novo texto”.',
    };
  }
  return { rascunho: r, mudancas };
}
