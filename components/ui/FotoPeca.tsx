// Quadro de fotografia de uma peça: catálogo, sacola, miniaturas, painéis. Reserva a proporção antes do carregamento.
// Foto retangular preenche o quadro; recorte transparente fica inteiro, com respiro, sobre o fundo de estúdio.
// Peça sem fotografia mostra um quadro neutro "Sem foto" (só aparece em rascunhos e nos painéis internos).
import type { CSSProperties } from 'react';
import { Foto, fotoInfo } from './Foto';

export interface FotoPecaProps {
  /** Caminho-base da fotografia (ex.: "/fotos/camisa-de-linho/repouso") ou data URL enviada pelo painel. */
  src?: string;
  alt: string;
  /** Proporção do quadro (largura / altura), no formato do CSS. Padrão 2 / 3, o do catálogo. */
  proporcao?: string;
  /** Largura ocupada na tela, no formato do atributo sizes. */
  sizes?: string;
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Ponto focal da foto retangular (object-position). */
  foco?: string;
  /** Força o tratamento de recorte (imagem inteira, sem cortar). Por padrão vale o que o manifesto diz. */
  recorte?: boolean;
  /** Fundo do quadro: estúdio (padrão), linho ou nenhum. */
  fundo?: 'estudio' | 'linho' | 'nenhum';
}

export function FotoPeca({
  src,
  alt,
  proporcao = '2 / 3',
  sizes = '(min-width: 900px) 25vw, 50vw',
  priority = false,
  className,
  style,
  foco,
  recorte,
  fundo = 'estudio',
}: FotoPecaProps) {
  const inteira = recorte ?? fotoInfo(src)?.alfa ?? false;
  const classes = ['foto-peca', inteira ? 'foto-peca--recorte' : '', `foto-peca--${fundo}`, className ?? ''].filter(Boolean).join(' ');
  return (
    <span className={classes} style={{ aspectRatio: proporcao, ...style }}>
      {src ? (
        <Foto src={src} alt={alt} sizes={sizes} priority={priority} style={foco ? { objectPosition: foco } : undefined} />
      ) : (
        <span className="foto-peca__vazia" role={alt ? 'img' : undefined} aria-label={alt ? `${alt} (sem foto)` : undefined}>
          Sem foto
        </span>
      )}
    </span>
  );
}
