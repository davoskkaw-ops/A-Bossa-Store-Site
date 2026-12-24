// Leituras do estúdio para as telas: qual fotografia representa cada peça e cada versão.
// Só lê produtos, tarefas de conteúdo e campanhas. Pedidos, endereços e expedição ficam fora daqui.
import { read } from '@/lib/data/repository';
import type { Campaign, ContentJob, ContentVersion, EnquadramentoDaPeca, Product, ProductImage, QuadroDaPeca } from '@/lib/data/types';
import { medidaDaFoto, quadrosDaPeca } from '@/lib/domain/enquadramento';
import { fotoNoCorpo, fotoPrincipal } from '@/lib/domain/fotos';
import { cenasDaPrevia, nomeDaCena } from '@/components/studio/PreviaDoCanal';
import type { BaseEditor, ImagemEditor } from '@/components/studio/EditorDaPeca';

export const DURACAO_SUGERIDA = 15;
const MAX_CENAS_SUGERIDAS = 4;

/** Foto que melhor apresenta a peça no conteúdo: no corpo quando existir, senão em repouso. */
export function fotoDeConteudo(product: Pick<Product, 'images'> | null | undefined): ProductImage | undefined {
  if (!product) return undefined;
  return fotoNoCorpo(product.images) ?? fotoPrincipal(product.images);
}

/** Foto para o anúncio da Meta: a última foto no corpo (costuma ser o detalhe), ou a foto de conteúdo. */
export function fotoDeDetalhe(product: Pick<Product, 'images'> | null | undefined): ProductImage | undefined {
  if (!product) return undefined;
  const noCorpo = product.images.filter((i) => i.src && i.kind === 'corpo');
  return noCorpo[noCorpo.length - 1] ?? fotoDeConteudo(product);
}

/**
 * Fotografia de uma versão. A versão salva no editor guarda a foto escolhida pela pessoa.
 * A versão gerada não escolhe enquadramento: usa a foto de conteúdo da peça.
 */
export function fotoDaVersao(job: Pick<ContentJob, 'channels' | 'format'>, version: ContentVersion | undefined, product: Product | null | undefined): string | undefined {
  if (version?.editadaPor && version.src) return version.src;
  const soMeta = job.format === 'anuncio' && job.channels.length === 1 && job.channels[0] === 'meta_ads';
  return (soMeta ? fotoDeDetalhe(product) : fotoDeConteudo(product))?.src ?? version?.src;
}

/** Fotos da peça para o editor, com a foto da versão em primeiro lugar e os recortes por último. */
export function imagensDoEditor(product: Product, src: string | undefined): ImagemEditor[] {
  const cor = product.images.find((i) => i.src === src)?.color;
  const peso = (i: ProductImage) => (i.src === src ? 0 : i.recorte ? 3 : cor && i.color && i.color !== cor ? 2 : 1);
  return product.images
    .filter((i) => i.src)
    .sort((a, b) => peso(a) - peso(b))
    .map((i) => ({ id: i.id, src: i.src!, label: i.alt || product.name, recorte: i.recorte === true, medida: medidaDaFoto(i) }));
}

/** Uma cena por foto disponível. É uma sugestão: a pessoa muda a ordem e salva a versão. */
export function cenasSugeridas(imagens: ImagemEditor[]): string[] {
  const fotos = imagens.filter((i) => !i.recorte);
  return (fotos.length ? fotos : imagens).slice(0, MAX_CENAS_SUGERIDAS).map((i) => nomeDaCena(i.label));
}

export function baseDoEditor(job: ContentJob, version: ContentVersion, imagens: ImagemEditor[], src: string | undefined): BaseEditor {
  const video = job.format === 'video_vertical';
  const cenas = version.ordemCenas?.length ? version.ordemCenas : cenasSugeridas(imagens);
  return {
    id: version.id,
    numero: job.versions.findIndex((v) => v.id === version.id) + 1,
    legenda: version.caption,
    texto: version.texto ?? '',
    capa: version.capa ?? '',
    duracao: video ? String(version.duracaoSeg ?? DURACAO_SUGERIDA) : '',
    cenas: video ? cenas.join('\n') : '',
    imagem: imagens.find((i) => i.src === src)?.id ?? imagens[0]?.id ?? '',
    formato: job.format,
    canais: [...job.channels],
    enquadramentos: version.enquadramentos,
    titulo: version.titulo,
    descricao: version.descricao,
  };
}

/** O que mudou em relação à versão de origem, em palavras. */
export function mudancasDaVersao(job: ContentJob, version: ContentVersion, product: Product | null): string[] {
  const indice = job.versions.findIndex((v) => v.id === version.id);
  const origem = job.versions.find((v) => v.id === version.origemVersaoId) ?? job.versions[indice - 1];
  if (!origem) return [];
  const out: string[] = [];
  if (origem.caption !== version.caption) out.push('legenda');
  if ((origem.texto ?? '') !== (version.texto ?? '')) out.push('texto na peça');
  if ((origem.capa ?? '') !== (version.capa ?? '')) out.push('capa');
  const antes = fotoDaVersao(job, origem, product);
  if (antes !== fotoDaVersao(job, version, product)) out.push('foto');
  if (JSON.stringify(origem.enquadramentos ?? {}) !== JSON.stringify(version.enquadramentos ?? {})) out.push('enquadramento');
  if (version.duracaoSeg !== undefined && version.duracaoSeg !== (origem.duracaoSeg ?? DURACAO_SUGERIDA)) out.push('duração');
  const cenasAntes = origem.ordemCenas ?? (product ? cenasSugeridas(imagensDoEditor(product, antes)) : []);
  if (version.ordemCenas && version.ordemCenas.join('|') !== cenasAntes.join('|')) out.push('cenas');
  return out;
}

/** Miniatura de uma versão: a foto e o recorte que a revisão mostra. */
export interface FotoDaPeca {
  src?: string;
  quadro: QuadroDaPeca;
  enquadramento?: EnquadramentoDaPeca;
  foco?: string;
}

/** No vídeo, a miniatura é a primeira cena. Com dois canais de anúncio, vale o quadro do primeiro. */
export function miniaturaDaVersao(job: ContentJob, version: ContentVersion | undefined, product: Product | null | undefined): FotoDaPeca {
  const quadro = quadrosDaPeca(job.format, job.channels)[0];
  let src = fotoDaVersao(job, version, product);
  if (job.format === 'video_vertical' && version && product) {
    const imagens = imagensDoEditor(product, src);
    const base = baseDoEditor(job, version, imagens, src);
    src = cenasDaPrevia(base.cenas, imagens, base.imagem)[0]?.src ?? src;
  }
  // Anúncio sem canal de anúncio usa o recorte do post; os outros têm o recorte padrão do próprio quadro.
  const foco = quadro === 'quadrado' && !job.channels.includes('meta_ads') ? '50% 10%' : undefined;
  return { src, quadro, enquadramento: version?.enquadramentos?.[quadro], foco };
}

/** Miniatura de cada tarefa (versão aprovada ou a mais recente), pelo id da tarefa. */
export async function fotosDasTarefas(): Promise<Map<string, FotoDaPeca>> {
  return read((s) => {
    const m = new Map<string, FotoDaPeca>();
    for (const job of s.contentJobs) {
      const product = s.products.find((p) => p.id === job.productId);
      const v = job.versions.find((x) => x.id === job.approvedVersionId) ?? job.versions[job.versions.length - 1];
      m.set(job.id, miniaturaDaVersao(job, v, product));
    }
    return m;
  });
}

/** Miniatura de cada versão, pelo id da versão. */
export async function fotosDasVersoes(): Promise<Map<string, FotoDaPeca>> {
  return read((s) => {
    const m = new Map<string, FotoDaPeca>();
    for (const job of s.contentJobs) {
      const product = s.products.find((p) => p.id === job.productId);
      for (const v of job.versions) m.set(v.id, miniaturaDaVersao(job, v, product));
    }
    return m;
  });
}

/** Foto em repouso de cada produto, pelo id do produto. */
export async function fotosDosProdutos(): Promise<Map<string, string | undefined>> {
  return read((s) => new Map(s.products.map((p) => [p.id, fotoPrincipal(p.images)?.src])));
}

export interface DadosCriacao {
  pecas: Product[];
  jobs: ContentJob[];
  campanhas: Campaign[];
}

export async function dadosDaCriacao(): Promise<DadosCriacao> {
  return read((s) => ({
    pecas: s.products.filter((p) => p.status === 'publicado'),
    jobs: [...s.contentJobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    campanhas: [...s.campaigns].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  }));
}

/** Tira o nome das chaves de configuração dos textos do serviço: a equipe lê o que falta, não a variável. */
export function semSigla(texto: string): string {
  return texto.replace(/ \([A-Z]+(?:_[A-Z]+)+\)/g, '').replace(/Chave [A-Z]+(?:_[A-Z]+)+\. /g, '');
}
