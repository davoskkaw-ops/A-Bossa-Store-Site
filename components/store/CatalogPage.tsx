// Página de catálogo compartilhada (Feminino, Masculino, Novidades, Complementos e resultados da busca).
// Topo numa linha só: título à esquerda, contagem e ordenação próximas e "Filtrar" à direita; a grade vem
// logo abaixo (prompt, seção 10; guia, página 9). Filtros aplicados só aparecem quando existem.
// Filtros num formulário GET comum (o envio não depende de script), e a URL guarda o estado: ao voltar da peça,
// a pessoa encontra os mesmos filtros e a mesma linha da grade.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CloseIcon } from '@/components/site/Icons';
import type { Department, Product } from '@/lib/data/types';
import { PUBLICOS, filterCatalog } from '@/lib/domain/catalog';
import { CatalogoOrdenar } from './CatalogoOrdenar';
import { SelectField } from './Field';
import { GradeDePecas } from './GradeDePecas';
import { ProductCard } from './ProductCard';
import {
  activeFilterCount,
  catalogHref,
  catalogOptions,
  clearFilters,
  readCatalogQuery,
  removeFilter,
  toCatalogFilters,
  type CatalogQuery,
  type FilterKey,
} from './catalog-params';
import { PRICE_BANDS, SORT_OPTIONS, categoryLabel, swatchFor } from './labels';
import { PUBLICO_LABEL } from './publico';
import styles from './catalogo.module.css';

interface CatalogPageProps {
  base: string;
  title: string;
  department?: Department | 'novidades';
  products: Product[];
  params: Record<string, string | string[] | undefined>;
  emptyExtra?: ReactNode;
  /** Para onde "Voltar ao catálogo" leva quando a busca não tem resultado. */
  backHref?: string;
  /**
   * Rótulo e descrição acima da grade saíram da tela (a referência abre direto no título e nas peças).
   * Os dois campos continuam aceitos para não quebrar quem ainda os envia; não são exibidos.
   */
  eyebrow?: string;
  intro?: string;
}

interface Chip {
  key: string;
  label: string;
  href: string;
}

function buildChips(query: CatalogQuery, base: string): Chip[] {
  const chips: Chip[] = [];
  const multi: [FilterKey, string[], (v: string) => string][] = [
    ['categoria', query.categoria, categoryLabel],
    ['publico', query.publico, (v) => PUBLICO_LABEL[v as keyof typeof PUBLICO_LABEL] ?? v],
    ['marca', query.marca, (v) => `Marca ${v}`],
    ['tamanho', query.tamanho, (v) => `Tamanho ${v}`],
    ['cor', query.cor, (v) => `Cor ${v}`],
    ['volume', query.volume, (v) => `Volume ${v}`],
    ['familia', query.familia, (v) => `Família ${v}`],
    ['material', query.material, (v) => `Material ${v}`],
    ['diametro', query.diametro, (v) => `Diâmetro ${v} mm`],
  ];
  for (const [key, values, label] of multi) {
    for (const v of values) {
      chips.push({ key: `${key}-${v}`, label: label(v), href: catalogHref(base, removeFilter(query, key, v)) });
    }
  }
  if (query.preco) {
    const band = PRICE_BANDS.find((b) => b.id === query.preco);
    chips.push({ key: 'preco', label: band?.label ?? 'Faixa de preço', href: catalogHref(base, removeFilter(query, 'preco')) });
  }
  if (query.disponivel) {
    chips.push({ key: 'disponivel', label: 'Somente disponíveis', href: catalogHref(base, removeFilter(query, 'disponivel')) });
  }
  if (query.q) {
    chips.push({ key: 'q', label: `Busca: ${query.q}`, href: catalogHref(base, removeFilter(query, 'q')) });
  }
  return chips;
}

/** Ícone de ajuste (dois controles deslizantes), no traço dos demais ícones do site. */
function IconeAjuste() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 8h10.6M18 8h3M3 16h3M10.4 16H21" />
      <circle cx="15.8" cy="8" r="2.2" />
      <circle cx="8.2" cy="16" r="2.2" />
    </svg>
  );
}

function RotuloFiltrar({ ativos }: { ativos: number }) {
  return (
    <span className={styles.filtrarDentro}>
      <span className={styles.filtrarTexto}>
        Filtrar
        {ativos > 0 ? <span aria-hidden="true"> ({ativos})</span> : null}
      </span>
      {ativos > 0 ? (
        <span className="sr-only">{ativos === 1 ? ', 1 filtro aplicado' : `, ${ativos} filtros aplicados`}</span>
      ) : null}
      <IconeAjuste />
    </span>
  );
}

function Grupo({ legenda, largas, children }: { legenda: string; largas?: boolean; children: ReactNode }) {
  return (
    <fieldset className={styles.grupo}>
      <legend className={styles.legenda}>{legenda}</legend>
      <div className={largas ? `${styles.opcoes} ${styles.opcoesLargas}` : styles.opcoes}>{children}</div>
    </fieldset>
  );
}

function Marcar({
  name,
  value,
  checked,
  radio,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  radio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={styles.opcao}>
      <input type={radio ? 'radio' : 'checkbox'} name={name} value={value} defaultChecked={checked} />
      {children}
    </label>
  );
}

export function CatalogPage({ base, title, department, products, params, emptyExtra, backHref }: CatalogPageProps) {
  const query = readCatalogQuery(params);
  const options = catalogOptions(products, department);
  const results = filterCatalog(products, toCatalogFilters(query, department));
  const active = activeFilterCount(query);
  const chips = buildChips(query, base);
  const clearHref = catalogHref(base, clearFilters(query));
  const count = results.length;
  const contagem = `${count} ${count === 1 ? 'peça' : 'peças'}`;
  // No celular a contagem divide a linha com o título e "Filtrar": com filtros aplicados ela desce para a linha
  // dos filtros, e um título comprido ("Complementos") só deixa espaço para ela a partir de 360 px.
  const classesDaContagem = [
    styles.contagem,
    chips.length > 0 ? styles.contagemFiltrada : '',
    title.length > 10 ? styles.contagemTituloLongo : '',
  ]
    .filter(Boolean)
    .join(' ');

  // Endereço atual, sem a ordem: vira os campos ocultos da ordenação rápida e a chave do formulário de filtros.
  const semOrdem = catalogHref(base, { ...query, ordem: 'relevancia' });
  const ocultos = Array.from(new URLSearchParams(semOrdem.split('?')[1] ?? '').entries());
  const ordens = SORT_OPTIONS.map((o) => ({ id: o.id, label: o.label, href: catalogHref(base, { ...query, ordem: o.id }) }));

  return (
    <section className={styles.catalogo} aria-labelledby="catalogo-titulo">
      <div className={styles.topo}>
        <div className={styles.linhaTitulo}>
          <h1 id="catalogo-titulo" className={styles.titulo}>
            {title}
          </h1>
          <p className={classesDaContagem} role="status" aria-live="polite">
            {contagem}
          </p>
          <CatalogoOrdenar action={base} ocultos={ocultos} valor={query.ordem} opcoes={ordens} />
          <span className={styles.filtrarMolde} aria-hidden="true">
            <RotuloFiltrar ativos={active} />
          </span>
        </div>

        <details className={styles.filtro}>
          <summary className={styles.filtrar}>
            <RotuloFiltrar ativos={active} />
          </summary>
          <div className={styles.painel}>
            <form key={catalogHref(base, query)} method="get" action={base} aria-label="Filtrar e ordenar peças">
              {query.q ? <input type="hidden" name="q" value={query.q} /> : null}

              <div className={styles.ordenarNoPainel}>
                <SelectField id="ordem" name="ordem" label="Ordenar por" defaultValue={query.ordem}>
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className={styles.grupos}>
                {options.categories.length > 0 ? (
                  <Grupo legenda="Tipo">
                    {options.categories.map((c) => (
                      <Marcar key={c} name="categoria" value={c} checked={query.categoria.includes(c)}>
                        {categoryLabel(c)}
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                <Grupo legenda="Público">
                  {PUBLICOS.map((pb) => (
                    <Marcar key={pb} name="publico" value={pb} checked={query.publico.includes(pb)}>
                      {PUBLICO_LABEL[pb]}
                    </Marcar>
                  ))}
                </Grupo>

                {options.brands.length > 0 ? (
                  <Grupo legenda="Marca">
                    {options.brands.map((m) => (
                      <Marcar key={m} name="marca" value={m} checked={query.marca.includes(m)}>
                        {m}
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                {options.sizes.length > 0 ? (
                  <fieldset className={styles.grupo}>
                    <legend className={styles.legenda}>Tamanho</legend>
                    <div className={styles.tamanhos}>
                      {options.sizes.map((s) => (
                        <label key={s} className={styles.tamanho}>
                          <input type="checkbox" name="tamanho" value={s} defaultChecked={query.tamanho.includes(s)} />
                          <span>{s}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : null}

                {options.colors.length > 0 ? (
                  <Grupo legenda="Cor">
                    {options.colors.map((c) => (
                      <Marcar key={c} name="cor" value={c} checked={query.cor.includes(c)}>
                        <span className={styles.amostra} style={{ background: swatchFor(c) }} aria-hidden="true" />
                        {c}
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                {options.volumes.length > 0 ? (
                  <Grupo legenda="Volume">
                    {options.volumes.map((v) => (
                      <Marcar key={v} name="volume" value={v} checked={query.volume.includes(v)}>
                        {v}
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                {options.olfactoryFamilies.length > 0 ? (
                  <Grupo legenda="Família olfativa">
                    {options.olfactoryFamilies.map((f) => (
                      <Marcar key={f} name="familia" value={f} checked={query.familia.includes(f)}>
                        {f}
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                {options.materials.length > 0 ? (
                  <Grupo legenda="Material">
                    {options.materials.map((m) => (
                      <Marcar key={m} name="material" value={m} checked={query.material.includes(m)}>
                        {m}
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                {options.diameters.length > 0 ? (
                  <Grupo legenda="Diâmetro">
                    {options.diameters.map((d) => (
                      <Marcar key={d} name="diametro" value={d} checked={query.diametro.includes(d)}>
                        {d} mm
                      </Marcar>
                    ))}
                  </Grupo>
                ) : null}

                <Grupo legenda="Faixa de preço" largas>
                  <Marcar name="preco" value="" checked={query.preco === null} radio>
                    Qualquer preço
                  </Marcar>
                  {PRICE_BANDS.map((b) => (
                    <Marcar key={b.id} name="preco" value={b.id} checked={query.preco === b.id} radio>
                      {b.label}
                    </Marcar>
                  ))}
                </Grupo>

                <Grupo legenda="Disponibilidade" largas>
                  <Marcar name="disponivel" value="1" checked={query.disponivel}>
                    Somente disponíveis
                  </Marcar>
                </Grupo>
              </div>

              <div className={styles.acoes}>
                <button type="submit" className="btn btn--primary">
                  Aplicar filtros
                </button>
                {active > 0 ? (
                  <Link href={clearHref} className={styles.linkDiscreto}>
                    Limpar filtros
                  </Link>
                ) : (
                  // Nada aplicado ainda: só desfaz o que foi marcado no painel, sem sair da página.
                  <button type="reset" className={styles.linkDiscreto}>
                    Limpar filtros
                  </button>
                )}
              </div>
            </form>
          </div>
        </details>
      </div>

      {chips.length > 0 ? (
        <ul className={styles.aplicados} aria-label="Filtros aplicados">
          {/* No celular a contagem acompanha os filtros na mesma linha; o leitor de tela já a ouve no topo. */}
          <li className={styles.contagemAplicada} aria-hidden="true">
            {contagem}
          </li>
          {chips.map((c) => (
            <li key={c.key}>
              <Link href={c.href} className={styles.aplicado} aria-label={`Remover filtro: ${c.label}`}>
                <span className={styles.etiqueta}>
                  {c.label}
                  <CloseIcon />
                </span>
              </Link>
            </li>
          ))}
          {active > 0 ? (
            <li>
              <Link href={clearHref} className={styles.limpar}>
                Limpar todos
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}

      <div className={styles.resultado}>
        {count === 0 ? (
          <div className={styles.estado} role="status">
            <h2 className={styles.estadoTitulo}>Nenhuma peça encontrada</h2>
            <p className={styles.estadoTexto}>
              {active > 0
                ? 'Nenhuma peça combina com os filtros escolhidos. Remova um filtro ou limpe todos.'
                : query.q
                  ? `Não encontramos peças para “${query.q}”. Confira a grafia ou tente outro termo.`
                  : 'Ainda não há peças nesta seção.'}
            </p>
            <div className={styles.estadoAcoes}>
              {active > 0 ? (
                <Link href={clearHref} className="btn">
                  Limpar filtros
                </Link>
              ) : null}
              {backHref ? (
                <Link href={backHref} className={styles.linkDiscreto}>
                  Voltar ao catálogo
                </Link>
              ) : active === 0 ? (
                // Departamento ainda sem peças: não há filtro a limpar, então o caminho é o início da loja.
                <Link href="/" className={styles.linkDiscreto}>
                  Ir para o início
                </Link>
              ) : null}
            </div>
            {emptyExtra}
          </div>
        ) : (
          <GradeDePecas>
            {results.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                nivel={2}
                prioridade={i < 4}
                cor={query.cor.find((c) => p.variants.some((v) => v.color === c))}
              />
            ))}
          </GradeDePecas>
        )}
      </div>
    </section>
  );
}
