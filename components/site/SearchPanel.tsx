'use client';

// Busca em tela cheia, aberta pela lupa (prompt, seção 04; guia, página 5).
// O campo recebe o foco ao abrir. Enquanto a pessoa digita aparecem, em grupos discretos, produtos (com uma
// miniatura fotográfica), marcas, categorias e termos próximos. Enter leva à página de resultados.
// Sem resultado: limpar a busca ou voltar ao catálogo. Falha ao carregar as peças é um aviso diferente.
// Fechar por Esc, travar a rolagem, deixar o fundo inerte e devolver o foco à lupa são cuidados do cabeçalho.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { categoryLabel } from '@/components/store/labels';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { buscarPecas, normalizeText } from '@/lib/domain/catalog';
import { formatBRL } from '@/lib/domain/money';
import type { SnapshotProduct } from '@/lib/domain/snapshot';
import { BarraPainel } from './BarraPainel';
import { CloseIcon, SearchIcon } from './Icons';
import { type Atalho, atalhoDaCategoria, atalhoDaMarca, atalhosDeSecao, atalhosProximos } from './busca-atalhos';
import s from './busca.module.css';

/** Quadro da miniatura (largura / altura): quase quadrado, como o das miniaturas da sacola. */
const PROPORCAO = '8 / 9';

/**
 * Ajustes da miniatura por fotografia. Cena deitada sobre a pedra: vale o recorte da própria peça, inteiro.
 * Foto em pé de peça comprida: o quadro mostra o alto da peça.
 */
const MINIATURA: Record<string, { src?: string; foco?: string }> = {
  '/fotos/relogio-aco/pedra': { src: '/fotos/relogio-aco/recorte' },
  '/fotos/perfume-marfim-floral/pedra': { src: '/fotos/perfume-marfim-floral/recorte' },
  '/fotos/vestido-midi/repouso': { foco: '50% 0%' },
  '/fotos/calca-de-alfaiataria/corpo': { foco: '50% 10%' },
};

function miniatura(p: SnapshotProduct): { src?: string; foco?: string } {
  const ajuste = p.src ? MINIATURA[p.src] : undefined;
  return { src: ajuste?.src ?? p.src, foco: ajuste?.foco };
}

function Atalhos({ itens, emLinha, onClose }: { itens: Atalho[]; emLinha?: boolean; onClose: () => void }) {
  return (
    <ul className={s.links} data-fluxo={emLinha ? 'linha' : undefined}>
      {itens.map((a) => (
        <li key={a.chave}>
          <Link href={a.href} className={s.link} onClick={onClose}>
            {a.rotulo}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SearchPanel({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { catalog } = useCart();
  const [query, setQuery] = useState('');
  const [semRede, setSemRede] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const sugestoes = useRef<HTMLDivElement>(null);

  const termo = query.trim().slice(0, 80);
  const hasQuery = normalizeText(query).length > 0;

  // Produtos por relevância, como na página de resultados. A lista rápida mostra os oito primeiros.
  const achadas = useMemo(() => buscarPecas(catalog, query), [catalog, query]);
  const results = achadas.slice(0, 8);
  const total = achadas.length;

  const brands = useMemo(() => {
    const q = normalizeText(query);
    const all = Array.from(new Set(catalog.map((p) => p.brand)));
    return all.filter((b) => q && normalizeText(b).includes(q)).slice(0, 4);
  }, [catalog, query]);

  // Sem texto, as primeiras categorias servem de sugestão. Com texto, as que combinam com ele.
  const categories = useMemo(() => {
    const all = Array.from(new Set(catalog.map((p) => p.category)));
    if (!hasQuery) return all.slice(0, 6);
    const q = normalizeText(query);
    return all.filter((c) => normalizeText(categoryLabel(c)).includes(q)).slice(0, 4);
  }, [catalog, query, hasQuery]);

  // O catálogo chega junto com a página. Se não chegou, a busca não tem onde procurar: isso é falha de
  // carregamento, não "nenhum resultado".
  const falhou = catalog.length === 0;
  const noResults = hasQuery && !falhou && total === 0;

  // Seção citada pelo termo ("masculino", "novidades"): com peças na lista, o link dela abre o grupo de categorias;
  // sem nenhuma peça, ele vai para "Você quis dizer", junto dos termos próximos.
  const secoes = useMemo(() => (hasQuery && !noResults ? atalhosDeSecao(query) : []), [query, hasQuery, noResults]);

  // Termos próximos, sem repetir o que já aparece nos grupos de marcas e de categorias.
  const proximos = useMemo(
    () => (hasQuery ? atalhosProximos(catalog, query, [...secoes.map((a) => a.rotulo), ...categories, ...brands]) : []),
    [catalog, query, hasQuery, secoes, categories, brands],
  );

  useEffect(() => {
    const conferir = () => setSemRede(!navigator.onLine);
    conferir();
    window.addEventListener('online', conferir);
    window.addEventListener('offline', conferir);
    return () => {
      window.removeEventListener('online', conferir);
      window.removeEventListener('offline', conferir);
    };
  }, []);

  function enviar(e: FormEvent) {
    e.preventDefault();
    onClose();
    router.push(termo ? `/busca?q=${encodeURIComponent(termo)}` : '/busca');
  }

  function limpar() {
    setQuery('');
    campo.current?.focus();
  }

  // Setas: do campo para a primeira sugestão, entre sugestões e de volta ao campo. Tab continua valendo.
  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const itens = Array.from(sugestoes.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []);
    if (itens.length === 0) return;
    const foco = document.activeElement;
    const atual = itens.findIndex((el) => el === foco);
    if (e.key === 'ArrowDown') {
      if (foco === campo.current) itens[0].focus();
      else if (atual >= 0) itens[Math.min(atual + 1, itens.length - 1)].focus();
      else return;
    } else if (atual === 0) campo.current?.focus();
    else if (atual > 0) itens[atual - 1].focus();
    else return;
    e.preventDefault();
  }

  let situacao = '';
  if (noResults) situacao = `Nenhum resultado para “${termo}”.`;
  else if (hasQuery && total > 0) situacao = `${total} ${total === 1 ? 'peça' : 'peças'} para “${termo}”`;

  const temLateral = brands.length > 0 || categories.length > 0 || secoes.length > 0 || (proximos.length > 0 && !noResults);

  return (
    <div className={s.painel} role="dialog" aria-modal="true" aria-label="Busca">
      <BarraPainel onClose={onClose} rotuloFechar="Fechar busca" />

      <div className={s.conteudo} onKeyDown={aoTeclar}>
        <form action="/busca" method="get" role="search" onSubmit={enviar}>
          <label htmlFor="busca-input" className={s.rotulo}>
            O que você procura?
          </label>
          <div className={s.campo}>
            <input
              ref={campo}
              id="busca-input"
              name="q"
              type="text"
              className={s.entrada}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Camisa, perfume, relógio…"
              maxLength={80}
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              aria-describedby="busca-ajuda"
            />
            {query.length > 0 ? (
              <button type="button" className={s.limpar} aria-label="Limpar busca" onClick={limpar}>
                <CloseIcon />
              </button>
            ) : null}
            <button type="submit" className={s.enviar}>
              <SearchIcon />
              <span>Buscar</span>
            </button>
          </div>
          <p id="busca-ajuda" className="sr-only">
            As sugestões aparecem abaixo enquanto você digita. Use as setas para cima e para baixo para percorrer; Enter
            abre a página de resultados.
          </p>
        </form>

        <p className={s.situacao} data-vazio={noResults ? 'true' : undefined} role="status" aria-live="polite">
          {situacao}
        </p>

        {falhou ? (
          <div className={s.aviso} role="alert">
            <p>
              {semRede
                ? 'Você está sem conexão com a internet. Reconecte para buscar as peças.'
                : 'Não foi possível carregar as peças agora. Verifique a conexão e tente de novo.'}
            </p>
            <button type="button" className="btn" onClick={() => router.refresh()}>
              Tentar de novo
            </button>
          </div>
        ) : semRede ? (
          <p className={s.semRede} role="status">
            Sem conexão com a internet. As sugestões continuam; abrir uma peça depende da rede.
          </p>
        ) : null}

        {falhou ? null : (
          <div
            ref={sugestoes}
            className={s.grupos}
            data-duas={results.length > 0 || (noResults && temLateral) ? 'true' : undefined}
          >
            {results.length > 0 ? (
              <section aria-labelledby="busca-produtos">
                <h2 id="busca-produtos" className={s.grupoTitulo}>
                  Produtos
                </h2>
                <ul className={s.produtos}>
                  {results.map((p) => {
                    const foto = miniatura(p);
                    return (
                      <li key={p.id}>
                        <Link href={`/produto/${p.slug}`} className={s.produto} onClick={onClose}>
                          <FotoPeca
                            src={foto.src}
                            alt=""
                            proporcao={PROPORCAO}
                            sizes="64px"
                            foco={foto.foco}
                            className={s.miniatura}
                          />
                          <span className={s.produtoTexto}>
                            <span className={s.produtoNome}>{p.name}</span>
                            <span className={s.produtoMeta}>
                              {p.brand} · {categoryLabel(p.category)}
                            </span>
                          </span>
                          <span className={s.produtoPreco}>{formatBRL(p.priceCents)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <Link href={`/busca?q=${encodeURIComponent(termo)}`} className={s.verTodos} onClick={onClose}>
                  {total > results.length ? `Ver as ${total} peças` : 'Ver todos os resultados'}
                </Link>
              </section>
            ) : null}

            {noResults ? (
              <div className={s.vazio}>
                <p className={s.vazioTexto}>Confira a grafia ou tente outro termo.</p>
                {proximos.length > 0 ? (
                  <section aria-labelledby="busca-quis-dizer">
                    <h2 id="busca-quis-dizer" className={s.grupoTitulo}>
                      Você quis dizer
                    </h2>
                    <Atalhos itens={proximos} emLinha onClose={onClose} />
                  </section>
                ) : null}
                <div className={s.acoes}>
                  <button type="button" className="btn" onClick={limpar}>
                    Limpar busca
                  </button>
                  <Link href="/feminino" className={s.discreto} onClick={onClose}>
                    Voltar ao catálogo
                  </Link>
                </div>
              </div>
            ) : null}

            {temLateral ? (
              <div className={s.lateral}>
                {brands.length > 0 ? (
                  <section aria-labelledby="busca-marcas">
                    <h2 id="busca-marcas" className={s.grupoTitulo}>
                      Marcas
                    </h2>
                    <Atalhos itens={brands.map(atalhoDaMarca)} onClose={onClose} />
                  </section>
                ) : null}

                {categories.length > 0 || secoes.length > 0 ? (
                  <section aria-labelledby="busca-categorias">
                    <h2 id="busca-categorias" className={s.grupoTitulo}>
                      {hasQuery ? 'Categorias' : 'Sugestões'}
                    </h2>
                    <Atalhos itens={[...secoes, ...categories.map(atalhoDaCategoria)]} emLinha={!hasQuery} onClose={onClose} />
                  </section>
                ) : null}

                {proximos.length > 0 && !noResults ? (
                  <section aria-labelledby="busca-proximos">
                    <h2 id="busca-proximos" className={s.grupoTitulo}>
                      Termos próximos
                    </h2>
                    <Atalhos itens={proximos} onClose={onClose} />
                  </section>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
