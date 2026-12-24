// Textos dos e-mails que a gestão edita: assunto, saudação, abertura e fechamento de cada modelo, com os marcadores que
// cada um aceita. O resto da mensagem (código, avisos de segurança, número, resumo, valores e moldura) é fixo.
import type { ModeloDeEmail, StoreState, TextoDeEmail } from '@/lib/data/types';
import { erroDoTexto, listaPorExtenso, type Erros, type Leitura } from './textos';

export type Marcador =
  | 'nome'
  | 'numero_do_pedido'
  | 'total'
  | 'codigo_de_rastreio'
  | 'valor_devolvido'
  | 'validade_do_codigo'
  | 'protocolo'
  | 'tipo'
  | 'peca'
  | 'opcao'
  | 'valor_a_devolver';

export const O_QUE_ENTRA: Record<Marcador, string> = {
  nome: 'primeiro nome do cliente',
  numero_do_pedido: 'número do pedido',
  total: 'valor total do pedido',
  codigo_de_rastreio: 'código de rastreio',
  valor_devolvido: 'valor devolvido',
  validade_do_codigo: 'tempo de validade do código',
  protocolo: 'número do protocolo',
  tipo: 'troca ou devolução, com maiúscula no começo da frase',
  peca: 'nome da peça',
  opcao: 'cor, tamanho ou volume pedido',
  valor_a_devolver: 'valor a devolver, só na devolução; na troca, a linha em que ele está não aparece',
};

export interface EmailEditavel {
  rotulo: string;
  padrao: TextoDeEmail;
  marcadores: readonly Marcador[];
  /** Marcador que precisa ficar no assunto. */
  noAssunto?: Marcador;
  /** O que a loja escreve sozinha, para a gestão saber o que não edita. */
  fixo: string;
  /** Onde o fechamento aparece, quando não é perto do fim. */
  dicaDoFechamento?: string;
}

const DO_PEDIDO = ['nome', 'numero_do_pedido', 'total'] as const;
const RESUMO = 'O número do pedido, as peças, os valores e o botão são fixos.';
const DO_PROTOCOLO = ['nome', 'numero_do_pedido', 'protocolo', 'tipo', 'peca', 'valor_a_devolver'] as const;
const RESPOSTA = 'O protocolo, a resposta da equipe, os dados da peça e o botão são fixos.';
const CODIGO = 'O código, a frase para não compartilhar e o aviso de segurança são fixos.';

export const EMAILS_EDITAVEIS: Record<ModeloDeEmail, EmailEditavel> = {
  cadastro: {
    rotulo: 'Código do cadastro',
    padrao: { assunto: 'Confirme seu e-mail', saudacao: 'Confirme seu e-mail', abertura: 'Para concluir seu cadastro na Bossa, digite este código no site.', fechamento: '' },
    marcadores: ['validade_do_codigo'],
    fixo: CODIGO,
  },
  recuperacao: {
    rotulo: 'Nova senha',
    padrao: { assunto: 'Crie uma nova senha', saudacao: 'Crie uma nova senha', abertura: 'Para criar uma nova senha na Bossa, digite este código no site.', fechamento: '' },
    marcadores: ['validade_do_codigo'],
    fixo: CODIGO,
  },
  recebido: {
    rotulo: 'Pedido recebido',
    padrao: { assunto: 'Recebemos o pedido {numero_do_pedido}', saudacao: 'Recebemos seu pedido', abertura: 'Assim que o pagamento for confirmado, vamos separar suas peças.', fechamento: '' },
    marcadores: DO_PEDIDO,
    noAssunto: 'numero_do_pedido',
    fixo: RESUMO,
  },
  pagamento: {
    rotulo: 'Pagamento confirmado',
    padrao: { assunto: 'Pagamento do pedido {numero_do_pedido} confirmado', saudacao: 'Pagamento confirmado', abertura: 'Recebemos o pagamento do pedido {numero_do_pedido}. Agora vamos separar suas peças.', fechamento: '' },
    marcadores: DO_PEDIDO,
    noAssunto: 'numero_do_pedido',
    fixo: `${RESUMO} Quando o pagamento precisa de conferência, a abertura é automática e avisa isso.`,
  },
  envio: {
    rotulo: 'Envio',
    padrao: { assunto: 'Pedido {numero_do_pedido} enviado', saudacao: 'Seu pedido foi enviado', abertura: 'As peças do pedido {numero_do_pedido} estão a caminho.', fechamento: '' },
    marcadores: [...DO_PEDIDO, 'codigo_de_rastreio'],
    noAssunto: 'numero_do_pedido',
    fixo: 'O código de rastreio, as peças, o endereço e o botão são fixos. No pedido enviado em volumes, assunto, saudação e abertura são automáticos e dizem qual é o volume.',
  },
  retirada: {
    rotulo: 'Disponível para retirada',
    padrao: { assunto: 'Pedido {numero_do_pedido} disponível para retirada', saudacao: 'Pronto para retirada', abertura: 'Suas peças estão separadas e esperando por você.', fechamento: '' },
    marcadores: DO_PEDIDO,
    noAssunto: 'numero_do_pedido',
    fixo: 'O número do pedido, as peças e o botão são fixos. As instruções de retirada vêm de Configurações, Geral.',
  },
  entrega: {
    rotulo: 'Entrega',
    padrao: { assunto: 'Pedido {numero_do_pedido} entregue', saudacao: 'Seu pedido foi entregue', abertura: 'Esperamos que você goste de cada peça.', fechamento: 'Se precisar trocar ou devolver uma peça, abra o pedido na sua conta.' },
    marcadores: DO_PEDIDO,
    noAssunto: 'numero_do_pedido',
    fixo: 'O número do pedido, as peças e o botão são fixos. No pedido retirado, assunto, saudação e abertura são automáticos e falam em retirada.',
  },
  devolucao: {
    rotulo: 'Devolução',
    padrao: {
      assunto: 'Devolução de valor do pedido {numero_do_pedido}',
      saudacao: 'Devolução registrada',
      abertura: 'Registramos a devolução de um valor do pedido {numero_do_pedido}, pela mesma forma de pagamento da compra.',
      fechamento: 'A data em que o valor aparece depende do banco ou da operadora do cartão.',
    },
    marcadores: [...DO_PEDIDO, 'valor_devolvido'],
    noAssunto: 'numero_do_pedido',
    fixo: 'O valor devolvido, o total do pedido e o botão são fixos.',
  },
  'protocolo-aprovado': {
    rotulo: 'Troca ou devolução aprovada',
    padrao: {
      assunto: '{tipo} aprovada: protocolo {protocolo}',
      saudacao: '{tipo} aprovada',
      abertura: 'Seu pedido de {tipo} de uma peça do pedido {numero_do_pedido} foi aprovado.',
      fechamento: 'Antes de enviar a peça, fale com o atendimento para combinar os próximos passos.',
    },
    marcadores: DO_PROTOCOLO,
    noAssunto: 'protocolo',
    fixo: 'O protocolo, os dados da peça, o valor a devolver e o botão são fixos.',
    dicaDoFechamento: 'Opcional. Aparece logo abaixo do protocolo. Quando a equipe escreve uma orientação ao aprovar, ela entra no lugar desta frase.',
  },
  'protocolo-recusado': {
    rotulo: 'Troca ou devolução recusada',
    padrao: {
      assunto: '{tipo} recusada: protocolo {protocolo}',
      saudacao: '{tipo} recusada',
      abertura: 'Seu pedido de {tipo} de uma peça do pedido {numero_do_pedido} não foi aceito.',
      fechamento: '',
    },
    marcadores: DO_PROTOCOLO,
    noAssunto: 'protocolo',
    fixo: RESPOSTA,
  },
  'protocolo-concluido': {
    rotulo: 'Troca ou devolução concluída',
    padrao: {
      assunto: '{tipo} concluída: protocolo {protocolo}',
      saudacao: '{tipo} concluída',
      abertura: 'A {tipo} da peça do pedido {numero_do_pedido} foi concluída.',
      fechamento: '',
    },
    marcadores: DO_PROTOCOLO,
    noAssunto: 'protocolo',
    fixo: RESPOSTA,
  },
  reposicao: {
    rotulo: 'Sua peça voltou',
    padrao: {
      assunto: 'Sua peça voltou: {peca}',
      saudacao: 'Sua peça voltou',
      abertura: 'A opção que você pediu está disponível de novo na Bossa.',
      fechamento: 'Este aviso não reserva a peça: a disponibilidade é confirmada na compra.',
    },
    marcadores: ['peca', 'opcao'],
    noAssunto: 'peca',
    fixo: 'A peça, a opção, o preço, o botão e a frase que explica por que a pessoa recebeu a mensagem são fixos.',
  },
};

export const LIMITES_DO_EMAIL = { assunto: 120, saudacao: 80, abertura: 600, fechamento: 300 } as const;
const NOMES: Record<keyof TextoDeEmail, string> = { assunto: 'o assunto', saudacao: 'a saudação', abertura: 'a abertura', fechamento: 'o fechamento' };
const CAMPOS = Object.keys(NOMES) as (keyof TextoDeEmail)[];
const MARCADOR = /\{([^{}]*)\}/g;

export const entreChaves = (m: string) => `{${m}}`;

export function ehModeloDeEmail(chave: string): chave is ModeloDeEmail {
  return Object.prototype.hasOwnProperty.call(EMAILS_EDITAVEIS, chave);
}

export type TextosDeEmail = Partial<Record<ModeloDeEmail, TextoDeEmail>>;

/** Textos publicados. Modelo sem publicação fica de fora e usa o padrão. */
export function textosDeEmail(state: Pick<StoreState, 'textos'>): TextosDeEmail {
  return Object.fromEntries(Object.entries(state.textos?.emails ?? {}).flatMap(([m, v]) => (v.publicado ? [[m, v.publicado]] : [])));
}

/** Troca os marcadores de uma vez só: um valor que contenha chaves não vira outro marcador. */
export function preencher(texto: string, valores: Partial<Record<Marcador, string>>): string {
  return texto.replace(MARCADOR, (inteiro, m: string) => valores[m as Marcador] ?? inteiro);
}

/** Só a devolução tem este valor: na troca, some a linha inteira em que ele está. */
const SO_NA_DEVOLUCAO = entreChaves('valor_a_devolver');

export function semLinhaDoValor(texto: string): string {
  return texto.split('\n').filter((l) => !l.includes(SO_NA_DEVOLUCAO)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function erroDaLinhaDoValor(campo: keyof TextoDeEmail, texto: string): string | undefined {
  if (!texto.includes(SO_NA_DEVOLUCAO)) return undefined;
  if (campo === 'assunto' || campo === 'saudacao') return `Use ${SO_NA_DEVOLUCAO} só na abertura ou no fechamento: na troca, a linha com ele não aparece.`;
  return campo === 'abertura' && !semLinhaDoValor(texto) ? `Escreva também outra linha, sem ${SO_NA_DEVOLUCAO}: na troca, a linha com ele não aparece.` : undefined;
}

function erroDosMarcadores(texto: string, m: EmailEditavel): string | undefined {
  const fora = [...texto.matchAll(MARCADOR)].map((x) => x[1]).filter((x) => !m.marcadores.includes(x as Marcador));
  if (fora.length > 0) return `Este e-mail não aceita ${listaPorExtenso([...new Set(fora)].map(entreChaves))}. Use só os marcadores da lista.`;
  return /[{}]/.test(texto.replace(MARCADOR, '')) ? 'Use chaves só em volta de um marcador da lista.' : undefined;
}

export function lerTextoDeEmail(chave: ModeloDeEmail, bruto: unknown): Leitura<TextoDeEmail> {
  const b = (bruto && typeof bruto === 'object' ? bruto : {}) as Record<string, unknown>;
  const modelo = EMAILS_EDITAVEIS[chave];
  const valor: TextoDeEmail = { assunto: '', saudacao: '', abertura: '', fechamento: '' };
  const erros: Erros = {};
  for (const campo of CAMPOS) {
    const v = typeof b[campo] === 'string' ? (b[campo] as string) : '';
    // Assunto e saudação são de uma linha. Abertura e fechamento mantêm as quebras de quem escreveu.
    const texto = campo === 'assunto' || campo === 'saudacao' ? v.replace(/\s+/g, ' ').trim() : v.replace(/\r\n/g, '\n').trim();
    const erro = erroDoTexto(texto, NOMES[campo], LIMITES_DO_EMAIL[campo], campo !== 'fechamento') ?? erroDosMarcadores(texto, modelo) ?? erroDaLinhaDoValor(campo, texto);
    if (erro) erros[campo] = erro;
    valor[campo] = texto;
  }
  const { noAssunto } = modelo;
  if (noAssunto && !erros.assunto && !valor.assunto.includes(entreChaves(noAssunto))) erros.assunto = `O assunto precisa ter ${entreChaves(noAssunto)}, para o cliente reconhecer a mensagem.`;
  return Object.keys(erros).length > 0 ? { erros } : { valor };
}

export function mudancasDeEmail(a: TextoDeEmail, b: TextoDeEmail): string[] {
  const nomes = { assunto: 'assunto', saudacao: 'saudação', abertura: 'abertura', fechamento: 'fechamento' };
  return CAMPOS.filter((c) => a[c] !== b[c]).map((c) => nomes[c]);
}
