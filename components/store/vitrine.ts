// O que a página inicial mostra, a partir do estado da loja. A prévia da gestão usa a mesma montagem com os rascunhos.
import { fotoInfo } from '@/components/ui/Foto';
import type { StoreState } from '@/lib/data/types';
import { DESTAQUES_DA_ABERTURA, recorteDoMomento } from '@/lib/domain/abertura';
import { posicaoFotoDe } from '@/lib/domain/framing';
import type { HeroItem } from './HeroSequence';
import type { LookView } from './LookExplorer';
import { reposicaoDosLooks, type ReposicaoNoLook } from './look-reposicao';
import { toProductView } from './product-options';

/** Largura dividida pela altura de uma foto do conjunto gerado. Foto enviada pelo painel usa a proporção indicada. */
function proporcaoDe(src: string, padrao: number): number {
  const info = fotoInfo(src);
  return info ? info.w / info.h : padrao;
}

export interface OpcoesDaVitrine {
  /** Prévia da gestão: troca a versão publicada pelo rascunho, onde houver. */
  rascunhos?: boolean;
  /** Prévia de um look: entra mesmo fora da loja. */
  look?: string;
  /** E-mail da conta de quem entrou, para o aviso de reposição das peças do look. */
  email?: string;
}

export interface Vitrine {
  heroes: HeroItem[];
  looks: LookView[];
  reposicao: ReposicaoNoLook;
}

export function montarVitrine(s: StoreState, { rascunhos = false, look, email }: OpcoesDaVitrine = {}): Vitrine {
  const published = (id: string) => s.products.find((p) => p.id === id && p.status === 'publicado');

  // Abertura: quatro momentos, na ordem da gestão. Momento sem recorte fotográfico não entra.
  const heroes: HeroItem[] = ((rascunhos && s.heroDraft) || s.hero)
    .filter((h) => h.published)
    .sort((a, b) => a.order - b.order)
    .flatMap((h) => {
      const p = published(h.productId);
      if (!p) return [];
      const recorte = recorteDoMomento(s, h, p);
      if (!recorte) return [];
      return [
        {
          id: h.id,
          name: p.name,
          slug: p.slug,
          alt: h.alt || p.name,
          src: recorte.src,
          proporcao: recorte.proporcao ?? proporcaoDe(recorte.src, 0.8),
          escala: recorte.escala ?? 1,
          fundeBase: recorte.fundeBase === true,
          recorte: posicaoFotoDe(h.objectPosition),
        },
      ];
    })
    .slice(0, DESTAQUES_DA_ABERTURA);

  const looks: LookView[] = s.looks
    .filter((l) => (l.published || l.id === look) && l.src)
    .sort((a, b) => a.order - b.order)
    .map((l) => {
      const versao = (rascunhos && l.draft) || l;
      return {
        id: l.id,
        title: versao.title,
        alt: versao.alt,
        src: l.src as string,
        proporcao: proporcaoDe(l.src as string, 0.42),
        corpoInteiro: l.corpoInteiro !== false,
        frame: versao.frame,
        frameMobile: versao.frameMobile,
        hotspots: versao.hotspots.flatMap((h) => {
          const p = published(h.productId);
          return p ? [{ n: h.n, x: h.x, y: h.y, mobile: h.mobile, color: h.color, thumb: h.thumb, product: toProductView(p) }] : [];
        }),
      };
    })
    .filter((l) => l.hotspots.length > 0);

  const pecas = looks.flatMap((l) => l.hotspots.map((h) => h.product.id));
  return { heroes, looks, reposicao: reposicaoDosLooks(s, pecas, email) };
}
