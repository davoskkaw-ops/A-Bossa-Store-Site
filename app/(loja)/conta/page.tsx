import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import { fotoInfo } from '@/components/ui/Foto';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { loadFavoriteProducts, loadOwnOrders, type OrderView } from '@/components/store/data';
import { GradeDePecas } from '@/components/store/GradeDePecas';
import { ProductCard } from '@/components/store/ProductCard';
import { RebuyButton } from '@/components/store/RebuyButton';
import styles from '@/components/store/conta.module.css';
import { Andamento, Destaque } from './Andamento';
import { formatarDia, fotoSolta, situacaoDoPedido } from './situacao';

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false, follow: false } };

/** Peças do pedido em destaque: as duas primeiras, soltas sobre a superfície, e quantas ficaram de fora. */
function Pecas({ order }: { order: OrderView }) {
  const visiveis = order.items.slice(0, 2);
  const resto = order.items.slice(2).reduce((n, i) => n + i.qty, 0);
  return (
    <ul className={styles.pecas} aria-label="Peças do pedido">
      {visiveis.map((i, idx) => {
        const src = fotoSolta(i.src);
        const conteudo = (
          <>
            <FotoPeca
              src={src}
              alt=""
              proporcao="1 / 1"
              fundo="nenhum"
              sizes="(min-width: 700px) 220px, 120px"
              className={`${styles.pecaFoto} ${src && !fotoInfo(src)?.alfa ? styles.pecaFundida : ''}`}
            />
            <span className={styles.pecaNome}>
              {i.name}
              {i.qty > 1 ? ` (${i.qty})` : ''}
            </span>
          </>
        );
        return (
          <li key={`${i.name}-${idx}`} className={styles.peca}>
            {i.slug ? <Link href={`/produto/${i.slug}`}>{conteudo}</Link> : conteudo}
          </li>
        );
      })}
      {resto > 0 ? <li className={styles.resto}>e mais {resto === 1 ? 'uma peça' : `${resto} peças`}</li> : null}
    </ul>
  );
}

export default async function ContaPage() {
  const user = await requireUser('/conta');
  const [orders, favorites] = await Promise.all([loadOwnOrders(user.id), loadFavoriteProducts(user.id)]);
  const last = orders[0];
  const situacao = last ? situacaoDoPedido(last, new Date()) : null;

  return (
    <>
      <h1 className={`h1 ${styles.titulo}`}>Minha conta</h1>

      <section className={styles.pedido} aria-labelledby="ultimo-pedido">
        <h2 id="ultimo-pedido" className="h2">
          Último pedido
        </h2>
        {last && situacao ? (
          <>
            <p className={styles.pedidoLinha}>
              <span className={styles.numero}>#{last.number}</span>
              <Destaque situacao={situacao} />
              <time className={styles.data} dateTime={last.createdAt}>
                {formatarDia(last.createdAt)}
              </time>
            </p>
            <div className={styles.pedidoColunas}>
              <Pecas order={last} />
              <Andamento order={last} situacao={situacao}>
                {situacao.aguardaPagamento ? (
                  <>
                    <Link href={`/pedido/${last.id}`} className="btn btn--primary">
                      Concluir pagamento
                    </Link>
                    <Link href={`/conta/pedidos/${last.id}`} className={styles.link}>
                      Ver detalhes
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href={`/conta/pedidos/${last.id}`} className="btn btn--primary">
                      {situacao.etapas === undefined ? 'Ver pedido' : 'Rastrear pedido'}
                    </Link>
                    <RebuyButton orderId={last.id} />
                  </>
                )}
              </Andamento>
            </div>
          </>
        ) : (
          <div className={styles.vazio} style={{ marginTop: 12 }}>
            <p>Você ainda não fez pedidos. Quando fizer, o andamento e o rastreio aparecem aqui.</p>
            <Link href="/novidades" className="btn btn--primary">
              Ver novidades
            </Link>
          </div>
        )}
      </section>

      <section className={styles.favoritos} aria-labelledby="seus-favoritos">
        <div className={styles.cabecalhoSecao}>
          <h2 id="seus-favoritos" className="h2">
            Seus favoritos
          </h2>
          {favorites.length > 0 ? (
            <Link href="/conta/favoritos" className={styles.link}>
              Ver todos
            </Link>
          ) : null}
        </div>
        {favorites.length > 0 ? (
          <GradeDePecas className={styles.favoritosGrade}>
            {favorites.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </GradeDePecas>
        ) : (
          <div className={styles.vazio}>
            <p>Nenhuma peça salva. Toque no coração na página de uma peça para guardar aqui.</p>
            <Link href="/feminino" className={styles.link}>
              Ver o catálogo
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
