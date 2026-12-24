// Página da peça (prompt, seção 11): a primeira tela é a galeria com a coluna de compra; logo abaixo,
// "Detalhes da peça" e, quando houver dados, peças semelhantes, vistos recentemente e combinações.
import type { CSSProperties } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSessionUser } from '@/lib/auth/session';
import { BRAND } from '@/lib/config/brand';
import type { Product } from '@/lib/data/types';
import { availableCount, matchesDepartment } from '@/lib/domain/catalog';
import { Foto, fotoInfo } from '@/components/ui/Foto';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { categoryLabel, DEPARTMENT_LABEL } from '@/components/store/labels';
import { GradeDePecas } from '@/components/store/GradeDePecas';
import { ProductCard } from '@/components/store/ProductCard';
import { ProductPdp } from '@/components/store/ProductPdp';
import { RecentlyViewed, type RecentItem } from '@/components/store/RecentlyViewed';
import { fotosDoCartao } from '@/components/store/fotos-cartao';
import { toProductView } from '@/components/store/product-options';
import {
  loadAvisosPedidos,
  loadFavoriteIds,
  loadLooksWithProduct,
  loadPublishedProductBySlug,
  loadPublishedProducts,
  loadStoreSettings,
} from '@/components/store/data';
import { envioDeEmailConfigurado } from '@/lib/integrations/email-preview';
import styles from '@/components/store/produto.module.css';

type Params = Promise<{ slug: string }>;

interface FotoDosDetalhes {
  id: string;
  src: string;
  alt: string;
  /** Proporção da foto (largura / altura). */
  prop: number;
}

function ehRecorte(i: Product['images'][number]): boolean {
  return i.recorte ?? fotoInfo(i.src)?.alfa ?? false;
}

/**
 * Fotos que acompanham "Detalhes da peça": a peça no corpo e mais uma foto, quando existirem.
 * Ficam de fora os recortes e a foto que a primeira tela já mostra como principal de cada cor
 * (o recorte; sem recorte, a foto em repouso; sem ela, a primeira foto).
 */
function fotosDosDetalhes(images: Product['images']): FotoDosDetalhes[] {
  const fotos = images.filter((i): i is Product['images'][number] & { src: string } => typeof i.src === 'string' && i.src.length > 0);
  if (fotos.length === 0) return [];
  const cores = Array.from(new Set(fotos.map((f) => f.color).filter((c): c is string => !!c)));
  const grupos = cores.length > 0 ? cores.map((c) => fotos.filter((f) => f.color === c || !f.color)) : [fotos];
  const principais = new Set(
    grupos.map((g) => (g.find(ehRecorte) ?? g.find((f) => f.kind !== 'corpo') ?? g[0]).id),
  );
  // As fotos seguem a primeira cor da peça, a mesma que abre a página.
  const candidatas = fotos.filter(
    (f) => !ehRecorte(f) && !principais.has(f.id) && (!f.color || cores.length === 0 || f.color === cores[0]),
  );
  const ordenadas = [...candidatas.filter((f) => f.kind === 'corpo'), ...candidatas.filter((f) => f.kind !== 'corpo')].map(
    (f) => {
      const info = fotoInfo(f.src);
      return { id: f.id, src: f.src, alt: f.alt, prop: info ? info.w / info.h : 2 / 3 };
    },
  );
  // Duas fotos só lado a lado quando ambas são em pé; com uma foto deitada no par, fica a primeira.
  const [primeira, segunda] = ordenadas;
  if (!primeira) return [];
  return segunda && primeira.prop <= 1.05 && segunda.prop <= 1.05 ? [primeira, segunda] : [primeira];
}

/** Endereço público de uma foto da peça (para compartilhamento e dados estruturados). */
function imagemPublica(images: Product['images']): { url: string; width?: number; height?: number; alt: string } | undefined {
  const fotos = images.filter((i) => typeof i.src === 'string' && i.src.length > 0 && !i.src.startsWith('data:'));
  const escolhida = fotos.find((i) => !ehRecorte(i)) ?? fotos[0];
  if (!escolhida?.src) return undefined;
  const info = fotoInfo(escolhida.src);
  if (!info) return { url: escolhida.src, alt: escolhida.alt };
  const arquivo = info.alfa ? `${escolhida.src}.png` : `${escolhida.src}-${info.larguras[info.larguras.length - 1]}.webp`;
  return { url: arquivo, width: info.w, height: info.h, alt: escolhida.alt };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadPublishedProductBySlug(slug);
  if (!product) return { title: 'Peça não encontrada', robots: { index: false } };
  const description = product.description.slice(0, 160);
  const imagem = imagemPublica(product.images);
  return {
    title: product.name,
    description,
    alternates: { canonical: `/produto/${product.slug}` },
    openGraph: {
      title: `${product.name} · Bossa`,
      description,
      type: 'website',
      images: imagem ? [imagem] : undefined,
    },
  };
}

export default async function ProdutoPage({ params }: { params: Params }) {
  const { slug } = await params;
  const product = await loadPublishedProductBySlug(slug);
  if (!product) notFound();

  const [user, settings, all, looks] = await Promise.all([
    getSessionUser(),
    loadStoreSettings(),
    loadPublishedProducts(),
    loadLooksWithProduct(product.id),
  ]);
  const favoriteIds = user ? await loadFavoriteIds(user.id) : [];
  const avisosPedidos = user ? await loadAvisosPedidos(user.email, product.id) : [];
  const view = toProductView(product);

  // Só dados de vitrine vão ao navegador para "Vistos recentemente" (sem custo nem estoque interno).
  const recentItems: RecentItem[] = all.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    priceCents: p.priceCents,
    fotos: fotosDoCartao(p.images, p.name),
    esgotado: availableCount(p) === 0,
  }));

  // Peças semelhantes: primeiro a mesma categoria, depois o mesmo departamento (peças unissex aparecem nos dois)
  // e, quando esta peça é unissex, também o restante do vestuário.
  const outras = all.filter((p) => p.id !== product.id);
  const mesmaCategoria = outras.filter((p) => p.category === product.category);
  const mesmoDepartamento = outras.filter(
    (p) => p.category !== product.category && matchesDepartment(p, product.department),
  );
  const restoDoVestuario =
    product.unisex && product.department !== 'complementos'
      ? outras.filter(
          (p) => p.department !== 'complementos' && p.category !== product.category && !matchesDepartment(p, product.department),
        )
      : [];
  const related = [...mesmaCategoria, ...mesmoDepartamento, ...restoDoVestuario].slice(0, 4);

  const fotos = fotosDosDetalhes(product.images);
  const looksComFoto = looks.filter((l) => typeof l.src === 'string' && l.src.length > 0);

  // Ficha conforme a categoria: perfume fala da fragrância; vestuário, da composição e do caimento.
  const ehPerfume = product.category === 'perfume' || !!product.olfactoryFamily;
  const rotuloDetalhes = ehPerfume ? 'Fragrância' : product.fit ? 'Composição e detalhes' : 'Detalhes';

  const inStock = view.variants.some((v) => v.available > 0);
  const imagem = imagemPublica(product.images);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    brand: { '@type': 'Brand', name: product.brand },
    category: categoryLabel(product.category),
    image: imagem ? (imagem.url.startsWith('/') ? `${BRAND.siteUrl}${imagem.url}` : imagem.url) : undefined,
    offers: {
      '@type': 'Offer',
      url: `${BRAND.siteUrl}/produto/${product.slug}`,
      priceCurrency: BRAND.currency,
      price: (product.priceCents / 100).toFixed(2),
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    },
  };
  // Escapa "<" para que nenhum texto da peça feche a tag do script.
  const jsonLdText = JSON.stringify(jsonLd).replace(/</g, '\\u003c');

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText }} />

      <ProductPdp
        product={view}
        threshold={settings.lowStockThreshold}
        isLoggedIn={!!user}
        email={user?.email}
        avisosPedidos={avisosPedidos}
        textosDoAviso={settings.avisos}
        envioDeEmail={envioDeEmailConfigurado(process.env)}
        favorited={favoriteIds.includes(product.id)}
      />

      <div className={styles.continua}>
        <section className={styles.detalhes} data-fotos={fotos.length > 0 ? 'sim' : 'nao'} aria-labelledby="detalhes-peca">
          <div className={styles.detalhesTexto}>
            <div>
              <h2 id="detalhes-peca" className="h2">
                Detalhes da peça
              </h2>
              <p className={styles.descricao}>{product.description}</p>
            </div>

            <dl className={styles.ficha}>
              {product.details.length > 0 ? (
                <div className={styles.fichaLinha}>
                  <dt>{rotuloDetalhes}</dt>
                  <dd>
                    <ul className={styles.fichaLista}>
                      {product.details.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
              {product.olfactoryFamily ? (
                <div className={styles.fichaLinha}>
                  <dt>Família olfativa</dt>
                  <dd>{product.olfactoryFamily}</dd>
                </div>
              ) : null}
              {product.material ? (
                <div className={styles.fichaLinha}>
                  <dt>Material</dt>
                  <dd>{product.material}</dd>
                </div>
              ) : null}
              {product.diameterMm ? (
                <div className={styles.fichaLinha}>
                  <dt>Caixa</dt>
                  <dd>{product.diameterMm} mm</dd>
                </div>
              ) : null}
              {product.fit ? (
                <div className={styles.fichaLinha}>
                  <dt>Caimento</dt>
                  <dd>{product.fit}</dd>
                </div>
              ) : null}
              {product.care ? (
                <div className={styles.fichaLinha}>
                  <dt>Cuidados</dt>
                  <dd>{product.care}</dd>
                </div>
              ) : null}
              <div className={styles.fichaLinha}>
                <dt>Entrega</dt>
                <dd>
                  O frete é calculado pelo CEP informado na sacola. O prazo é confirmado após a aprovação do pagamento.
                  <Link href="/politicas/entregas" className={styles.fichaLink}>
                    Entregas
                  </Link>
                </dd>
              </div>
              <div className={styles.fichaLinha}>
                <dt>Trocas</dt>
                <dd>
                  Trocas de tamanho ou cor, quando houver estoque, são pedidas pela conta, em Meus pedidos.
                  <Link href="/politicas/trocas" className={styles.fichaLink}>
                    Trocas e devoluções
                  </Link>
                </dd>
              </div>
            </dl>
          </div>

          {fotos.length > 0 ? (
            <div className={styles.detalhesFotos}>
              {fotos.map((f) => (
                <FotoPeca
                  key={f.id}
                  src={f.src}
                  alt={f.alt}
                  proporcao={String(f.prop)}
                  recorte={false}
                  sizes={fotos.length > 1 ? '(min-width: 900px) 30vw, 46vw' : '(min-width: 900px) 52vw, 92vw'}
                  className={styles.detalhesFoto}
                  style={{ '--a': f.prop } as CSSProperties}
                />
              ))}
            </div>
          ) : null}
        </section>

        {related.length > 0 ? (
          <section className={styles.secao} aria-labelledby="pecas-semelhantes">
            <h2 id="pecas-semelhantes" className="h3">
              Peças semelhantes
            </h2>
            <GradeDePecas>
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </GradeDePecas>
          </section>
        ) : null}

        <RecentlyViewed currentSlug={product.slug} items={recentItems} />

        {looksComFoto.length > 0 ? (
          <section className={styles.secao} aria-labelledby="combinacoes">
            <h2 id="combinacoes" className="h3">
              Combinações
            </h2>
            <ul className={styles.looks} role="list">
              {looksComFoto.map((l) => (
                <li key={l.id}>
                  <Link href="/#looks" className={styles.lookCartao}>
                    <span className={styles.lookQuadro}>
                      <Foto src={l.src as string} alt={l.alt} sizes="(min-width: 1200px) 23vw, (min-width: 700px) 31vw, 47vw" />
                    </span>
                    <h3 className={styles.lookNome}>{l.title}</h3>
                    <p className={styles.lookMeta}>Peça {l.hotspotNumber} do look</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <nav aria-label="Caminho" className={styles.caminho}>
          <ol>
            <li>
              <Link href="/">Início</Link>
            </li>
            <li>
              <Link href={`/${product.department}`}>{DEPARTMENT_LABEL[product.department]}</Link>
            </li>
            <li aria-current="page">{product.name}</li>
          </ol>
        </nav>
      </div>
    </>
  );
}
