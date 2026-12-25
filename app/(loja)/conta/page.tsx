import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/lib/auth/session';
import type { Product } from '@/lib/data/types';
import { fotoPrincipal } from '@/lib/domain/fotos';
import { formatBRL } from '@/lib/domain/money';
import { DEPOIS_DA_CONFERENCIA } from '@/lib/domain/recebimento';
import { Foto, fotoInfo } from '@/components/ui/Foto';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { loadFavoriteProducts, loadOwnOrders, type OrderView } from '@/components/store/data';
import { RebuyButton } from '@/components/store/RebuyButton';
import styles from '@/components/store/conta.module.css';
import { Andamento, Destaque } from './Andamento';
import { formatarDia, fotoSolta, situacaoDoPedido } from './situacao';

export const metadata: Metadata = { title: 'Minha conta', robots: { index: false, follow: false } };

/**
 * Favorito na visão geral: quadro deitado com a foto ambientada da peça, como na referência do guia (página 15).
 * Peça sem foto ambientada aparece inteira sobre o fundo de estúdio, no mesmo quadro.
 */
function Favorito({ p }: { p: Product }) {
  const ambiente = p.images.find((i) => {
    const f = fotoInfo(i.src);
    return !!f && !f.alfa && f.w / f.h >= 1.4;
  });
  const foto = ambiente ?? fotoPrincipal(p.images);
  return (
    <li>
      <Link href={`/produto/${p.slug}`} className={styles.favorito}>
        <span className={styles.favoritoFoto} data-modo={ambiente ? 'ambiente' : 'peca'}>
          {foto?.src ? <Foto src={foto.src} alt="" sizes="(min-width: 700px) 30vw, 92vw" /> : null}
        </span>
        <span className={styles.favoritoNome}>{p.name}</span>
        <span className={styles.favoritoPreco}>{formatBRL(p.priceCents)}</span>
      </Link>
    </li>
  );
}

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
                ) : last.recebidoDiferente ? (
                  <>
                    <p className={styles.texto}>{DEPOIS_DA_CONFERENCIA}</p>
                    <Link href={`/conta/pedidos/${last.id}`} className="btn btn--primary">
                      Ver pedido
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href={`/conta/pedidos/${last.id}`} className="btn btn--primary">
                      {situacao.etapas === undefined || last.retirada ? 'Ver pedido' : 'Rastrear pedido'}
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
          <ul className={styles.favoritosAmbiente}>
            {favorites.slice(0, 3).map((p) => (
              <Favorito key={p.id} p={p} />
            ))}
          </ul>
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
