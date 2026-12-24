// Ajuste por texto do editor. Lê pedidos simples ("encurte para 10 segundos") e muda o rascunho na tela.
// Não chama serviço externo e nunca salva: a pessoa confere na prévia e grava uma nova versão.
import { CHANNEL_LABEL, LIMITE_LEGENDA, parseCenas } from '@/lib/domain/content';
import { enquadramentoDeSaida, quadrosDaPeca } from '@/lib/domain/enquadramento';
import type { ContentChannel, ContentVersion } from '@/lib/data/types';

export interface Rascunho {
  legenda: string;
  texto: string;
  capa: string;
  duracao: string;
  cenas: string;
  formato: string;
  canais: string[];
  imagem: string;
  /** Só os quadros que a pessoa ajustou. Os outros seguem o recorte padrão. */
  enquadramentos?: ContentVersion['enquadramentos'];
}

const CANAIS: { canal: ContentChannel; termo: RegExp }[] = [
  { canal: 'instagram', termo: /\binstagram\b/ },
  { canal: 'tiktok', termo: /\btik ?tok\b/ },
  { canal: 'google_ads', termo: /\bgoogle( ads)?\b/ },
  { canal: 'meta_ads', termo: /\b(meta|facebook)( ads)?\b/ },
];

const TIRAR = /\b(tire|tirar|remova|remover|retire|retirar|exclua|excluir)\b/;
const INCLUIR = /\b(inclua|incluir|adicione|adicionar|coloque|acrescente)\b/;
const COMECAR = /\b(comece|comecar|abra|inicie)\b/;
const INVERTER = /\b(inverta|inverter)\b/;
const CENTRO = /\b(centraliz\w*|centro|meio)\b/;

/** Palavras que não pedem nada sozinhas. */
const VAZIAS = 'o a os as um uma de do da dos das no na nos nas em ao aos para pra pro por pelo pela com e que tambem favor quero queria gostaria pode poderia voce me por'.split(' ');
/** Palavras que cada ajuste entende. Se sobrar alguma, o trecho não é aplicado: melhor avisar do que adivinhar. */
const DURACAO = 'encurte encurtar reduza reduzir diminua aumente alongue estenda deixe deixar faca mude mudar troque altere passe ajuste coloque duracao dure durar video peca tempo total'.split(' ');
const CENAS = 'tire tirar remova remover retire retirar exclua excluir comece comecar abra inicie primeiro inverta inverter ordem cena cenas video'.split(' ');
const DOS_CANAIS = 'tire tirar remova remover retire retirar exclua excluir inclua incluir adicione adicionar coloque acrescente canal canais peca'.split(' ');
const DA_LEGENDA = 'encurte encurtar reduza reduzir resuma legenda uma primeira frase so 1'.split(' ');
const DO_CENTRO = 'mantenha manter mantendo deixe deixar deixando coloque produto peca foto imagem video quadro enquadramento sempre'.split(' ');

/** "retire o Instagram e o TikTok", "retire as cenas 2 e 3": sem verbo próprio, o item continua o pedido anterior. */
const CONTINUA = /^(?:[ao]s? )?(?:cena|canal|instagram|tik ?tok|google|meta|facebook|\d)/;

const MEDIDA = '(?:s|seg|segundos?)';
/** Corta em vírgula, ponto, "e", "mas" e "depois", e também antes de um verbo de pedido (menos depois de "não"). Vírgula e ponto entre números ficam. */
const CORTE =
  /\s*(?:;|\n|[,.](?!\d)|(?<!\d)[,.])\s*|\s+(?:e|mas|depois)\s+|(?<!\bn[ãa]o)\s+(?=(?:mantenha|mantendo|deixe|deixando|tire|retire|remova|exclua|inclua|adicione|acrescente|coloque|comece|inicie|inverta|encurte|resuma|centralize)\b)/i;

const CAMPOS_LIVRES = {
  legenda: { limite: LIMITE_LEGENDA, feito: 'legenda trocada', nome: 'A legenda' },
  texto: { limite: 500, feito: 'texto na peça trocado', nome: 'O texto na peça' },
  capa: { limite: 80, feito: 'capa trocada', nome: 'A capa' },
} as const;

const NAO_ENTENDI = 'não entendi este trecho';
const EXEMPLOS = 'Tente “encurte para 10 segundos”, “comece pela cena 2”, “retire o TikTok” ou “legenda: novo texto”.';

function semAcento(t: string): string {
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function sobra(t: string, conhecidas: string[]): boolean {
  return t.split(/[^a-z0-9]+/).some((p) => p !== '' && !VAZIAS.includes(p) && !conhecidas.includes(p));
}

type TextoLivre = { campo: keyof typeof CAMPOS_LIVRES; valor: string };

/** Separa o texto que a pessoa quer na peça (depois de "legenda:", "texto na peça:" ou "capa:") dos pedidos. */
function separarTextos(pedido: string): { comandos: string; textos: TextoLivre[] } {
  const inicio =
    /(?:\b(?:troque|mude|altere|use|escreva|coloque|com)\s+)?(?:\b(?:[ao]|nova|novo)\s+)?\b(legenda|texto(?: na pe[çc]a)?|capa)\s*:\s*|\b(?:troque|mude|altere)\s+[ao]\s+(legenda|texto(?: na pe[çc]a)?|capa)\s+(?:para|por)\s+/gi;
  const marcas = [...pedido.matchAll(inicio)];
  const textos: TextoLivre[] = [];
  let comandos = marcas.length ? pedido.slice(0, marcas[0]!.index) : pedido;
  marcas.forEach((m, i) => {
    const resto = pedido.slice(m.index + m[0].length, marcas[i + 1]?.index);
    const aspas = /^["“]([^"”]*)["”]/.exec(resto);
    const campo = semAcento(m[1] ?? m[2] ?? '').split(' ')[0] as TextoLivre['campo'];
    // Entre um texto e o próximo, a vírgula ou o "e" só separam os dois.
    const valor = aspas ? aspas[1]! : marcas[i + 1] ? resto.replace(/\s*(?:[;,]|\s+e)\s*$/i, '') : resto;
    textos.push({ campo, valor: valor.trim() });
    // Depois de um texto entre aspas o pedido pode continuar.
    if (aspas) comandos += `, ${resto.slice(aspas[0].length)}`;
  });
  return { comandos, textos };
}

/** `src` é a foto escolhida: o recorte de partida depende dela. */
export function interpretarAjuste(pedido: string, atual: Rascunho, src?: string): { rascunho: Rascunho; mudancas: string[]; aviso?: string } {
  const r: Rascunho = { ...atual, canais: [...atual.canais] };
  const mudancas: string[] = [];
  const avisos: string[] = [];
  const naoEntendidos: string[] = [];
  const recusar = (trecho: string, motivo: string) => {
    if (motivo === NAO_ENTENDI) naoEntendidos.push(trecho);
    avisos.push(`Não apliquei “${trecho}”: ${motivo}.`);
  };

  const { comandos, textos } = separarTextos(pedido.normalize('NFC').trim());
  const video = r.formato === 'video_vertical';
  // O número da cena é sempre o que a pessoa vê na tela, mesmo depois de tirar ou mover outra no mesmo pedido.
  const cenas = parseCenas(r.cenas).map((texto, i) => ({ numero: i + 1, texto }));
  let acao: 'tirar' | 'incluir' | undefined;
  let falavaDeCena = false;
  let centralizar: string | undefined;

  const trechos = comandos
    .split(CORTE)
    .map((x) => x.replace(/^(?:e|mas|depois)\s+|\s+e$/i, '').trim())
    .filter((x) => x !== '' && x.toLowerCase() !== 'e');

  for (const trecho of trechos) {
    const t = semAcento(trecho);
    if (!sobra(t, [])) continue; // "por favor" e afins

    if (TIRAR.test(t)) acao = 'tirar';
    else if (INCLUIR.test(t)) acao = 'incluir';
    else if (!CONTINUA.test(t)) acao = undefined;

    const tempo = new RegExp(`(?<![\\d,.])(\\d{1,3})\\s*${MEDIDA}\\b`).exec(t.replace(new RegExp(`\\bde \\d{1,3}\\s*${MEDIDA}?(?= para\\b)`), ''));
    const cena: RegExpExecArray | null = /\bcenas?\s*(\d{1,2})\b/.exec(t) ?? (falavaDeCena ? /^(?:a )?(\d{1,2})$/.exec(t) : null);
    const canais = CANAIS.filter((c) => c.termo.test(t));
    falavaDeCena = cena !== null;

    if (tempo) {
      const n = Number(tempo[1]);
      const resto = t.replace(new RegExp(`\\d{1,3}\\s*${MEDIDA}?\\b`, 'g'), ' ');
      if (cena || /\bcenas?\b/.test(t)) recusar(trecho, 'a duração vale para o vídeo inteiro, dividida por igual entre as cenas');
      else if (/\b(encurt|reduz|diminu|aument|along|estend|acrescent|inclu|adicion|tir|retir|remov)\w*\b/.test(t) && !/\b(para|pra|com|de)\s+\d/.test(t))
        recusar(trecho, 'diga a duração final, por exemplo “encurte para 10 segundos”');
      else if (sobra(resto, DURACAO)) recusar(trecho, NAO_ENTENDI);
      else if (!video) recusar(trecho, 'a duração só vale para vídeo vertical');
      else if (n < 3 || n > 180) recusar(trecho, 'a duração vai de 3 a 180 segundos');
      else if (r.duracao === String(n)) recusar(trecho, `o vídeo já tem ${n} segundos`);
      else {
        mudancas.push(`duração de ${r.duracao || 'vazia'} para ${n} segundos`);
        r.duracao = String(n);
      }
      continue;
    }

    if (cena || INVERTER.test(t)) {
      const numero = Number(cena?.[1] ?? 0);
      const posicao = cenas.findIndex((c) => c.numero === numero);
      if (sobra(t.replace(/\d{1,2}/, ''), CENAS)) recusar(trecho, NAO_ENTENDI);
      else if (!video) recusar(trecho, 'só o vídeo vertical tem cenas');
      else if (!cena) {
        cenas.reverse();
        mudancas.push('ordem das cenas invertida');
      } else if (posicao < 0) recusar(trecho, `não existe a cena ${numero}`);
      else if (COMECAR.test(t)) {
        cenas.unshift(...cenas.splice(posicao, 1));
        mudancas.push(`vídeo começa pela antiga cena ${numero}`);
      } else if (acao !== 'tirar') recusar(trecho, NAO_ENTENDI);
      else if (cenas.length === 1) recusar(trecho, 'o vídeo precisa de pelo menos uma cena');
      else {
        cenas.splice(posicao, 1);
        mudancas.push(`cena ${numero} retirada`);
      }
      continue;
    }

    if (canais.length > 0) {
      if (!acao || sobra(canais.reduce((x, c) => x.replace(c.termo, ' '), t), DOS_CANAIS)) {
        recusar(trecho, NAO_ENTENDI);
        continue;
      }
      for (const { canal } of canais) {
        const tem = r.canais.includes(canal);
        const nome = CHANNEL_LABEL[canal];
        if (acao === 'incluir' && !tem) {
          r.canais.push(canal);
          mudancas.push(`${nome} incluído`);
        } else if (acao === 'incluir') recusar(trecho, `${nome} já está na peça`);
        else if (!tem) recusar(trecho, `${nome} não está na peça`);
        else if (r.canais.length === 1) recusar(trecho, 'a peça precisa de pelo menos um canal');
        else {
          r.canais = r.canais.filter((c) => c !== canal);
          mudancas.push(`${nome} retirado`);
        }
      }
      continue;
    }

    if (/\blegenda\b/.test(t) && /\b(encurt|reduz|resum)\w*\b/.test(t) && !sobra(t, DA_LEGENDA)) {
      const frase = /^.+?[.!?](?=\s)/.exec(r.legenda)?.[0];
      if (!frase) recusar(trecho, 'a legenda já tem uma frase só');
      else {
        r.legenda = frase;
        mudancas.push('legenda reduzida à primeira frase');
      }
      continue;
    }

    if (CENTRO.test(t) && !sobra(t.replace(CENTRO, ' '), DO_CENTRO)) {
      centralizar = trecho;
      continue;
    }

    recusar(trecho, NAO_ENTENDI);
  }

  // Só depois dos outros pedidos: incluir ou retirar um canal muda os quadros da peça.
  if (centralizar) {
    const fora = quadrosDaPeca(r.formato, r.canais).filter((q) => {
      const e = r.enquadramentos?.[q] ?? enquadramentoDeSaida(q, src);
      return e.x !== 50 || e.y !== 50;
    });
    if (fora.length === 0) avisos.push(`“${centralizar}” não mudou nada: a peça já está no centro do quadro.`);
    else {
      r.enquadramentos = { ...r.enquadramentos, ...Object.fromEntries(fora.map((q) => [q, { x: 50, y: 50, zoom: r.enquadramentos?.[q]?.zoom ?? 100 }])) };
      mudancas.push('peça no centro do quadro');
    }
  }

  for (const { campo, valor } of textos) {
    const { limite, feito, nome } = CAMPOS_LIVRES[campo];
    if (valor === '') avisos.push(`${nome} não mudou: escreva o texto novo depois dos dois-pontos.`);
    else if (valor.length > limite) avisos.push(`${nome} não mudou: o limite é de ${limite.toLocaleString('pt-BR')} caracteres e o texto tem ${valor.length}.`);
    else {
      r[campo] = valor;
      mudancas.push(feito);
    }
  }

  if (mudancas.length === 0) {
    const nada = avisos.length === naoEntendidos.length;
    return {
      rascunho: atual,
      mudancas,
      aviso: nada ? `Não entendi${naoEntendidos.length ? ` ${naoEntendidos.map((x) => `“${x}”`).join(', ')}` : ' esse pedido'}. ${EXEMPLOS}` : avisos.join(' '),
    };
  }
  if (video) r.cenas = cenas.map((c) => c.texto).join('\n');
  return { rascunho: r, mudancas, ...(avisos.length ? { aviso: avisos.join(' ') } : {}) };
}
