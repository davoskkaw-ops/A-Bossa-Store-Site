// Regras dos textos e links que a gestão edita em Configurações. Funções puras: o servidor lê e confere aqui tudo o que
// recebe, e a loja monta aqui os endereços e a resposta sobre pagamento.
import type { LinksDaLoja, MeioDePagamento, PerguntaFrequente, PoliticasEAjuda, TextosDoAviso } from '@/lib/data/types';
import { PERGUNTA_DE_PAGAMENTO, POLITICAS_PADRAO, type PolicySlug } from './textos-padrao';
import { isValidEmail, normalizeEmail } from './validation';

export type Erros = Record<string, string>;
export type Leitura<T> = { valor: T } | { erros: Erros };

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const umaLinha = (v: unknown): string => texto(v).replace(/\s+/g, ' ').trim();
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const milhar = (n: number) => n.toLocaleString('pt-BR');

/** Confere um texto simples: obrigatório, sem marcação e dentro do limite. */
export function erroDoTexto(valor: string, nome: string, max: number, obrigatorio = true): string | undefined {
  if (!valor) return obrigatorio ? `Escreva ${nome}.` : undefined;
  if (/[<>]/.test(valor)) return 'Use texto simples, sem os sinais < e >.';
  if (valor.length > max) return `Use até ${milhar(max)} caracteres. Este texto tem ${milhar(valor.length)}.`;
  return undefined;
}

export function listaPorExtenso(itens: readonly string[], ligacao: 'e' | 'ou' = 'e'): string {
  return itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} ${ligacao} ${itens[itens.length - 1]}`;
}

// ---------------------------------------------------------------- Links de contato

export type Canal = 'instagram' | 'tiktok' | 'whatsapp' | 'email';
export const NOME_DO_CANAL: Record<Canal, string> = { instagram: 'Instagram', tiktok: 'TikTok', whatsapp: 'WhatsApp', email: 'E-mail' };

const PERFIL_INSTAGRAM = /^https:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?$/;
const PERFIL_TIKTOK = /^https:\/\/(?:www\.)?tiktok\.com\/@([A-Za-z0-9._]{1,30})\/?$/;
const EMAIL_SIMPLES = /^[a-z0-9._%+-]+@[a-z0-9.-]+$/;

/** Número com DDD, só os algarismos. Aceita o 55 do Brasil na frente. Fora disso, null. */
function numeroComDdd(valor: string): string | null {
  if (!/^[\d\s()+.-]+$/.test(valor)) return null;
  const digitos = valor.replace(/\D/g, '');
  const local = /^55\d{10,11}$/.test(digitos) ? digitos.slice(2) : digitos;
  return /^[1-9]{2}(?:9\d{8}|[2-5]\d{7})$/.test(local) ? local : null;
}

/** Endereço que o link abre, ou null enquanto a loja não informou o canal. */
export function destinoDoCanal(links: LinksDaLoja, canal: Canal): string | null {
  const v = links[canal];
  if (!v) return null;
  if (canal === 'whatsapp') return `https://wa.me/55${v}`;
  return canal === 'email' ? `mailto:${v}` : v;
}

export function whatsappPorExtenso(numero: string): string {
  return numero.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
}

// ---------------------------------------------------------------- Meios de pagamento

/** Na ordem do rodapé. O nome do arquivo em /bandeiras é o próprio id. */
export const MEIOS_DE_PAGAMENTO: readonly { id: MeioDePagamento; nome: string }[] = [
  { id: 'visa', nome: 'Visa' },
  { id: 'mastercard', nome: 'Mastercard' },
  { id: 'elo', nome: 'Elo' },
  { id: 'amex', nome: 'American Express' },
  { id: 'hipercard', nome: 'Hipercard' },
  { id: 'pix', nome: 'Pix' },
];

/** Formas que a compra oferece: Pix, se estiver na lista, e cartão, se houver ao menos uma bandeira. */
export function formasAceitas(meios: readonly MeioDePagamento[]): { pix: boolean; cartao: boolean } {
  return { pix: meios.includes('pix'), cartao: meios.some((m) => m !== 'pix') };
}

export const mesmosMeios = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((m) => b.includes(m));

export function respostaDePagamento(meios: readonly MeioDePagamento[], parcelasMax: number): string {
  const { pix, cartao } = formasAceitas(meios);
  const formas = listaPorExtenso([...(pix ? ['Pix'] : []), ...(cartao ? ['cartão de crédito'] : [])], 'ou');
  const parcelas = !cartao || parcelasMax < 2 ? '' : pix ? ` No cartão, a compra pode ser dividida em até ${parcelasMax} vezes.` : ` A compra pode ser dividida em até ${parcelasMax} vezes.`;
  return `Você pode pagar com ${formas}.${parcelas} As opções disponíveis aparecem na etapa de pagamento, antes de confirmar o pedido.`;
}

export interface LinksInput {
  instagram: string;
  tiktok: string;
  whatsapp: string;
  email: string;
  meios: string[];
  /** A lista que estava na tela quando a conferência foi marcada. Null = não conferida. */
  conferidaPara: string[] | null;
}

/**
 * Lê links e meios. A conferência só vale para a lista exata que a pessoa marcou; se essa lista já tinha sido conferida
 * (versões anteriores), ficam o nome e a data de quem conferiu primeiro.
 */
export function lerLinks(bruto: unknown, quem: { por: string; em: string }, anteriores: readonly LinksDaLoja[] = []): Leitura<LinksDaLoja> {
  const b = objeto(bruto);
  const erros: Erros = {};
  const perfil = (canal: 'instagram' | 'tiktok', formato: RegExp, base: string, exemplo: string) => {
    const v = texto(b[canal]).trim();
    if (!v) return '';
    const usuario = formato.exec(v)?.[1];
    if (!usuario) erros[canal] = `Use o endereço do perfil, como ${exemplo}, ou deixe em branco.`;
    return usuario ? base + usuario : '';
  };
  const instagram = perfil('instagram', PERFIL_INSTAGRAM, 'https://www.instagram.com/', 'https://www.instagram.com/nomedaloja');
  const tiktok = perfil('tiktok', PERFIL_TIKTOK, 'https://www.tiktok.com/@', 'https://www.tiktok.com/@nomedaloja');

  const zap = texto(b.whatsapp).trim();
  const whatsapp = zap ? numeroComDdd(zap) : '';
  if (whatsapp === null) erros.whatsapp = 'Informe o número com DDD, como (81) 99999-9999, ou deixe em branco.';

  const email = normalizeEmail(texto(b.email));
  if (!email) erros.email = 'Informe o e-mail de atendimento.';
  else if (email.length > 254 || !isValidEmail(email) || !EMAIL_SIMPLES.test(email)) erros.email = 'Informe um e-mail válido, como nome@exemplo.com.';

  const pedidos: unknown[] = Array.isArray(b.meios) ? b.meios : [];
  const meios = MEIOS_DE_PAGAMENTO.map((m) => m.id).filter((id) => pedidos.includes(id));
  if (meios.length === 0) erros.meios = 'Marque pelo menos um meio de pagamento.';

  if (Object.keys(erros).length > 0) return { erros };
  const conferida = Array.isArray(b.conferidaPara) && mesmosMeios(b.conferidaPara.map(texto), meios);
  const conferencia = conferida ? (anteriores.find((a) => a.conferencia && mesmosMeios(a.meios, meios))?.conferencia ?? quem) : undefined;
  return { valor: { instagram, tiktok, whatsapp: whatsapp ?? '', email, meios, ...(conferencia ? { conferencia: { ...conferencia } } : {}) } };
}

export function mudancasDeLinks(a: LinksDaLoja, b: LinksDaLoja): string[] {
  const canais = (Object.keys(NOME_DO_CANAL) as Canal[]).filter((c) => a[c] !== b[c]).map((c) => NOME_DO_CANAL[c]);
  return [
    ...canais,
    ...(mesmosMeios(a.meios, b.meios) ? [] : ['meios de pagamento']),
    ...(a.conferencia?.em === b.conferencia?.em && a.conferencia?.por === b.conferencia?.por ? [] : ['conferência dos meios de pagamento']),
  ];
}

/** O que a gestão ainda precisa informar. Fica no painel; a loja não mostra. */
export function pendenciasDosLinks(links: LinksDaLoja): { semEndereco: Canal[]; meiosSemConferencia: boolean } {
  return {
    semEndereco: (['instagram', 'tiktok', 'whatsapp'] as const).filter((c) => !links[c]),
    meiosSemConferencia: !links.conferencia,
  };
}

/** Onde a gestão resolve cada pendência: o próprio campo em Textos da loja. */
export const campoDosLinks = (id: Canal | 'meios-de-pagamento'): string => `/admin/configuracoes/textos?grupo=links#${id}`;

// ---------------------------------------------------------------- Políticas e perguntas frequentes

export const LIMITES = { titulo: 80, paragrafo: 1500, paragrafos: 20, pergunta: 160, resposta: 1000, perguntas: 30, autorizacao: 240, confirmacao: 160 } as const;

export const PAGINAS_DE_POLITICA: readonly PolicySlug[] = ['entregas', 'trocas', 'privacidade', 'cookies', 'termos', 'reembolsos'];

export interface PoliticasInput {
  /** Cada linha do texto é um parágrafo. */
  politicas: Record<string, { title: string; texto: string }>;
  perguntas: PerguntaFrequente[];
}

function erroDosParagrafos(paragrafos: string[]): string | undefined {
  if (paragrafos.length === 0) return 'Escreva pelo menos um parágrafo.';
  if (paragrafos.length > LIMITES.paragrafos) return `Use até ${LIMITES.paragrafos} parágrafos.`;
  const i = paragrafos.findIndex((p) => erroDoTexto(p, 'o parágrafo', LIMITES.paragrafo));
  if (i < 0) return undefined;
  const erro = erroDoTexto(paragrafos[i], 'o parágrafo', LIMITES.paragrafo);
  return paragrafos.length > 1 ? `Parágrafo ${i + 1}: ${erro!.charAt(0).toLowerCase()}${erro!.slice(1)}` : erro;
}

export function lerPoliticas(bruto: unknown): Leitura<PoliticasEAjuda> {
  const b = objeto(bruto);
  const erros: Erros = {};
  const paginas = objeto(b.politicas);
  const politicas = structuredClone(POLITICAS_PADRAO);
  for (const slug of PAGINAS_DE_POLITICA) {
    const p = objeto(paginas[slug]);
    const title = umaLinha(p.title);
    const paragraphs = texto(p.texto).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const erroTitulo = erroDoTexto(title, 'o título', LIMITES.titulo);
    const erroTexto = erroDosParagrafos(paragraphs);
    if (erroTitulo) erros[`${slug}-titulo`] = erroTitulo;
    if (erroTexto) erros[`${slug}-texto`] = erroTexto;
    politicas[slug] = { title, paragraphs };
  }

  const lista: unknown[] = Array.isArray(b.perguntas) ? b.perguntas : [];
  const perguntas = lista.slice(0, LIMITES.perguntas + 1).map((x) => {
    const p = objeto(x);
    const id = texto(p.id);
    const question = umaLinha(p.question);
    const answer = id === PERGUNTA_DE_PAGAMENTO ? '' : umaLinha(p.answer);
    const erroPergunta = erroDoTexto(question, 'a pergunta', LIMITES.pergunta);
    const erroResposta = id === PERGUNTA_DE_PAGAMENTO ? undefined : erroDoTexto(answer, 'a resposta', LIMITES.resposta);
    if (erroPergunta) erros[`pergunta-${id}-pergunta`] = erroPergunta;
    if (erroResposta) erros[`pergunta-${id}-resposta`] = erroResposta;
    return { id, question, answer };
  });
  const ids = new Set(perguntas.map((p) => p.id));
  if (perguntas.length > LIMITES.perguntas) erros.perguntas = `Use até ${LIMITES.perguntas} perguntas.`;
  else if (!ids.has(PERGUNTA_DE_PAGAMENTO)) erros.perguntas = 'A pergunta sobre as formas de pagamento precisa ficar na página.';
  else if (ids.size !== perguntas.length || perguntas.some((p) => !/^[a-z0-9-]{1,40}$/.test(p.id))) erros.perguntas = 'A lista de perguntas chegou incompleta. Recarregue a página e tente de novo.';

  return Object.keys(erros).length > 0 ? { erros } : { valor: { politicas, perguntas } };
}

export function mudancasDePoliticas(a: PoliticasEAjuda, b: PoliticasEAjuda): string[] {
  const igual = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  return [
    ...PAGINAS_DE_POLITICA.filter((s) => !igual([a.politicas[s].title, a.politicas[s].paragraphs], [b.politicas[s].title, b.politicas[s].paragraphs])).map((s) => POLITICAS_PADRAO[s].title),
    ...(igual(a.perguntas.map((p) => [p.id, p.question, p.answer]), b.perguntas.map((p) => [p.id, p.question, p.answer])) ? [] : ['perguntas frequentes']),
  ];
}

/** Perguntas como a Ajuda mostra: a de pagamento recebe a resposta montada com a lista vigente. */
export function perguntasDaAjuda(perguntas: readonly PerguntaFrequente[], meios: readonly MeioDePagamento[], parcelasMax: number): PerguntaFrequente[] {
  return perguntas.map((p) => (p.id === PERGUNTA_DE_PAGAMENTO ? { ...p, answer: respostaDePagamento(meios, parcelasMax) } : { ...p }));
}

// ---------------------------------------------------------------- Avisos de reposição

export function lerAvisos(bruto: unknown): Leitura<TextosDoAviso> {
  const b = objeto(bruto);
  const autorizacao = umaLinha(b.autorizacao);
  const confirmacao = umaLinha(b.confirmacao);
  const erros: Erros = {};
  const a = erroDoTexto(autorizacao, 'a frase de autorização', LIMITES.autorizacao);
  const c = erroDoTexto(confirmacao, 'a mensagem de confirmação', LIMITES.confirmacao);
  if (a) erros.autorizacao = a;
  if (c) erros.confirmacao = c;
  return a || c ? { erros } : { valor: { autorizacao, confirmacao } };
}

export function mudancasDeAvisos(a: TextosDoAviso, b: TextosDoAviso): string[] {
  return [...(a.autorizacao === b.autorizacao ? [] : ['frase de autorização']), ...(a.confirmacao === b.confirmacao ? [] : ['mensagem de confirmação'])];
}
