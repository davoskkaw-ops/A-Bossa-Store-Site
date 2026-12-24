// Prévia parada de uma peça em cada canal. O cartão da criação automática e a tela de revisão usam este mesmo
// componente: o que a equipe aprova é o que o cartão mostra, com o mesmo recorte e o mesmo formato.
import type { CSSProperties } from 'react';
import { fotoInfo } from '@/components/ui/Foto';
import { FotoPeca } from '@/components/ui/FotoPeca';
import type { ContentVersion, EnquadramentoDaPeca, QuadroDaPeca } from '@/lib/data/types';
import { parseCenas } from '@/lib/domain/content';
import { estiloDoEnquadramento, QUADROS, type MedidaDaFoto } from '@/lib/domain/enquadramento';
import styles from './studio.module.css';

/** video: quadro de abertura; pesquisa: anúncio do Google; detalhe: anúncio da Meta; foto: post ou anúncio sem canal de anúncio. */
export type TipoDePrevia = 'video' | 'pesquisa' | 'detalhe' | 'foto';

export function tipoDePrevia(canal: string | undefined, formato: string): TipoDePrevia {
  if (formato === 'video_vertical') return 'video';
  if (formato !== 'anuncio') return 'foto';
  return canal === 'google_ads' ? 'pesquisa' : canal === 'meta_ads' ? 'detalhe' : 'foto';
}

/** Enquadramento de detalhe no anúncio da Meta, para as fotos em que a imagem inteira repetiria a do vídeo. */
const DETALHE: Record<string, string | undefined> = { '/fotos/camisa-de-linho/corpo': styles.detalhePunho };

/** Ponto focal de cada quadro enquanto ninguém ajusta o enquadramento. */
const FOCO: Record<QuadroDaPeca, string> = { vertical: '50% 50%', retrato: '50% 10%', quadrado: '50% 50%', horizontal: '50% 3%' };

/** Foto no quadro da peça: com o enquadramento guardado na versão ou, sem ele, com o recorte padrão do formato. */
export function FotoEnquadrada({
  quadro,
  enquadramento,
  src,
  proporcao = String(QUADROS[quadro].proporcao),
  foco,
  className = '',
  style,
  ...foto
}: {
  quadro: QuadroDaPeca;
  enquadramento?: EnquadramentoDaPeca;
  src?: string;
  alt: string;
  proporcao?: string;
  foco?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  if (src && enquadramento) {
    return (
      <FotoPeca
        {...foto}
        src={src}
        proporcao={proporcao}
        className={`${styles.enquadrada} ${className}`}
        style={{ ...style, ...estiloDoEnquadramento(enquadramento, fotoInfo(src)?.alfa ?? false) } as CSSProperties}
      />
    );
  }
  const detalhe = quadro === 'quadrado' && src && !foco ? DETALHE[src] : undefined;
  return <FotoPeca {...foto} src={src} proporcao={proporcao} foco={detalhe ? '0 100%' : (foco ?? FOCO[quadro])} className={`${detalhe ?? ''} ${className}`} style={style} />;
}

export function PreviaDoCanal({
  tipo,
  src,
  alt,
  titulo,
  descricao,
  texto,
  proporcao = '1 / 1',
  enquadramentos,
  sizes,
  priority,
  className = '',
}: {
  tipo: TipoDePrevia;
  src?: string;
  alt: string;
  /** Nome da peça ou título do anúncio. */
  titulo: string;
  descricao?: string;
  /** Texto escrito sobre a foto. */
  texto?: string;
  proporcao?: string;
  /** Enquadramentos guardados na versão. */
  enquadramentos?: ContentVersion['enquadramentos'];
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (tipo === 'pesquisa') {
    return (
      <div className={`${styles.anuncio} ${className}`} data-previa={tipo}>
        <p>
          <strong>Patrocinado</strong> · Bossa
        </p>
        <p className={styles.anuncioTitulo}>{titulo} | Bossa</p>
        <p>{descricao || 'Veja cores e tamanhos na loja.'}</p>
        <div className={styles.fotoDoAnuncio}>
          <FotoEnquadrada quadro="horizontal" enquadramento={enquadramentos?.horizontal} src={src} alt={alt} sizes={sizes} priority={priority} />
          {texto && <p className={styles.textoPrevia}>{texto}</p>}
        </div>
      </div>
    );
  }
  const quadro = tipo === 'video' ? 'vertical' : tipo === 'detalhe' || proporcao === '1 / 1' ? 'quadrado' : 'retrato';
  return (
    <div className={`${styles.quadroCanal} ${className}`} data-previa={tipo}>
      <FotoEnquadrada
        quadro={quadro}
        enquadramento={enquadramentos?.[quadro]}
        src={src}
        alt={alt}
        proporcao={proporcao}
        foco={tipo === 'detalhe' ? undefined : '50% 10%'}
        sizes={sizes}
        priority={priority}
      />
      {texto && <p className={styles.textoPrevia}>{texto}</p>}
    </div>
  );
}

export interface FotoComNome {
  id: string;
  src: string;
  label: string;
  recorte: boolean;
  medida: MedidaDaFoto;
}

/** Nome curto de uma cena, tirado da descrição da foto. */
export function nomeDaCena(label: string): string {
  return label.replace(/[;\n]+/g, ',').slice(0, 80).trim();
}

/** Cenas do vídeo com a foto de cada uma: a de mesmo nome ou, na falta dela, as fotos da peça em ordem. */
export function cenasDaPrevia(cenas: string, imagens: FotoComNome[], imagemId: string): { src: string; label: string }[] {
  const escolhida = imagens.find((i) => i.id === imagemId) ?? imagens[0];
  const ordenadas = escolhida ? [escolhida, ...imagens.filter((i) => i.id !== escolhida.id)] : [];
  const inteiras = ordenadas.filter((i) => !i.recorte);
  const fotos = inteiras.length ? inteiras : ordenadas;
  return parseCenas(cenas).flatMap((c, i) => {
    const foto = imagens.find((x) => nomeDaCena(x.label) === c) ?? fotos[i % Math.max(1, fotos.length)];
    return foto ? [{ src: foto.src, label: c }] : [];
  });
}
