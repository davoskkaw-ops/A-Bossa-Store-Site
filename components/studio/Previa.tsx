'use client';

// Prévia da peça. No vídeo vertical, passa as fotos das cenas no tempo de cada uma: é a montagem que a equipe
// aprova, não um arquivo de vídeo. Por isso não há controle de som. No post e no anúncio, mostra a peça como ela
// aparece em cada canal, com o mesmo componente dos cartões da criação automática.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { Assinatura } from '@/components/site/Wordmark';
import type { ContentVersion } from '@/lib/data/types';
import { CHANNEL_LABEL } from '@/lib/domain/content';
import { quadrosDaPeca } from '@/lib/domain/enquadramento';
import { Icone } from './Icones';
import { FotoEnquadrada, PreviaDoCanal, tipoDePrevia } from './PreviaDoCanal';
import styles from './studio.module.css';

export interface CenaPrevia {
  src: string;
  label: string;
}

export function tempo(s: number): string {
  const n = Math.max(0, Math.floor(s));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

export function Previa({
  cenas,
  duracao,
  formato,
  canais,
  titulo,
  descricao,
  proporcao,
  alt,
  texto,
  capa,
  enquadramentos,
  miniaturas,
  ativa,
  aoEscolher,
}: {
  cenas: CenaPrevia[];
  /** Segundos. Só vale para vídeo. */
  duracao: number;
  formato: string;
  canais: string[];
  /** Título e descrição do anúncio. */
  titulo: string;
  descricao?: string;
  proporcao: string;
  alt: string;
  texto?: string;
  capa?: string;
  enquadramentos?: ContentVersion['enquadramentos'];
  /** Post e anúncio: fotos que podem ser escolhidas. */
  miniaturas: CenaPrevia[];
  ativa: number;
  aoEscolher?: (indice: number) => void;
}) {
  const video = formato === 'video_vertical';
  const quadro = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0);
  const [tocando, setTocando] = useState(false);
  const total = video ? Math.max(1, duracao) : 0;
  const passo = cenas.length ? total / cenas.length : total;
  const indice = video ? Math.min(cenas.length - 1, Math.floor(t / passo + 0.0001)) : ativa;

  useEffect(() => {
    setT((x) => Math.min(x, total));
  }, [total]);

  useEffect(() => {
    if (!tocando) return;
    let anterior = performance.now();
    const id = window.setInterval(() => {
      const agora = performance.now();
      const dt = (agora - anterior) / 1000;
      anterior = agora;
      setT((x) => Math.min(total, x + dt));
    }, 200);
    return () => window.clearInterval(id);
  }, [tocando, total]);

  useEffect(() => {
    if (tocando && t >= total) setTocando(false);
  }, [tocando, t, total]);

  function alternar() {
    if (!tocando && t >= total) setT(0);
    setTocando((x) => !x);
  }

  function telaCheia() {
    const el = quadro.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => undefined);
  }

  function setas(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const botoes = [...e.currentTarget.querySelectorAll('button')];
    const i = botoes.indexOf(document.activeElement as HTMLButtonElement);
    botoes[i + (e.key === 'ArrowRight' ? 1 : -1)]?.focus();
  }

  const lista = video ? cenas : miniaturas;
  const quadroDaFoto = quadrosDaPeca(formato, canais)[0]!;
  // Um anúncio que vai para o Google e para a Meta tem uma prévia para cada um.
  const anuncios = formato === 'anuncio' ? (['google_ads', 'meta_ads'] as const).filter((c) => canais.includes(c)) : [];

  return (
    <div className={styles.previa}>
      {video ? (
        <div ref={quadro} className={`${styles.quadro} ${styles.quadroVideo}`} style={{ aspectRatio: proporcao }}>
          {cenas.length === 0 && <FotoPeca alt={alt} proporcao={proporcao} className={styles.cena} />}
          {cenas.map((c, i) => (
            <div key={`${i}-${c.src}`} className={styles.cena} data-visivel={i === indice || undefined}>
              <FotoEnquadrada
                quadro="vertical"
                enquadramento={enquadramentos?.vertical}
                src={c.src}
                alt={i === indice ? `${alt}. ${c.label}` : ''}
                proporcao={proporcao}
                sizes="(min-width: 1000px) 480px, 92vw"
                priority={i === 0}
                style={{ width: '100%', height: '100%', aspectRatio: 'auto' }}
              />
            </div>
          ))}
          <Assinatura className={styles.marcaPrevia} />
          {(texto || (capa && indice === 0 && t < passo)) && (
            <p className={styles.textoPrevia}>{capa && indice === 0 ? capa : texto}</p>
          )}
          {cenas.length > 0 && (
            <div className={styles.controles}>
              <button type="button" className={styles.controle} onClick={alternar} aria-label={tocando ? 'Pausar prévia' : 'Reproduzir prévia'}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
                  <path d={tocando ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M6 3.500v17l14.500-8.500z'} />
                </svg>
              </button>
              <span className={styles.tempo}>
                {tempo(t)} / {tempo(total)}
              </span>
              <input
                type="range"
                className={styles.linhaTempo}
                min={0}
                max={total}
                step={0.5}
                value={t}
                aria-label="Posição na prévia"
                aria-valuetext={`${tempo(t)} de ${tempo(total)}, cena ${indice + 1}`}
                onChange={(e) => {
                  setTocando(false);
                  setT(Number(e.target.value));
                }}
              />
              <button type="button" className={styles.controle} onClick={telaCheia} aria-label="Ver em tela cheia">
                <Icone nome="tela" />
              </button>
            </div>
          )}
        </div>
      ) : (
        (anuncios.length ? anuncios : [undefined]).map((canal) => (
          <div key={canal ?? 'foto'} className={styles.previaCanal}>
            {anuncios.length > 1 && canal && <p>{CHANNEL_LABEL[canal]}</p>}
            <PreviaDoCanal
              tipo={tipoDePrevia(canal, formato)}
              src={cenas[0]?.src}
              alt={cenas[0] ? `${alt}. ${cenas[0].label}` : alt}
              titulo={titulo}
              descricao={descricao}
              texto={texto || capa}
              proporcao={proporcao}
              enquadramentos={enquadramentos}
              sizes="(min-width: 1000px) 480px, 92vw"
              priority
            />
          </div>
        ))
      )}

      {lista.length > 1 && (
        <ul className={styles.miniaturas} aria-label={video ? 'Cenas' : 'Fotos da peça'} onKeyDown={setas}>
          {lista.map((c, i) => (
            <li key={`${i}-${c.src}`}>
              <button
                type="button"
                className={styles.miniatura}
                aria-pressed={i === indice}
                aria-label={video ? `Cena ${i + 1}, ${tempo(i * passo)}: ${c.label}` : c.label}
                disabled={!video && !aoEscolher}
                onClick={() => {
                  if (video) {
                    setTocando(false);
                    setT(i * passo);
                  } else aoEscolher?.(i);
                }}
              >
                {/* A miniatura da foto na tela acompanha o enquadramento; as outras fotos ainda não têm um. */}
                <FotoEnquadrada quadro={quadroDaFoto} enquadramento={video || i === indice ? enquadramentos?.[quadroDaFoto] : undefined} src={c.src} alt="" proporcao="4 / 5" foco="50% 50%" sizes="96px" />
                {video && <span>{tempo(i * passo)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
