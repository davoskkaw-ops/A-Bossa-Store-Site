// Fotografia da Bossa. Usa os tamanhos gerados em lib/fotos.gen.ts para montar srcset e reservar as dimensões
// antes do carregamento. Recortes transparentes saem em <picture>: WebP com alfa e PNG como arquivo de base.
import type { CSSProperties } from 'react';
import { preload } from 'react-dom';
import { FOTOS } from '@/lib/fotos.gen';

export interface FotoProps {
  /** Caminho-base, sem tamanho nem extensão (ex.: "/fotos/camisa-linho/repouso"). */
  src: string;
  alt: string;
  className?: string;
  style?: CSSProperties;
  /** Largura ocupada na tela, no formato do atributo sizes. */
  sizes?: string;
  /** Primeira imagem da tela: carrega com prioridade. */
  priority?: boolean;
  /** Está na área visível, mas ainda não aparece: não disputa a rede com a primeira imagem. */
  podeEsperar?: boolean;
  draggable?: boolean;
}

export function fotoInfo(src: string | undefined) {
  return src ? FOTOS[src] : undefined;
}

function conjuntoDe(src: string, larguras: number[]): string {
  return larguras.map((w) => `${src}-${w}.webp ${w}w`).join(', ');
}

/**
 * Pede a foto já no cabeçalho do documento, com os mesmos tamanhos que a página vai escolher. O React faz isso
 * sozinho com <img>, mas não dentro de <picture>, onde ficam os recortes transparentes.
 */
export function precarregarFoto(src: string, sizes: string): void {
  const info = FOTOS[src];
  if (!info) return;
  const maior = info.larguras[info.larguras.length - 1];
  preload(`${src}-${maior}.webp`, {
    as: 'image',
    type: 'image/webp',
    imageSrcSet: conjuntoDe(src, info.larguras),
    imageSizes: sizes,
    fetchPriority: 'high',
  });
}

export function Foto({ src, alt, className, style, sizes = '100vw', priority = false, podeEsperar = false, draggable = false }: FotoProps) {
  const info = FOTOS[src];
  const common = {
    alt,
    className,
    style,
    draggable,
    decoding: 'async' as const,
    loading: priority ? ('eager' as const) : ('lazy' as const),
    fetchPriority: priority ? ('high' as const) : podeEsperar ? ('low' as const) : undefined,
    // FotosQueFalham pode marcar a foto (data-falhou) antes de o React assumir este trecho da página.
    suppressHydrationWarning: true,
  };
  if (!info) {
    // Foto enviada pelo painel (fora do conjunto gerado): usa o arquivo como veio.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} {...common} />;
  }
  const srcSet = conjuntoDe(src, info.larguras);
  const maior = info.larguras[info.larguras.length - 1];
  if (info.alfa) {
    return (
      <picture style={{ display: 'contents' }}>
        <source type="image/webp" srcSet={srcSet} sizes={sizes} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${src}.png`} width={info.w} height={info.h} {...common} />
      </picture>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`${src}-${maior}.webp`} srcSet={srcSet} sizes={sizes} width={info.w} height={info.h} {...common} />
  );
}

export interface FotoDirigidaProps {
  /** Foto para telas estreitas (caminho-base). */
  estreita: string;
  /** Foto para telas amplas (caminho-base). */
  ampla: string;
  /** Largura (px) a partir da qual vale a foto ampla. */
  corte: number;
  alt: string;
  className?: string;
  priority?: boolean;
}

/** Direção de arte: um enquadramento para o celular e outro para telas amplas, cada um com o seu ponto focal. */
export function FotoDirigida({ estreita, ampla, corte, alt, className, priority = false }: FotoDirigidaProps) {
  const e = FOTOS[estreita];
  const a = FOTOS[ampla];
  if (!e || !a) return <Foto src={ampla} alt={alt} className={className} priority={priority} />;
  return (
    <picture style={{ display: 'contents' }}>
      <source media={`(min-width: ${corte}px)`} srcSet={conjuntoDe(ampla, a.larguras)} sizes="100vw" width={a.w} height={a.h} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${estreita}-${e.larguras[e.larguras.length - 1]}.webp`}
        srcSet={conjuntoDe(estreita, e.larguras)}
        sizes="100vw"
        width={e.w}
        height={e.h}
        alt={alt}
        className={className}
        decoding="async"
        loading={priority ? 'eager' : 'lazy'}
        draggable={false}
        suppressHydrationWarning
      />
    </picture>
  );
}
