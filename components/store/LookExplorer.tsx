'use client';

// Look interativo (prompt, seções 07 e 08). Na chegada a fotografia ocupa a largura toda: figura central nítida,
// vizinhas menores e desfocadas. Os números abrem "Neste look": a foto cede espaço (56/44) e o painel lista todas
// as peças. No celular o painel sobe da base da janela. Trocar de look limpa só a seleção temporária.
import dynamic from 'next/dynamic';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { Foto, fotoInfo } from '@/components/ui/Foto';
import { formatBRL } from '@/lib/domain/money';
import { fotoPrincipal } from '@/lib/domain/fotos';
import { enquadramentoDaTela, pontoNoPalco, transformDoEnquadramento } from '@/lib/domain/framing';
import type { Enquadramento } from '@/lib/data/types';
import { swatchFor } from './labels';
import { ordemDoPainel } from './look-ordem';
import type { ReposicaoNoLook } from './look-reposicao';
import {
  SELECAO_VAZIA,
  avisoDaTroca,
  confirmarPecas,
  corInicial,
  diferencaDaVariante,
  escolherEsgotada,
  escolherNaPeca,
  focarPeca,
  incluirPeca,
  linhaParaTrocar,
  pecaDaAcao,
  retirarPeca,
  selecaoInicial,
  tocarPeca,
  type SelecaoDoLook,
} from './look-selecao';
import {
  colorsOf,
  esgotamento,
  findVariant,
  missingChoice,
  selecaoComOpcoesUnicas,
  selectionAfterColorChange,
  sizesOf,
  volumesOf,
  type ProductView,
  type Selection,
} from './product-options';
import styles from './home.module.css';

// Só quem abre uma opção esgotada baixa o formulário do aviso.
const AvisoReposicao = dynamic(() => import('./AvisoReposicao').then((m) => m.AvisoReposicao));

export interface LookHotspotView {
  n: number;
  x: number;
  y: number;
  /** Posição para celular, quando a foto é enquadrada de outra forma. */
  mobile?: { x: number; y: number };
  /** Cor da peça na foto, escolhida na gestão. */
  color?: string;
  /** Miniatura da peça dentro da própria foto do look. */
  thumb?: string;
  product: ProductView;
}

export interface LookView {
  id: string;
  title: string;
  alt: string;
  /** Fotografia da composição (caminho-base). */
  src: string;
  /** Largura dividida pela altura da fotografia. */
  proporcao: number;
  /** false = a foto não mostra o corpo inteiro: a base se dissolve e a figura fica menor. */
  corpoInteiro: boolean;
  frame?: Enquadramento;
  frameMobile?: Enquadramento;
  hotspots: LookHotspotView[];
}

type Aviso = { tom: 'ok' | 'erro' | 'alerta'; texto: string } | null;

const ESCOLHA = { cor: 'uma cor', tamanho: 'um tamanho', volume: 'um volume' } as const;
const FALTA = { cor: 'a cor', tamanho: 'o tamanho', volume: 'o volume' } as const;
/** Distância do arrasto horizontal (px) que troca de look. */
const ARRASTO_TROCA = 56;
/** Altura da figura quando a foto mostra só parte do corpo, para a escala das pessoas combinar. */
const ALTURA_PARCIAL = 0.7;

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

function listar(nomes: string[]): string {
  if (nomes.length <= 1) return nomes.join('');
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/**
 * Telas em que o painel abre ao lado do look (56/44): computador e celular deitado.
 * A mesma condição está em home.module.css; mude as duas juntas.
 */
const PAINEL_AO_LADO = '(min-width: 900px), (min-width: 640px) and (orientation: landscape) and (max-height: 520px)';

/** Janela baixa: o look ocupa a janela inteira, e o topo do painel só aparece com o look no topo. */
const JANELA_BAIXA = '(max-height: 520px)';

/** Tela estreita: o painel sobe da base da janela. */
function useEstreita(): boolean {
  const [estreita, setEstreita] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(PAINEL_AO_LADO);
    const sincronizar = () => setEstreita(!mq.matches);
    sincronizar();
    mq.addEventListener('change', sincronizar);
    return () => mq.removeEventListener('change', sincronizar);
  }, []);
  return estreita;
}

/**
 * O CSS deixa a ação junto da linha aberta (painel ao lado da foto) ou presa à base do painel. A resposta vem da posição
 * calculada do próprio bloco, para o HTML seguir a tela sem repetir aqui as condições do CSS.
 */
function useAcaoJuntoDaLinha(acao: RefObject<HTMLDivElement | null>): boolean {
  const [junto, setJunto] = useState(false);
  useLayoutEffect(() => {
    const conferir = () => {
      if (acao.current) setJunto(window.getComputedStyle(acao.current).position === 'static');
    };
    conferir();
    window.addEventListener('resize', conferir);
    return () => window.removeEventListener('resize', conferir);
  }, [acao]);
  return junto;
}

function posicaoDe(d: number): 'centro' | 'esq' | 'dir' | 'fora-esq' | 'fora-dir' {
  if (d === 0) return 'centro';
  if (d === -1) return 'esq';
  if (d === 1) return 'dir';
  return d < 0 ? 'fora-esq' : 'fora-dir';
}

function IconeMais() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 2v10M2 7h10" />
    </svg>
  );
}

function IconeCerto() {
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true">
      <path d="M2.5 7.4l3 3 6-6.6" />
    </svg>
  );
}

/** inicial: look que a prévia da gestão abre no centro. */
export function LookExplorer({ looks, reposicao, inicial }: { looks: LookView[]; reposicao: ReposicaoNoLook; inicial?: string }) {
  const { lines, catalog, add, remove, openDrawer, closeDrawer } = useCart();
  // Com três looks ou mais, a chegada mostra o segundo no centro, com vizinhos dos dois lados (como "02 / 06" no guia).
  const [indice, setIndice] = useState(() => {
    const pedido = looks.findIndex((l) => l.id === inicial);
    if (pedido >= 0) return pedido;
    return looks.length >= 3 ? 1 : 0;
  });
  const [aberto, setAberto] = useState(false);
  const [expandido, setExpandido] = useState(false);
  const [selecao, setSelecao] = useState<SelecaoDoLook>(SELECAO_VAZIA);
  const { emEdicao, incluidas, selecoes } = selecao;
  const [aviso, setAviso] = useState<Aviso>(null);
  const [emailDoAviso, setEmailDoAviso] = useState(reposicao.email);
  const [pedidos, setPedidos] = useState<Record<string, string>>(() =>
    Object.fromEntries(reposicao.pedidos.map((sku) => [sku, reposicao.email])),
  );
  const estreita = useEstreita();

  const secao = useRef<HTMLElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const acao = useRef<HTMLDivElement>(null);
  const marcas = useRef<Record<number, HTMLButtonElement | null>>({});
  const linhas = useRef<Record<number, HTMLDivElement | null>>({});
  const ultimaMarca = useRef<number | null>(null);
  const gesto = useRef<{ x: number; y: number; ativo: boolean } | null>(null);
  const arrastou = useRef(false);
  /** Linha que o painel já trouxe à vista: ela só volta ao começo quando outra abre, e não a cada escolha. */
  const linhaMostrada = useRef<number | null>(null);
  /** Variação de cada produto que este painel pôs na sacola (código do produto: código da variação). */
  const postas = useRef<Record<string, string>>({});
  const acaoJuntoDaLinha = useAcaoJuntoDaLinha(acao);

  // A prévia leva direto ao look pedido. Uma âncora no endereço se perde quando a página chega em partes.
  useEffect(() => {
    if (inicial) secao.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [inicial]);

  const look = looks[Math.min(indice, looks.length - 1)];
  const selDe = useCallback(
    (h: LookHotspotView): Selection => selecoes[h.n] ?? selecaoInicial(h),
    [selecoes],
  );
  const naSacola = (h: LookHotspotView): boolean => {
    const v = findVariant(h.product, selDe(h));
    return !!v && lines.some((l) => l.productId === h.product.id && l.variantId === v.sku);
  };
  /** Outra variação da mesma peça que está na sacola e que "Adicionar à sacola" vai trocar. */
  const outraNaSacola = (h: LookHotspotView) =>
    linhaParaTrocar(lines, h.product.id, findVariant(h.product, selDe(h))?.sku, postas.current[h.product.id]);

  const fechar = useCallback((devolverFoco: boolean) => {
    setAberto(false);
    setExpandido(false);
    setAviso(null);
    if (devolverFoco && ultimaMarca.current !== null) {
      const alvo = marcas.current[ultimaMarca.current];
      window.requestAnimationFrame(() => alvo?.focus({ preventScroll: true }));
    }
  }, []);

  /** Leva o foco ao título do painel. Tenta por alguns quadros: o painel pode ainda estar oculto no primeiro. */
  function focarTitulo() {
    const tentar = (restam: number) => {
      const el = titulo.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      if (document.activeElement !== el && restam > 0) window.requestAnimationFrame(() => tentar(restam - 1));
    };
    window.requestAnimationFrame(() => tentar(5));
  }

  function irPara(i: number) {
    if (i < 0 || i >= looks.length || i === indice) return;
    // O vizinho e os números saem da página na troca. O foco passa para o palco, onde as setas continuam valendo.
    if (palco.current?.contains(document.activeElement)) palco.current.focus({ preventScroll: true });
    setIndice(i);
    // A seleção temporária do look anterior sai. A sacola continua como está.
    setSelecao(SELECAO_VAZIA);
    setAviso(null);
    setAberto(false);
    setExpandido(false);
    ultimaMarca.current = null;
  }

  /**
   * Abre a peça no painel como linha em edição. "+" inclui; o número e o nome abrem para consulta (tocarPeca).
   * As escolhas já feitas nas outras linhas não mudam.
   */
  function editar(n: number, via: 'marca' | 'nome' | 'mais') {
    const h = look.hotspots.find((x) => x.n === n);
    if (!h) return;
    if (via === 'marca') ultimaMarca.current = n;
    else if (ultimaMarca.current === null) ultimaMarca.current = n;
    setAviso(null);
    setSelecao((atual) => (via === 'mais' ? incluirPeca(atual, h) : tocarPeca(atual, h, aberto)));
    if (!aberto) {
      setAberto(true);
      if (estreita || window.matchMedia(JANELA_BAIXA).matches) {
        // No celular, o topo do look vai para baixo do cabeçalho: a roupa continua em contexto acima do painel e,
        // com o aparelho deitado, o título do painel não fica sob o cabeçalho.
        const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        secao.current?.scrollIntoView({ block: 'start', behavior: reduzido ? 'auto' : 'smooth' });
      }
      focarTitulo();
    } else if (via === 'nome') {
      // O botão do nome dá lugar às opções: o foco fica na linha que abriu.
      window.requestAnimationFrame(() => linhas.current[n]?.focus({ preventScroll: true }));
    }
  }

  function alternarInclusao(n: number) {
    setAviso(null);
    if (incluidas.includes(n)) {
      setSelecao((atual) => retirarPeca(atual, n));
      return;
    }
    editar(n, 'mais');
  }

  function escolher(h: LookHotspotView, proxima: Selection, nota?: string) {
    const semUnidades = esgotamento(h.product, proxima) !== null;
    setSelecao((atual) => (semUnidades ? escolherEsgotada : escolherNaPeca)(atual, h.n, proxima));
    // O formulário do aviso precisa de altura: no celular o painel abre inteiro.
    if (semUnidades) setExpandido(true);
    setAviso(nota ? { tom: 'alerta', texto: nota } : null);
  }

  /** Pediu o aviso sem dizer o tamanho ou o volume: a mensagem explica e o foco vai para a escolha. */
  function pedirEscolhaDoAviso(h: LookHotspotView, falta: keyof typeof FALTA) {
    setAviso({ tom: 'alerta', texto: `Escolha ${FALTA[falta]} de ${h.product.name} para receber o aviso.` });
    linhas.current[h.n]?.querySelector<HTMLElement>(`.${styles.tamanho}`)?.focus();
  }

  function adicionar() {
    const alvo = look.hotspots.filter((h) => incluidas.includes(h.n));
    if (alvo.length === 0) {
      setAviso({ tom: 'alerta', texto: 'Inclua ao menos uma peça para adicionar.' });
      return;
    }
    for (const h of alvo) {
      const sel = selDe(h);
      const falta = missingChoice(h.product, sel);
      if (falta) {
        setSelecao((atual) => focarPeca(atual, h));
        setAviso({ tom: 'alerta', texto: `Escolha ${FALTA[falta]} de ${h.product.name}.` });
        return;
      }
      const v = findVariant(h.product, sel);
      if (!v || v.available <= 0) {
        setSelecao((atual) => focarPeca(atual, h));
        setAviso({ tom: 'erro', texto: `${h.product.name}: esta combinação está esgotada. Escolha outra.` });
        return;
      }
    }
    const feitas: string[] = [];
    const trocas: string[] = [];
    const falhas: string[] = [];
    for (const h of alvo) {
      if (naSacola(h)) continue;
      const p = h.product;
      const v = findVariant(p, selDe(h));
      // A sacola confere o estoque de novo: sem unidade da variação nova, a que já está lá não sai.
      const disponivel = catalog.find((x) => x.id === p.id)?.variants.find((x) => x.sku === v?.sku)?.available ?? 0;
      if (!v || disponivel <= 0) {
        falhas.push(p.name);
        continue;
      }
      const antiga = outraNaSacola(h);
      const varianteAntiga = p.variants.find((x) => x.sku === antiga?.variantId);
      // Na troca, a quantidade que a pessoa deixou na sacola continua valendo.
      if (antiga) remove(p.id, antiga.variantId);
      add(p.id, v.sku, antiga?.qty ?? 1);
      postas.current[p.id] = v.sku;
      if (antiga && varianteAntiga) trocas.push(avisoDaTroca(p, varianteAntiga, v, antiga.qty));
      else feitas.push(p.name);
    }
    // Com uma troca ou uma falha, a sacola não abre por cima do aviso: a pessoa lê primeiro e abre a sacola pelo botão.
    if (trocas.length > 0 || falhas.length > 0) closeDrawer();
    if (falhas.length > 0) {
      setAviso({ tom: 'erro', texto: `Sem unidades disponíveis agora: ${listar(falhas)}.` });
      return;
    }
    setSelecao(confirmarPecas);
    const partes = feitas.length > 0 ? [...trocas, `Na sacola: ${listar(feitas)}.`] : trocas;
    if (partes.length > 0) setAviso({ tom: 'ok', texto: partes.join(' ') });
  }

  function retirarDaSacola(h: LookHotspotView, sku: string) {
    remove(h.product.id, sku);
    setAviso({ tom: 'ok', texto: `${h.product.name} saiu da sacola.` });
  }

  // Gesto horizontal troca o look. A rolagem vertical continua nativa (touch-action: pan-y no palco).
  function aoPressionar(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gesto.current = { x: e.clientX, y: e.clientY, ativo: false };
    arrastou.current = false;
  }

  function aoMover(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.ativo) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      g.ativo = true;
      arrastou.current = true;
      trilho.current?.classList.add(styles.lookTrilhoSolto);
    }
    const noLimite = (dx > 0 && indice === 0) || (dx < 0 && indice === looks.length - 1);
    trilho.current?.style.setProperty('--arrasto', `${Math.round(dx * (noLimite ? 0.25 : 0.7))}px`);
  }

  function aoSoltar(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return;
    trilho.current?.classList.remove(styles.lookTrilhoSolto);
    trilho.current?.style.setProperty('--arrasto', '0px');
    if (!g.ativo || e.type === 'pointercancel') return;
    const dx = e.clientX - g.x;
    if (dx <= -ARRASTO_TROCA) irPara(indice + 1);
    else if (dx >= ARRASTO_TROCA) irPara(indice - 1);
  }

  function aoTeclar(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      irPara(indice + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      irPara(indice - 1);
    }
  }

  // A linha em edição aparece inteira dentro do painel (só o painel rola, a página não). Quando não cabe inteira, vale
  // o começo dela, com a miniatura, o nome e o preço; com um aviso na tela, a parte de baixo, com a escolha que falta.
  useEffect(() => {
    const abriu = linhaMostrada.current !== emEdicao;
    linhaMostrada.current = aberto ? emEdicao : null;
    if (!aberto || emEdicao === null) return;
    const linha = linhas.current[emEdicao];
    if (!linha) return;
    let rolavel: HTMLElement | null = linha.parentElement;
    while (rolavel && rolavel !== secao.current) {
      const estilo = window.getComputedStyle(rolavel);
      if (/(auto|scroll)/.test(estilo.overflowY) && rolavel.scrollHeight > rolavel.clientHeight + 1) break;
      rolavel = rolavel.parentElement;
    }
    if (!rolavel || rolavel === secao.current) return;
    const caixa = rolavel.getBoundingClientRect();
    const alvo = linha.getBoundingClientRect();
    // Título e ação presos nas pontas da área que rola ocupam parte dela.
    const presa = (classe: string) => {
      const el = rolavel?.querySelector<HTMLElement>(`.${classe}`);
      return el && window.getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0;
    };
    const topo = caixa.top + presa(styles.painelTopo);
    const base = caixa.bottom - presa(styles.acao);
    const naoCabe = alvo.bottom - alvo.top > base - topo;
    if (naoCabe && !aviso) {
      if (abriu) rolavel.scrollTop += alvo.top - topo;
    } else if (naoCabe || alvo.bottom > base) rolavel.scrollTop += alvo.bottom - base;
    else if (alvo.top < topo) rolavel.scrollTop += alvo.top - topo;
  }, [aberto, emEdicao, incluidas, aviso]);

  // Esc fecha o painel e devolve o foco ao número.
  useEffect(() => {
    if (!aberto) return;
    const aoTeclarEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') fechar(true);
    };
    window.addEventListener('keydown', aoTeclarEsc);
    return () => window.removeEventListener('keydown', aoTeclarEsc);
  }, [aberto, fechar]);

  // Com o painel aberto, o Bento sai do caminho. No celular, o painel fecha quando o look sai da tela.
  useEffect(() => {
    const raiz = document.documentElement;
    if (!aberto) {
      raiz.removeAttribute('data-painel-look');
      return;
    }
    raiz.setAttribute('data-painel-look', 'aberto');
    const el = secao.current;
    let observador: IntersectionObserver | null = null;
    if (el && estreita && 'IntersectionObserver' in window) {
      observador = new IntersectionObserver(
        (entradas) => {
          if (entradas.some((x) => !x.isIntersecting)) fechar(false);
        },
        { threshold: 0 },
      );
      observador.observe(el);
    }
    return () => {
      observador?.disconnect();
      raiz.removeAttribute('data-painel-look');
    };
  }, [aberto, estreita, fechar]);

  const incluidasNoLook = look.hotspots.filter((h) => incluidas.includes(h.n));
  const total = incluidasNoLook.reduce((soma, h) => soma + h.product.priceCents, 0);
  const tudoNaSacola = incluidasNoLook.length > 0 && incluidasNoLook.every((h) => naSacola(h));
  // Com outra peça aberta só para consulta, o total diz o que o botão vai adicionar.
  const consultando = emEdicao !== null && !incluidas.includes(emEdicao);
  const mostrarTotal = incluidasNoLook.length > 1 || (consultando && incluidasNoLook.length === 1);
  const linhaDaAcao = pecaDaAcao(selecao, look.hotspots.map((h) => h.n));
  const abertaNoLook = look.hotspots.find((h) => h.n === emEdicao);
  // Só há uma opção esgotada aberta: no lugar de "Adicionar à sacola" vale o "Avisar quando voltar" da linha.
  const semCompra = incluidasNoLook.length === 0 && !!abertaNoLook && esgotamento(abertaNoLook.product, selDe(abertaNoLook)) !== null;
  const indiceDaAcao = Math.max(0, look.hotspots.findIndex((h) => h.n === linhaDaAcao));

  return (
    <section ref={secao} className={styles.look} aria-labelledby="titulo-looks" data-aberto={aberto ? 'true' : 'false'} id="looks">
      <h2 id="titulo-looks" className="sr-only">
        Looks
      </h2>

      <div className={styles.lookGrade}>
        <div
          ref={palco}
          className={styles.lookPalco}
          role="group"
          aria-roledescription="carrossel"
          aria-label="Looks. Use as setas para trocar de look."
          tabIndex={0}
          onKeyDown={aoTeclar}
          onPointerDown={aoPressionar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
        >
          <div ref={trilho} className={styles.lookTrilho}>
            {looks.map((l, i) => {
              const d = i - indice;
              const pos = posicaoDe(d);
              const central = d === 0;
              const enq = enquadramentoDaTela(l, estreita);
              const estilo = {
                ['--prop' as string]: l.proporcao,
                ['--alt' as string]: l.corpoInteiro ? 1 : ALTURA_PARCIAL,
              } as CSSProperties;
              return (
                <div
                  key={l.id}
                  className={styles.lookFigura}
                  data-pos={pos}
                  style={estilo}
                  inert={Math.abs(d) > 1}
                  aria-hidden={Math.abs(d) > 1 ? true : undefined}
                >
                  <div
                    className={`${styles.lookFoto} ${l.corpoInteiro ? '' : styles.lookFotoParcial}`}
                    style={{ transform: transformDoEnquadramento(enq) }}
                  >
                    <Foto
                      src={l.src}
                      alt={central ? l.alt : ''}
                      sizes="(min-width: 900px) 30vw, 50vw"
                      priority={false}
                    />
                  </div>

                  {central ? (
                    l.hotspots.map((h, k) => {
                      const ponto = pontoNoPalco(estreita && h.mobile ? h.mobile : { x: h.x, y: h.y }, enq);
                      const ativa = aberto && emEdicao === h.n;
                      return (
                        <button
                          key={h.n}
                          ref={(el) => {
                            marcas.current[h.n] = el;
                          }}
                          type="button"
                          className={styles.marca}
                          style={{ left: `${ponto.x * 100}%`, top: `${ponto.y * 100}%`, ['--i' as string]: k } as CSSProperties}
                          aria-pressed={ativa}
                          aria-label={`${h.n}, ${h.product.name}`}
                          onClick={(e) => {
                            // Depois de um arrasto, o clique do ponteiro não abre a peça. Enter e Espaço (detail 0) sempre abrem.
                            if (e.detail > 0 && arrastou.current) return;
                            editar(h.n, 'marca');
                          }}
                        >
                          <span className={styles.marcaPonto} aria-hidden="true">
                            {h.n}
                          </span>
                        </button>
                      );
                    })
                  ) : Math.abs(d) === 1 ? (
                    <button
                      type="button"
                      className={styles.lookVizinho}
                      aria-label={`Ver look ${doisDigitos(i + 1)}: ${l.title}`}
                      onClick={(e) => {
                        if (e.detail > 0 && arrastou.current) return;
                        irPara(i);
                      }}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>

          {looks.length > 1 ? (
            <p className={styles.lookContador}>
              <span aria-hidden="true">
                {doisDigitos(indice + 1)} / {doisDigitos(looks.length)}
              </span>
              <span className="sr-only" aria-live="polite">
                Look {indice + 1} de {looks.length}: {look.title}
              </span>
            </p>
          ) : null}
        </div>

        <aside
          className={styles.lookPainel}
          aria-labelledby="neste-look"
          aria-hidden={aberto ? undefined : true}
          inert={!aberto}
          data-expandido={expandido ? 'true' : 'false'}
        >
          <div className={styles.lookPainelDentro}>
            <button
              type="button"
              className={styles.painelPega}
              aria-expanded={expandido}
              aria-label={expandido ? 'Recolher painel' : 'Expandir painel'}
              onClick={() => setExpandido((v) => !v)}
            />
            <div className={styles.painelTopo}>
              <h3 id="neste-look" ref={titulo} tabIndex={-1} className={styles.painelTitulo}>
                Neste look
              </h3>
              <button type="button" className={styles.painelFechar} aria-label="Fechar Neste look" onClick={() => fechar(true)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className={styles.painelCorpo}>
              <div className={styles.painelLista}>
                {ordemDoPainel(
                  look.hotspots.map((h, k) => {
                    const p = h.product;
                    const sel = selDe(h);
                    const emLinha = emEdicao === h.n;
                    const incluida = incluidas.includes(h.n);
                    const esgotada = esgotamento(p, sel);
                    const falta = esgotada ? missingChoice(p, sel) : null;
                    const variante = findVariant(p, sel);
                    const cores = colorsOf(p);
                    const tamanhos = sizesOf(p, sel.color);
                    const volumes = volumesOf(p);
                    const corPadrao = corInicial(h);
                    const fotoDaCor = sel.color && sel.color !== corPadrao ? fotoPrincipal(p.images, sel.color) : undefined;
                    const foto = fotoDaCor?.src ?? h.thumb ?? fotoPrincipal(p.images, sel.color)?.src;
                    const recorte = fotoDaCor ? !!fotoDaCor.recorte : !h.thumb && !!fotoInfo(foto)?.alfa;
                    const resumo = [sel.color, sel.size, sel.volume].filter(Boolean).join(' · ');
                    const rotulo = `${h.n}. ${p.name}`;
                    const outra = outraNaSacola(h);
                    const varianteNaSacola = outra
                      ? p.variants.find((v) => v.sku === outra.variantId)
                      : naSacola(h)
                        ? findVariant(p, sel)
                        : undefined;
                    return (
                      <div
                        key={h.n}
                        ref={(el) => {
                          linhas.current[h.n] = el;
                        }}
                        className={styles.linha}
                        role="group"
                        tabIndex={-1}
                        aria-label={`${h.n}, ${p.name}`}
                        data-edicao={emLinha ? 'true' : 'false'}
                        data-primeira={k === 0 ? 'true' : 'false'}
                        style={{ order: k * 2 }}
                      >
                        <span className={`${styles.linhaFoto} ${recorte ? styles.linhaFotoRecorte : ''}`}>
                          {foto ? <Foto src={foto} alt="" sizes="(min-width: 900px) 150px, 27vw" /> : null}
                        </span>
  
                        <div className={styles.linhaCorpo}>
                          {!emLinha ? (
                            <button type="button" className={styles.linhaNome} onClick={() => editar(h.n, 'nome')}>
                              {rotulo}
                            </button>
                          ) : (
                            <p className={styles.linhaNome}>{rotulo}</p>
                          )}
                          <p className={styles.linhaPreco}>{formatBRL(p.priceCents)}</p>
  
                          {esgotada ? (
                            <p className={styles.linhaAviso}>
                              {esgotada === 'peca'
                                ? 'Esgotado'
                                : esgotada === 'cor'
                                  ? `Esgotado na cor ${sel.color}`
                                  : sel.size
                                    ? `Tamanho ${sel.size} esgotado`
                                    : `Volume ${sel.volume} esgotado`}
                            </p>
                          ) : null}
  
                          {!emLinha && incluida && resumo ? <p className={styles.linhaResumo}>{resumo}</p> : null}
  
                          {varianteNaSacola ? (
                            <p className={styles.linhaResumo}>
                              Na sacola{outra ? `: ${diferencaDaVariante(varianteNaSacola, sel)}` : ''} ·{' '}
                              <button
                                type="button"
                                className={styles.textoBotao}
                                aria-label={`Retirar ${p.name} da sacola`}
                                onClick={() => retirarDaSacola(h, varianteNaSacola.sku)}
                              >
                                Retirar
                              </button>
                            </p>
                          ) : null}
                        </div>
  
                        {emLinha ? (
                          <div className={styles.linhaOpcoes}>
                              {cores.length > 1 ? (
                                <fieldset className={`${styles.opcoes} ${styles.opcoesCor}`}>
                                  <legend className={styles.opcoesRotulo}>Cor · {sel.color}</legend>
                                  <div className={styles.cores}>
                                    {cores.map((c) => (
                                      <button
                                        key={c}
                                        type="button"
                                        className={styles.cor}
                                        aria-pressed={sel.color === c}
                                        aria-label={`Cor ${c}`}
                                        onClick={() => {
                                          const r = selectionAfterColorChange(p, sel, c);
                                          escolher(h, selecaoComOpcoesUnicas(p, r.selection), r.notice);
                                        }}
                                      >
                                        <span className={styles.corPonto} style={{ background: swatchFor(c) }} aria-hidden="true" />
                                      </button>
                                    ))}
                                  </div>
                                </fieldset>
                              ) : cores.length === 1 ? (
                                <p className={styles.linhaResumo}>Cor · {cores[0]}</p>
                              ) : null}
  
                              {tamanhos.length > 1 ? (
                                <fieldset className={styles.opcoes}>
                                  <legend className="sr-only">Tamanho de {p.name}</legend>
                                  <div className={styles.tamanhos}>
                                    {tamanhos.map((t) => {
                                      const v = findVariant(p, { ...sel, size: t });
                                      const fora = !v || v.available <= 0;
                                      return (
                                        <button
                                          key={t}
                                          type="button"
                                          className={styles.tamanho}
                                          aria-pressed={sel.size === t}
                                          disabled={!v}
                                          data-esgotado={v && fora ? '' : undefined}
                                          aria-label={fora ? `Tamanho ${t}, esgotado` : `Tamanho ${t}`}
                                          onClick={() => escolher(h, { ...sel, size: t })}
                                        >
                                          {t}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </fieldset>
                              ) : tamanhos.length === 1 ? (
                                <p className={styles.linhaResumo}>Tamanho · {tamanhos[0]}</p>
                              ) : null}
  
                              {volumes.length > 1 ? (
                                <fieldset className={styles.opcoes}>
                                  <legend className="sr-only">Volume de {p.name}</legend>
                                  <div className={styles.tamanhos}>
                                    {volumes.map((vol) => {
                                      const v = findVariant(p, { ...sel, volume: vol });
                                      const fora = !v || v.available <= 0;
                                      return (
                                        <button
                                          key={vol}
                                          type="button"
                                          className={styles.tamanho}
                                          aria-pressed={sel.volume === vol}
                                          disabled={!v}
                                          data-esgotado={v && fora ? '' : undefined}
                                          aria-label={fora ? `Volume ${vol}, esgotado` : `Volume ${vol}`}
                                          onClick={() => escolher(h, { ...sel, volume: vol })}
                                        >
                                          {vol}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </fieldset>
                              ) : volumes.length === 1 ? (
                                <p className={styles.linhaResumo}>Volume · {volumes[0]}</p>
                              ) : null}
  
                              {esgotada && (variante || falta) ? (
                                <AvisoReposicao
                                  productId={p.id}
                                  sku={falta ? undefined : variante?.sku}
                                  opcao={[sel.color, sel.size && `tamanho ${sel.size}`, sel.volume].filter(Boolean).join(', ')}
                                  faltaEscolher={falta ? ESCOLHA[falta] : undefined}
                                  email={emailDoAviso}
                                  onEmail={setEmailDoAviso}
                                  pedidoPara={variante ? pedidos[variante.sku] : undefined}
                                  onPedido={(sku, para) => setPedidos((atual) => ({ ...atual, [sku]: para }))}
                                  onFaltaEscolha={() => falta && pedirEscolhaDoAviso(h, falta)}
                                  textos={reposicao.textos}
                                  envioConfigurado={reposicao.envioConfigurado}
                                />
                              ) : null}
                          </div>
                        ) : null}
  
                        <button
                          type="button"
                          className={styles.linhaSinal}
                          aria-pressed={incluida}
                          aria-label={incluida ? `Retirar ${p.name} da seleção` : `Incluir ${p.name}`}
                          disabled={esgotada !== null}
                          onClick={() => alternarInclusao(h.n)}
                        >
                          <span className={styles.sinalCaixa}>{incluida ? <IconeCerto /> : <IconeMais />}</span>
                        </button>
                      </div>
                    );
                  }),
                  <div
                    key="acao"
                    ref={acao}
                    className={styles.acao}
                    style={{ ['--ordem' as string]: indiceDaAcao * 2 + 1 } as CSSProperties}
                    hidden={semCompra && !aviso}
                  >
                    {mostrarTotal ? (
                      <p className={styles.total}>
                        <span>
                          Total · {incluidasNoLook.length} {incluidasNoLook.length === 1 ? 'peça' : 'peças'}
                        </span>
                        <strong>{formatBRL(total)}</strong>
                      </p>
                    ) : null}
                    {semCompra ? null : tudoNaSacola ? (
                      <button type="button" className={`${styles.botao} ${styles.botaoClaro}`} onClick={openDrawer}>
                        Ver sacola
                      </button>
                    ) : (
                      <button type="button" className={styles.botao} onClick={adicionar}>
                        Adicionar à sacola
                      </button>
                    )}
                    <p
                      className={`${styles.aviso} ${aviso?.tom === 'erro' ? styles.avisoErro : ''}`}
                      role={aviso?.tom === 'erro' ? 'alert' : 'status'}
                      hidden={!aviso}
                    >
                      {aviso?.texto}
                    </p>
                  </div>,
                  acaoJuntoDaLinha ? indiceDaAcao : null,
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
