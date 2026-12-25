// Textos e links da loja editados em Configurações: publicado, rascunho, histórico e restauração.
// Mesmo modelo da vitrine: salvar não muda a loja, publicar guarda na auditoria a versão que sai, e restaurar a devolve.
// Funções puras sobre StoreState; o papel é conferido em app/actions/textos.ts.
import { createHash } from 'node:crypto';
import type { LinksDaLoja, ModeloDeEmail, PerguntaFrequente, PoliticasEAjuda, StoreState, TextoDeEmail, TextosDaLoja, TextosDoAviso, VersoesDeTexto } from '@/lib/data/types';
import { formasAceitas, lerAvisos, lerLinks, lerPoliticas, listaPorExtenso, mudancasDeAvisos, mudancasDeLinks, mudancasDePoliticas, perguntasDaAjuda, type Leitura } from '@/lib/domain/textos';
import { EMAILS_EDITAVEIS, ehModeloDeEmail, lerTextoDeEmail, mudancasDeEmail } from '@/lib/domain/textos-email';
import { AVISOS_PADRAO, LINKS_PADRAO, PERGUNTAS_PADRAO, POLITICAS_PADRAO } from '@/lib/domain/textos-padrao';
import { auditar, historicoDe, publicacaoRecusada, temVersaoAnterior, ultimaReposicao, ultimaVersao } from './admin-catalog';
import { falha, ok, type Resultado } from './fulfillment';

export interface GrupoDeTexto<T> {
  /** Começo de cada registro na auditoria. */
  prefixo: string;
  /** Vale enquanto nada foi publicado. */
  padrao: T;
  /** Onde o grupo fica guardado. Cria o lugar quando `criar`. */
  versoes: (textos: TextosDaLoja, criar?: boolean) => VersoesDeTexto<T> | undefined;
  /** O que mudou, por extenso. Vazio = iguais. */
  mudancas: (antes: T, depois: T) => string[];
  aoPublicar: string;
  /** Lê e confere o que chegou do painel. */
  ler: (bruto: unknown, state: StoreState, actor: string, now: Date) => Leitura<T>;
}

export const LINKS: GrupoDeTexto<LinksDaLoja> = {
  prefixo: 'Links e pagamento:',
  padrao: LINKS_PADRAO,
  versoes: (t, criar) => (criar ? (t.links ??= {}) : t.links),
  mudancas: mudancasDeLinks,
  aoPublicar: 'Links e meios de pagamento publicados na loja.',
  ler: (bruto, state, actor, now) => lerLinks(bruto, { por: actor, em: now.toISOString() }, [publicado(state, LINKS), emEdicao(state, LINKS)]),
};

export const POLITICAS: GrupoDeTexto<PoliticasEAjuda> = {
  prefixo: 'Políticas e ajuda:',
  padrao: { politicas: POLITICAS_PADRAO, perguntas: PERGUNTAS_PADRAO },
  versoes: (t, criar) => (criar ? (t.politicas ??= {}) : t.politicas),
  mudancas: mudancasDePoliticas,
  aoPublicar: 'Políticas e ajuda publicadas na loja.',
  ler: lerPoliticas,
};

export const AVISOS: GrupoDeTexto<TextosDoAviso> = {
  prefixo: 'Avisos de reposição:',
  padrao: AVISOS_PADRAO,
  versoes: (t, criar) => (criar ? (t.avisos ??= {}) : t.avisos),
  mudancas: mudancasDeAvisos,
  aoPublicar: 'Avisos publicados na loja.',
  ler: lerAvisos,
};

export function grupoDoEmail(modelo: ModeloDeEmail): GrupoDeTexto<TextoDeEmail> {
  return {
    prefixo: `E-mail ${EMAILS_EDITAVEIS[modelo].rotulo}:`,
    padrao: EMAILS_EDITAVEIS[modelo].padrao,
    versoes: (t, criar) => (criar ? ((t.emails ??= {})[modelo] ??= {}) : t.emails?.[modelo]),
    mudancas: mudancasDeEmail,
    aoPublicar: 'Modelo publicado. As próximas mensagens usam este texto; as já preparadas não mudam.',
    ler: (bruto) => lerTextoDeEmail(modelo, bruto),
  };
}

const versoesDe = <T>(state: StoreState, g: GrupoDeTexto<T>) => (state.textos ? g.versoes(state.textos) : undefined);

/** O que a loja usa agora. */
export function publicado<T>(state: StoreState, g: GrupoDeTexto<T>): T {
  return versoesDe(state, g)?.publicado ?? g.padrao;
}

/** O rascunho, quando existe; senão, o que está na loja. Só para a gestão. */
export function emEdicao<T>(state: StoreState, g: GrupoDeTexto<T>): T {
  return versoesDe(state, g)?.rascunho ?? publicado(state, g);
}

export interface TextosDaAjuda {
  links: LinksDaLoja;
  perguntas: PerguntaFrequente[];
  politicas: PoliticasEAjuda['politicas'];
}

/** O que a Ajuda mostra. `rascunho` só na prévia da gestão, e só para o grupo indicado. */
export function textosDaAjuda(state: StoreState, rascunho?: 'links' | 'politicas'): TextosDaAjuda {
  const links = rascunho === 'links' ? emEdicao(state, LINKS) : publicado(state, LINKS);
  const { perguntas, politicas } = rascunho === 'politicas' ? emEdicao(state, POLITICAS) : publicado(state, POLITICAS);
  return { links, politicas, perguntas: perguntasDaAjuda(perguntas, links.meios, state.settings.installments?.max ?? 1) };
}

/** Por que a compra não pode usar esta forma de pagamento, ou null quando pode. */
export function formaRecusada(state: StoreState, forma: 'pix' | 'cartao'): string | null {
  if (formasAceitas(publicado(state, LINKS).meios)[forma]) return null;
  return `O pagamento com ${forma === 'pix' ? 'Pix' : 'cartão'} não está disponível agora. Recarregue a página e escolha outra forma.`;
}

export interface SituacaoDoGrupo<T> {
  edicao: T;
  temRascunho: boolean;
  temVersao: boolean;
  /** Muda a cada restauração ou descarte: o formulário aberto repõe os campos. */
  reposicao: string;
  /** Marca do publicado e do rascunho que a tela mostra. Volta em cada operação, para o servidor conferir. */
  versao: string;
  /** O rascunho veio de uma publicação recusada: quem mudou a loja antes, quando, e o que publicar trocaria. */
  recusa: { at: string; actor: string; muda: string } | null;
  historico: { at: string; actor: string; text: string }[];
}

const marca = (valor: unknown) => (valor === undefined ? '0' : createHash('sha256').update(JSON.stringify(valor)).digest('hex').slice(0, 16));

/** Duas marcas separadas por ponto: a do conteúdo publicado e a do rascunho (0 = sem rascunho). */
const versaoDe = <T>(state: StoreState, g: GrupoDeTexto<T>) => `${marca(publicado(state, g))}.${marca(versoesDe(state, g)?.rascunho)}`;

export function situacaoDe<T>(state: StoreState, g: GrupoDeTexto<T>): SituacaoDoGrupo<T> {
  const rascunho = versoesDe(state, g)?.rascunho;
  const recusa = rascunho ? publicacaoRecusada(state, g.prefixo) : null;
  return {
    edicao: structuredClone(emEdicao(state, g)),
    temRascunho: !!rascunho,
    versao: versaoDe(state, g),
    recusa: rascunho && recusa ? { ...recusa, muda: listaPorExtenso(g.mudancas(publicado(state, g), rascunho)) } : null,
    temVersao: temVersaoAnterior(state, g.prefixo),
    reposicao: ultimaReposicao(state, g.prefixo),
    historico: historicoDe(state, g.prefixo, Infinity),
  };
}

/** O que o editor precisa além do conteúdo: o histórico e o texto completo não vão de novo para o navegador. */
export const doEditor = ({ temRascunho, temVersao, reposicao, versao, recusa }: SituacaoDoGrupo<unknown>) => ({ temRascunho, temVersao, reposicao, versao, recusa });

/** Guarda o rascunho. A loja continua com o que está publicado. */
export function salvar<T>(state: StoreState, g: GrupoDeTexto<T>, novo: T, actor: string, now: Date): Resultado {
  const mudou = g.mudancas(publicado(state, g), novo);
  if (mudou.length === 0) return igualAoPublicado(state, g);
  g.versoes((state.textos ??= {}), true)!.rascunho = novo;
  auditar(state, 'config', actor, `${g.prefixo} rascunho salvo. Muda: ${listaPorExtenso(mudou)}.`, now);
  return ok('Rascunho salvo. A loja continua com o que está publicado.');
}

export function publicar<T>(state: StoreState, g: GrupoDeTexto<T>, novo: T, actor: string, now: Date): Resultado {
  const antes = publicado(state, g);
  const mudou = g.mudancas(antes, novo);
  // Uma versão igual à atual tomaria o lugar da anterior na restauração.
  if (mudou.length === 0) return igualAoPublicado(state, g);
  porNaLoja(state, g, novo);
  auditar(state, 'config', actor, `${g.prefixo} publicado. Mudou: ${listaPorExtenso(mudou)}.`, now, antes);
  return ok(g.aoPublicar);
}

export function descartar<T>(state: StoreState, g: GrupoDeTexto<T>, actor: string, now: Date): Resultado {
  const v = versoesDe(state, g);
  if (!v?.rascunho) return falha('Não há rascunho para descartar.');
  delete v.rascunho;
  auditar(state, 'config', actor, `${g.prefixo} rascunho descartado.`, now);
  return ok('Rascunho descartado. A tela mostra o que está na loja.');
}

/** Devolve à loja a versão publicada antes da atual. O rascunho pendente sai junto. */
export function restaurar<T>(state: StoreState, g: GrupoDeTexto<T>, actor: string, now: Date): Resultado {
  const anterior = ultimaVersao<T>(state, g.prefixo);
  if (!anterior) return falha('Ainda não há versão anterior para restaurar.');
  const atual = publicado(state, g);
  porNaLoja(state, g, anterior);
  auditar(state, 'config', actor, `${g.prefixo} versão anterior restaurada. Mudou: ${listaPorExtenso(g.mudancas(atual, anterior))}.`, now, atual);
  return ok('Versão anterior restaurada e publicada na loja.');
}

function porNaLoja<T>(state: StoreState, g: GrupoDeTexto<T>, valor: T) {
  const v = g.versoes((state.textos ??= {}), true)!;
  v.publicado = valor;
  delete v.rascunho;
}

function igualAoPublicado<T>(state: StoreState, g: GrupoDeTexto<T>): Resultado {
  const v = versoesDe(state, g);
  if (v) delete v.rascunho;
  return ok('A loja já está com este conteúdo. Nada mudou.');
}

export type Operacao = 'salvar' | 'publicar' | 'descartar' | 'restaurar';

const NAO_FOI: Record<Operacao, string> = {
  salvar: 'O rascunho não foi salvo',
  publicar: 'Nada foi publicado',
  descartar: 'O rascunho não foi descartado',
  restaurar: 'A versão anterior não foi restaurada',
};

const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Recife',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Quem mudou o texto depois que a tela foi aberta: a publicação, se ela mudou; senão, o rascunho. */
function oQueMudou<T>(state: StoreState, g: GrupoDeTexto<T>, versaoVista: string): string {
  const mudouALoja = versaoVista.split('.')[0] !== marca(publicado(state, g));
  const fatos = historicoDe(state, g.prefixo, Infinity);
  const daLoja = fatos.find((e) => /^(publicado|versão anterior)/.test(e.text));
  const doRascunho = fatos.find((e) => !/^(publicado|versão anterior)/.test(e.text));
  const e = mudouALoja ? daLoja : doRascunho;
  if (!e) return 'o texto gravado mudou depois que você abriu esta tela.';
  const fez = mudouALoja ? 'publicou outra versão' : e.text.startsWith('rascunho descartado') ? 'descartou o rascunho' : 'salvou outro rascunho';
  return `${e.actor} ${fez} em ${DATA_E_HORA.format(new Date(e.at))}, depois que você abriu esta tela.`;
}

/**
 * Recusa da operação feita em uma tela aberta antes de outra mudança. A publicação guarda o que foi preenchido como
 * rascunho quando não há outro, como na abertura e nos looks; nos demais casos, o texto continua na tela de quem escreveu.
 */
function recusarTelaAntiga<T>(state: StoreState, g: GrupoDeTexto<T>, operacao: Operacao, versaoVista: string, novo: T | undefined, actor: string, now: Date): Resultado {
  const mudou = oQueMudou(state, g, versaoVista);
  const rascunho = versoesDe(state, g)?.rascunho;
  const jaGuardado = novo !== undefined && rascunho !== undefined && g.mudancas(rascunho, novo).length === 0;
  const guardado = jaGuardado || (operacao === 'publicar' && novo !== undefined && rascunho === undefined);
  const erros = { versao: 'A versão mudou.', ...(guardado ? { guardado: 'O que você preencheu está no rascunho.' } : {}) };
  if (operacao === 'publicar' && guardado) {
    g.versoes((state.textos ??= {}), true)!.rascunho = novo;
    auditar(state, 'config', actor, `${g.prefixo} publicação recusada, e o rascunho foi guardado.`, now);
  }
  const recarregue = 'Recarregue a página para ver a versão atual e publicar de novo.';
  if (operacao === 'salvar' && guardado) return { ...falha(`Este rascunho já está guardado, mas ${mudou} ${recarregue}`), erros };
  const destino = guardado
    ? `O que você preencheu ficou guardado como rascunho. ${recarregue}`
    : `${operacao === 'publicar' ? 'Já existe outro rascunho salvo, e ele não foi trocado: o' : 'O'} que você preencheu continua nesta tela. Abra a versão atual para comparar.`;
  return { ...falha(`${NAO_FOI[operacao]}: ${mudou} ${destino}`), erros };
}

function executar<T>(state: StoreState, g: GrupoDeTexto<T>, operacao: string, bruto: unknown, actor: string, now: Date, versaoVista?: string): Resultado {
  if (!Object.prototype.hasOwnProperty.call(NAO_FOI, operacao)) return falha('Esta operação não existe.');
  const op = operacao as Operacao;
  let novo: T | undefined;
  if (op === 'salvar' || op === 'publicar') {
    const lido = g.ler(bruto, state, actor, now);
    if ('erros' in lido) return { ...falha('Nada foi gravado. Revise os campos destacados.'), erros: lido.erros };
    novo = lido.valor;
  }
  // O mesmo conteúdo que já está na loja, sem rascunho pendente, não troca nada: a tela antiga pode seguir.
  const nadaAPerder = novo !== undefined && !versoesDe(state, g)?.rascunho && g.mudancas(publicado(state, g), novo).length === 0;
  if (versaoVista !== undefined && versaoVista !== versaoDe(state, g) && !nadaAPerder) {
    return recusarTelaAntiga(state, g, op, versaoVista, novo, actor, now);
  }
  const r =
    op === 'descartar' ? descartar(state, g, actor, now)
    : op === 'restaurar' ? restaurar(state, g, actor, now)
    : op === 'salvar' ? salvar(state, g, novo as T, actor, now)
    : publicar(state, g, novo as T, actor, now);
  return r.ok ? { ...r, id: versaoDe(state, g) } : r;
}

/**
 * Porta única das ações do painel. `chave` diz o grupo; o que não existe é recusado.
 * versaoVista é a marca do texto que a tela mostrava: se ele mudou desde então, nada é gravado por cima.
 */
export function operar(state: StoreState, chave: string, operacao: string, bruto: unknown, actor: string, now: Date, versaoVista?: string): Resultado {
  if (chave === 'links') return executar(state, LINKS, operacao, bruto, actor, now, versaoVista);
  if (chave === 'politicas') return executar(state, POLITICAS, operacao, bruto, actor, now, versaoVista);
  if (chave === 'avisos') return executar(state, AVISOS, operacao, bruto, actor, now, versaoVista);
  const modelo = chave.startsWith('email:') ? chave.slice('email:'.length) : '';
  if (ehModeloDeEmail(modelo)) return executar(state, grupoDoEmail(modelo), operacao, bruto, actor, now, versaoVista);
  return falha('Este texto não existe mais. Recarregue a página.');
}
