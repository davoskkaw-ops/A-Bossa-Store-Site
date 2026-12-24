// Escolha da fotografia de uma peça. Funções puras: servem ao servidor e ao navegador.
// O caminho devolvido é o caminho-base (sem tamanho nem extensão); o componente Foto monta os arquivos.

export interface FotoDaPeca {
  src?: string;
  kind: 'frente' | 'corpo';
  color?: string;
  recorte?: boolean;
}

function comFoto<T extends FotoDaPeca>(images: readonly T[]): T[] {
  return images.filter((i) => typeof i.src === 'string' && i.src.length > 0);
}

/**
 * Foto principal: a peça em repouso, na cor pedida quando existir foto dessa cor.
 * Sem foto em repouso, vale a primeira foto cadastrada. Sem foto alguma, undefined.
 */
export function fotoPrincipal<T extends FotoDaPeca>(images: readonly T[], color?: string): T | undefined {
  const fotos = comFoto(images);
  const daCor = color ? fotos.filter((i) => i.color === color) : [];
  const base = daCor.length > 0 ? daCor : fotos.filter((i) => !color || !i.color || i.color === color);
  const lista = base.length > 0 ? base : fotos;
  return lista.find((i) => i.kind === 'frente') ?? lista[0];
}

/** Foto no corpo (para a troca ao passar o cursor e para o segundo quadro do catálogo). */
export function fotoNoCorpo<T extends FotoDaPeca>(images: readonly T[], color?: string): T | undefined {
  const fotos = comFoto(images).filter((i) => i.kind === 'corpo');
  return (color ? fotos.find((i) => i.color === color) : undefined) ?? fotos[0];
}

/** Recorte transparente da peça (abertura e galeria), na cor pedida quando existir. */
export function fotoRecorte<T extends FotoDaPeca>(images: readonly T[], color?: string): T | undefined {
  const fotos = comFoto(images).filter((i) => i.recorte === true);
  return (color ? fotos.find((i) => i.color === color) : undefined) ?? fotos[0];
}

/** Caminho-base da foto principal, ou undefined quando a peça ainda não tem fotografia. */
export function srcPrincipal(images: readonly FotoDaPeca[], color?: string): string | undefined {
  return fotoPrincipal(images, color)?.src;
}
