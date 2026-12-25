'use client';

// Abertura (prompt, seções 05 e 06): BOSSA em café ao fundo, de uma borda à outra, e um recorte transparente por vez
// no mesmo eixo. A rolagem nativa troca os momentos: o atual sobe e perde presença, o próximo entra por baixo.
// Sem temporizador, setas, miniaturas ou textos sobre a cena. A foto é o link para a peça.
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { PalavraMonumental } from '@/components/site/Wordmark';
import { Foto, precarregarFoto } from '@/components/ui/Foto';
import type { PosicaoFoto } from '@/lib/data/types';
import { varsDoRecorte } from '@/lib/domain/framing';
import styles from './home.module.css';

export interface HeroItem {
  id: string;
  name: string;
  slug: string;
  alt: string;
  /** Recorte transparente da peça (caminho-base). */
  src: string;
  /** Largura dividida pela altura do recorte: reserva o espaço antes do carregamento. */
  proporcao: number;
  /** Altura em relação à do blazer (1 = mesma altura). */
  escala: number;
  /** A foto de origem corta a peça na base: a borda inferior se dissolve e a peça não projeta sombra. */
  fundeBase: boolean;
  /** Recorte por tela definido pela gestão. */
  recorte: PosicaoFoto;
}

/** Largura do blazer na tela, a mesma de --larg-max em home.module.css; em janela baixa quem limita é a altura. */
const LARGURA_DA_PECA = '(min-width: 900px) min(46vw, 62vh), (min-aspect-ratio: 1/1) min(46vw, 62vh), (min-width: 600px) 52vw, 60vw';

/** A troca ocupa a metade central de cada trecho de rolagem; antes e depois dela a peça fica parada. */
const TROCA_INICIO = 0.25;
const TROCA_FIM = 0.75;
/** Deslocamento vertical da troca, em fração da altura do palco. */
const DESLOCA = 0.14;

function limite(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function suave(x: number): number {
  const t = limite(x);
  return t * t * (3 - 2 * t);
}

/** Momento com mais presença para um progresso fracionário (0 a n-1). */
export function momentoAtual(progresso: number, n: number): number {
  return Math.min(n - 1, Math.max(0, Math.floor(progresso + 0.5)));
}

/**
 * Presença de um momento conforme o progresso (em momentos, fracionário).
 * d >= 0: a peça já foi vista e sai (sobe e desaparece antes de a próxima dominar);
 * d < 0: a peça ainda vai entrar (vem de baixo e se acomoda no eixo).
 */
export function presenca(i: number, progresso: number, reduzido: boolean): { opacidade: number; y: number } {
  const d = progresso - i;
  if (reduzido) return { opacidade: d >= -0.5 && d < 0.5 ? 1 : 0, y: 0 };
  if (d >= 0) {
    const t = limite((d - TROCA_INICIO) / (TROCA_FIM - TROCA_INICIO));
    // A saída perde presença cedo: a 50% da troca resta só um vestígio dela.
    return { opacidade: 1 - suave(t / 0.7), y: -DESLOCA * suave(t) };
  }
  const t = limite((d + 1 - TROCA_INICIO) / (TROCA_FIM - TROCA_INICIO));
  // A entrada só domina depois disso e chega inteira a 75% da troca.
  return { opacidade: suave((t - 0.15) / 0.6), y: DESLOCA * (1 - suave(t)) };
}

export function varsDoItem(item: Pick<HeroItem, 'escala' | 'proporcao' | 'recorte'>): CSSProperties {
  return { '--escala': item.escala, '--prop': item.proporcao, ...varsDoRecorte(item.recorte) } as CSSProperties;
}

export function HeroSequence({ items }: { items: HeroItem[] }) {
  const n = Math.max(1, items.length);
  // A primeira peça é a imagem prioritária da página: o pedido sai junto com o estilo, sem esperar o corpo do HTML.
  if (items.length > 0) precarregarFoto(items[0].src, LARGURA_DA_PECA);
  const secao = useRef<HTMLElement>(null);
  const pecas = useRef<(HTMLDivElement | null)[]>([]);
  const sombras = useRef<(HTMLSpanElement | null)[]>([]);
  const [atual, setAtual] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let quadro = 0;
    let indice = -1;
    // Medidas lidas fora da rolagem (carga, redimensionamento, rotação). Na rolagem só entram contas e
    // mudanças de opacidade e transform: o layout não é recalculado a cada quadro.
    let topoDaSecao = 0;
    let topoFixo = 0;
    let alturaPalco = 1;
    let percurso = 1;

    const medir = () => {
      const el = secao.current;
      const palco = el?.firstElementChild as HTMLElement | null | undefined;
      if (!el || !palco) return;
      alturaPalco = palco.offsetHeight || 1;
      percurso = Math.max(1, el.offsetHeight - alturaPalco);
      topoFixo = parseFloat(window.getComputedStyle(palco).top) || 0;
      topoDaSecao = el.getBoundingClientRect().top + window.scrollY;
    };

    const desenhar = () => {
      quadro = 0;
      // Progresso pela posição real da seção: 0 no primeiro momento, n-1 no último.
      const rolado = window.scrollY + topoFixo - topoDaSecao;
      const progresso = n > 1 ? limite(rolado / percurso) * (n - 1) : 0;
      for (let i = 0; i < n; i++) {
        const { opacidade, y } = presenca(i, progresso, mq.matches);
        const peca = pecas.current[i];
        if (peca) {
          peca.style.opacity = opacidade.toFixed(3);
          peca.style.transform = y === 0 ? 'none' : `translate3d(0, ${(y * alturaPalco).toFixed(1)}px, 0)`;
          peca.style.visibility = opacidade < 0.005 ? 'hidden' : 'visible';
        }
        const sombra = sombras.current[i];
        if (sombra) sombra.style.opacity = opacidade.toFixed(3);
      }
      const proximo = momentoAtual(progresso, n);
      if (proximo !== indice) {
        indice = proximo;
        setAtual(proximo);
      }
    };
    const pedir = () => {
      if (!quadro) quadro = window.requestAnimationFrame(desenhar);
    };
    const remedir = () => {
      medir();
      pedir();
    };

    medir();
    desenhar();
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', remedir);
    window.addEventListener('orientationchange', remedir);
    window.addEventListener('pageshow', remedir);
    mq.addEventListener('change', pedir);
    const observador = 'ResizeObserver' in window ? new ResizeObserver(remedir) : null;
    if (observador && secao.current) observador.observe(secao.current);
    return () => {
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', remedir);
      window.removeEventListener('orientationchange', remedir);
      window.removeEventListener('pageshow', remedir);
      mq.removeEventListener('change', pedir);
      observador?.disconnect();
      if (quadro) window.cancelAnimationFrame(quadro);
    };
  }, [n]);

  return (
    <section
      ref={secao}
      id="abertura"
      className={styles.abertura}
      style={{ ['--n' as string]: n } as CSSProperties}
      aria-label="Abertura"
    >
      <div className={styles.palco}>
        <a href="#a-bossa" className={styles.pular}>
          Pular a abertura
        </a>

        <PalavraMonumental className={styles.palavra} />

        {items.length === 0 ? <p className={styles.aberturaVazia}>Peças em destaque em breve.</p> : null}

        {items.map((item, i) =>
          item.fundeBase ? null : (
            <span
              key={`sombra-${item.id}`}
              ref={(el) => {
                sombras.current[i] = el;
              }}
              className={styles.sombra}
              style={{ ...varsDoItem(item), opacity: i === 0 ? 1 : 0 }}
              aria-hidden="true"
            />
          ),
        )}

        {items.map((item, i) => {
          const ativo = i === atual;
          return (
            <div
              key={item.id}
              ref={(el) => {
                pecas.current[i] = el;
              }}
              className={`${styles.momento} ${item.fundeBase ? styles.momentoFlutua : ''}`}
              style={{ ...varsDoItem(item), opacity: i === 0 ? 1 : 0, zIndex: ativo ? 2 : 1 }}
              aria-hidden={ativo ? undefined : true}
              inert={!ativo}
            >
              <Link
                href={`/produto/${item.slug}`}
                className={`${styles.peca} ${item.fundeBase ? styles.pecaFunde : ''}`}
                tabIndex={ativo ? undefined : -1}
                draggable={false}
              >
                <Foto src={item.src} alt={item.alt} sizes={LARGURA_DA_PECA} priority={i === 0} podeEsperar={i > 0} />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
