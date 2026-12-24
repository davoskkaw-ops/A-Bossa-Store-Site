'use client';

// Menu em tela cheia, opção B do guia (página 5; prompt, seção 04).
// Quatro destinos à esquerda ("Novidades" menor, "Feminino" e "Masculino" com a maior presença, "Complementos"
// médio) e um retrato contínuo à direita, sem moldura. A imagem acompanha o foco e o ponteiro.
// Ao escolher um destino, as subcategorias ocupam o mesmo espaço, com "Voltar" e "Ver tudo".
// Fechar por Esc, travar a rolagem, deixar o fundo inerte e devolver o foco ao ícone são cuidados do cabeçalho.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { categoryLabel } from '@/components/store/labels';
import { Foto } from '@/components/ui/Foto';
import type { SnapshotProduct } from '@/lib/domain/snapshot';
import { BarraPainel } from './BarraPainel';
import s from './menu.module.css';

type Chave = 'novidades' | 'feminino' | 'masculino' | 'complementos';
type ChaveFoto = 'blazer' | 'camisa' | 'camisa-cafe' | 'blazer-peca' | 'relogio' | 'perfume' | 'bolsa';

interface Imagem {
  /** Caminho-base da fotografia (public/fotos). */
  src: string;
  /**
   * retrato: preso ao topo do palco, sai pela base (o rosto mantém a mesma escala em todas).
   * peca: recorte inteiro, no centro. base: recorte que continua além da foto e sobe a partir da base.
   */
  tipo: 'retrato' | 'peca' | 'base';
  /** Foto com fundo próprio: o fundo claro se funde ao marfim. */
  fundir?: boolean;
}

// O palco tem a proporção do retrato do blazer, que o ocupa por inteiro. O enquadramento das outras fotos
// (escala e posição dentro do palco) fica em menu.module.css, pela chave de cada uma.
const IMAGENS: Record<ChaveFoto, Imagem> = {
  blazer: { src: '/fotos/blazer-de-linho/corpo', tipo: 'retrato', fundir: true },
  camisa: { src: '/fotos/looks/camisa', tipo: 'retrato' },
  'camisa-cafe': { src: '/fotos/camisa-de-linho/recorte-cafe', tipo: 'peca' },
  'blazer-peca': { src: '/fotos/blazer-de-linho/recorte', tipo: 'peca' },
  relogio: { src: '/fotos/relogio-aco/recorte', tipo: 'base' },
  perfume: { src: '/fotos/perfume-marfim-floral/recorte', tipo: 'peca' },
  bolsa: { src: '/fotos/bolsa-de-couro/recorte', tipo: 'peca' },
};

interface Destino {
  chave: Chave;
  rotulo: string;
  href: string;
  /** Tamanho na hierarquia da lista: p (0,535), g (1) ou m (0,758). */
  tam: 'p' | 'g' | 'm';
  foto: ChaveFoto;
}

const DESTINOS: Destino[] = [
  { chave: 'novidades', rotulo: 'Novidades', href: '/novidades', tam: 'p', foto: 'camisa' },
  { chave: 'feminino', rotulo: 'Feminino', href: '/feminino', tam: 'g', foto: 'blazer' },
  { chave: 'masculino', rotulo: 'Masculino', href: '/masculino', tam: 'g', foto: 'camisa-cafe' },
  { chave: 'complementos', rotulo: 'Complementos', href: '/complementos', tam: 'm', foto: 'relogio' },
];

interface Sub {
  rotulo: string;
  href: string;
  /** Categorias que o endereço filtra, em ordem alfabética e separadas por vírgula (para marcar o link ativo). */
  categorias: string;
  foto?: ChaveFoto;
}

// Roupas por tipo, na ordem em que aparecem no menu. Tipos fora da lista entram no fim.
const ORDEM_ROUPAS = ['camisa', 'camiseta', 'blusa', 'blazer', 'malha', 'jaqueta', 'calca', 'vestido'];
const FOTO_DA_ROUPA: Record<'feminino' | 'masculino', Record<string, ChaveFoto>> = {
  feminino: { camisa: 'camisa', blazer: 'blazer' },
  masculino: { camisa: 'camisa-cafe', blazer: 'blazer-peca' },
};
const GRUPOS_DE_COMPLEMENTOS: { rotulo: string; categorias: string[]; foto: ChaveFoto }[] = [
  { rotulo: 'Relógios', categorias: ['relogio'], foto: 'relogio' },
  { rotulo: 'Perfumes', categorias: ['perfume'], foto: 'perfume' },
  { rotulo: 'Acessórios', categorias: ['bolsa', 'cinto', 'acessorio'], foto: 'bolsa' },
];

function enderecoComCategorias(base: string, categorias: string[]): string {
  return `${base}?${categorias.map((c) => `categoria=${encodeURIComponent(c)}`).join('&')}`;
}

/**
 * Subcategorias de um destino, tiradas das peças publicadas: o menu nunca leva a uma lista vazia.
 * A regra de quem entra em cada departamento é a mesma do catálogo (lib/domain/catalog.ts): peça unissex
 * aparece em Feminino e em Masculino; Complementos é um departamento à parte.
 */
function subcategorias(destino: Destino, catalogo: SnapshotProduct[]): Sub[] {
  if (destino.chave === 'novidades') return [];

  if (destino.chave === 'complementos') {
    const presentes = new Set(catalogo.filter((p) => p.department === 'complementos').map((p) => p.category));
    const agrupadas = new Set(GRUPOS_DE_COMPLEMENTOS.flatMap((g) => g.categorias));
    const avulsas = Array.from(presentes).filter((c) => !agrupadas.has(c));
    return GRUPOS_DE_COMPLEMENTOS.map((g, i) => {
      const extras = i === GRUPOS_DE_COMPLEMENTOS.length - 1 ? avulsas : [];
      const categorias = [...g.categorias.filter((c) => presentes.has(c)), ...extras].sort();
      return { rotulo: g.rotulo, categorias, foto: g.foto };
    })
      .filter((g) => g.categorias.length > 0)
      .map((g) => ({
        rotulo: g.rotulo,
        href: enderecoComCategorias(destino.href, g.categorias),
        categorias: g.categorias.join(','),
        foto: g.foto,
      }));
  }

  const departamento = destino.chave;
  const presentes = new Set(
    catalogo
      .filter((p) => p.department !== 'complementos' && (p.department === departamento || p.unisex))
      .map((p) => p.category),
  );
  const ordenadas = [
    ...ORDEM_ROUPAS.filter((c) => presentes.has(c)),
    ...Array.from(presentes)
      .filter((c) => !ORDEM_ROUPAS.includes(c))
      .sort((a, b) => categoryLabel(a).localeCompare(categoryLabel(b), 'pt-BR')),
  ];
  return ordenadas.map((c) => ({
    rotulo: categoryLabel(c),
    href: enderecoComCategorias(destino.href, [c]),
    categorias: c,
    foto: FOTO_DA_ROUPA[departamento][c],
  }));
}

/**
 * Uma fotografia do palco. Avisa quando o arquivo terminou de carregar: a troca só acontece com a foto pronta,
 * então o retrato nunca pisca nem deixa o palco vazio numa conexão lenta.
 */
function Quadro({ chave, ativo, aoCarregar }: { chave: ChaveFoto; ativo: boolean; aoCarregar: (chave: ChaveFoto) => void }) {
  const quadro = useRef<HTMLDivElement>(null);
  const img = IMAGENS[chave];

  useEffect(() => {
    const el = quadro.current?.querySelector('img');
    if (!el) return;
    const pronta = () => aoCarregar(chave);
    if (el.complete) {
      pronta();
      return;
    }
    el.addEventListener('load', pronta);
    el.addEventListener('error', pronta);
    return () => {
      el.removeEventListener('load', pronta);
      el.removeEventListener('error', pronta);
    };
  }, [chave, aoCarregar]);

  return (
    <div
      ref={quadro}
      className={s.quadro}
      data-foto={chave}
      data-tipo={img.tipo}
      data-fundir={img.fundir ? 'true' : undefined}
      data-ativo={ativo ? 'true' : undefined}
    >
      <Foto
        src={img.src}
        alt=""
        priority={chave === 'blazer'}
        sizes="(min-width: 640px) and (min-aspect-ratio: 5/4) 52vw, (min-width: 620px) 620px, 100vw"
      />
    </div>
  );
}

function SetaVoltar() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function MenuPanel({ onClose }: { onClose: () => void }) {
  const { catalog } = useCart();
  const caminho = usePathname() ?? '';
  // O painel só existe no navegador (abre por clique): o endereço atual pode ser lido direto.
  const [categoriasAtuais] = useState(() =>
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).getAll('categoria').sort().join(','),
  );
  const [aberto, setAberto] = useState<Chave | null>(null);
  // foto: a que o foco ou o ponteiro pede. visivel: a última pedida que já terminou de carregar.
  const [foto, setFoto] = useState<ChaveFoto>('blazer');
  const [carregadas, setCarregadas] = useState<readonly ChaveFoto[]>([]);
  const [visivel, setVisivel] = useState<ChaveFoto | null>(null);
  const destinos = useRef<Partial<Record<Chave, HTMLElement | null>>>({});
  const titulo = useRef<HTMLHeadingElement>(null);
  const anterior = useRef<Chave | null>(null);

  const paginaAtual = DESTINOS.find((d) => caminho === d.href)?.chave ?? null;
  const destinoAberto = DESTINOS.find((d) => d.chave === aberto) ?? null;
  const subs = useMemo(() => (destinoAberto ? subcategorias(destinoAberto, catalog) : []), [destinoAberto, catalog]);

  // Fotos montadas: as dos quatro destinos desde a abertura (a troca não espera carregar); as das subcategorias
  // entram quando o nível abre. Uma vez montada, a foto fica até o menu fechar, para a troca ser sempre suave.
  const [fotos, setFotos] = useState<readonly ChaveFoto[]>(() => Array.from(new Set(DESTINOS.map((d) => d.foto))));
  useEffect(() => {
    const pedidas = [foto, ...subs.map((sub) => sub.foto).filter((c): c is ChaveFoto => c !== undefined)];
    setFotos((lista) => {
      const novas = pedidas.filter((c, i) => !lista.includes(c) && pedidas.indexOf(c) === i);
      return novas.length > 0 ? [...lista, ...novas] : lista;
    });
  }, [foto, subs]);

  const aoCarregar = useCallback((chave: ChaveFoto) => {
    setCarregadas((lista) => (lista.includes(chave) ? lista : [...lista, chave]));
  }, []);
  useEffect(() => {
    if (carregadas.includes(foto)) setVisivel(foto);
  }, [foto, carregadas]);

  // Ao abrir um nível, o foco vai para o título dele; ao voltar, retorna ao destino de origem.
  useEffect(() => {
    if (aberto) {
      anterior.current = aberto;
      titulo.current?.focus();
    } else if (anterior.current) {
      destinos.current[anterior.current]?.focus();
      anterior.current = null;
    }
  }, [aberto]);

  function abrir(d: Destino) {
    setFoto(d.foto);
    setAberto(d.chave);
  }

  return (
    <div className={s.painel} role="dialog" aria-modal="true" aria-label="Menu">
      <BarraPainel onClose={onClose} rotuloFechar="Fechar menu" comBusca focoInicial />

      <div className={s.corpo}>
        <nav className={s.nav} aria-label="Departamentos" data-nivel={destinoAberto ? 'sub' : 'raiz'}>
          {destinoAberto ? (
            <div className={s.sub} key={destinoAberto.chave}>
              <button type="button" className={s.voltar} onClick={() => setAberto(null)}>
                <SetaVoltar />
                <span>Voltar</span>
              </button>
              <h2 id="menu-nivel" ref={titulo} tabIndex={-1} className={s.subTitulo}>
                {destinoAberto.rotulo}
              </h2>
              {subs.length > 0 ? (
                <ul className={s.subLista} aria-labelledby="menu-nivel">
                  {subs.map((sub) => (
                    <li key={sub.href}>
                      <Link
                        href={sub.href}
                        className={s.subLink}
                        aria-current={paginaAtual === destinoAberto.chave && categoriasAtuais === sub.categorias ? 'page' : undefined}
                        onClick={onClose}
                        // Subcategoria sem foto própria mostra a do departamento, nunca a de outra subcategoria.
                        onMouseEnter={() => setFoto(sub.foto ?? destinoAberto.foto)}
                        onFocus={() => setFoto(sub.foto ?? destinoAberto.foto)}
                      >
                        {sub.rotulo}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Link
                href={destinoAberto.href}
                className={s.verTudo}
                aria-label={`Ver tudo em ${destinoAberto.rotulo}`}
                aria-current={paginaAtual === destinoAberto.chave && categoriasAtuais === '' ? 'page' : undefined}
                onClick={onClose}
                onMouseEnter={() => setFoto(destinoAberto.foto)}
                onFocus={() => setFoto(destinoAberto.foto)}
              >
                Ver tudo
              </Link>
            </div>
          ) : (
            <ul className={s.lista}>
              {DESTINOS.map((d) => {
                const comum = {
                  className: s.destino,
                  'data-tam': d.tam,
                  onMouseEnter: () => setFoto(d.foto),
                  onFocus: () => setFoto(d.foto),
                };
                return (
                  <li key={d.chave}>
                    {d.chave === 'novidades' ? (
                      // "Novidades" reúne os lançamentos numa lista só: leva direto a ela.
                      <Link
                        {...comum}
                        href={d.href}
                        ref={(el) => {
                          destinos.current[d.chave] = el;
                        }}
                        aria-current={paginaAtual === d.chave ? 'page' : undefined}
                        onClick={onClose}
                      >
                        {d.rotulo}
                      </Link>
                    ) : (
                      <button
                        {...comum}
                        type="button"
                        ref={(el) => {
                          destinos.current[d.chave] = el;
                        }}
                        aria-current={paginaAtual === d.chave ? 'true' : undefined}
                        onClick={() => abrir(d)}
                      >
                        {d.rotulo}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </nav>

        <div className={s.retrato} aria-hidden="true">
          <div className={s.palco}>
            {fotos.map((chave) => (
              <Quadro key={chave} chave={chave} ativo={chave === visivel} aoCarregar={aoCarregar} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
