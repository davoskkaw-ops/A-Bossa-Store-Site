// Cartão de peça: um quadro 2 por 3 com a fotografia, o nome em serifa e o preço em Jost logo abaixo.
// Em repouso mostra a peça sozinha; no cursor ou no foco do teclado revela a segunda vista (a peça no corpo)
// sem mudar o tamanho do quadro. No toque, as duas fotos deslizam lado a lado e o toque simples abre a peça.
// Sem estado nem efeitos: serve tanto ao servidor (catálogo) quanto ao navegador (vistos recentemente).
import Link from 'next/link';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { formatBRL } from '@/lib/domain/money';
import type { FotoCartao, FotosCartao } from './fotos-cartao';
import styles from './catalogo.module.css';

export interface CartaoPecaProps {
  href: string;
  nome: string;
  precoCents: number;
  fotos: FotosCartao;
  esgotado?: boolean;
  /** Primeira fileira da tela: as fotos carregam com prioridade. */
  prioridade?: boolean;
  /** Nível do título do nome: 2 quando a grade vem logo abaixo do título da página; 3 dentro de uma seção. */
  nivel?: 2 | 3;
}

/** Largura do cartão na tela: duas colunas no celular, três a partir de 700 px e quatro a partir de 1200 px. */
const TAMANHOS = '(min-width: 1200px) 23vw, (min-width: 700px) 31vw, 47vw';

function classes(...nomes: (string | false | undefined)[]): string {
  return nomes.filter(Boolean).join(' ');
}

function Vista({ foto, segunda, prioridade }: { foto: FotoCartao; segunda?: boolean; prioridade?: boolean }) {
  return (
    <FotoPeca
      src={foto.src}
      // A segunda vista repete a peça já descrita pela primeira foto e pelo nome: fica fora da leitura de tela.
      alt={segunda ? '' : foto.alt}
      sizes={TAMANHOS}
      priority={prioridade && !segunda}
      foco={foto.modo === 'cobre' ? foto.foco : undefined}
      className={classes(
        styles.vista,
        segunda && styles.segunda,
        foto.modo === 'inteira' && styles.inteira,
        foto.modo === 'inteira' && (foto.larga ? styles.inteiraLarga : styles.inteiraAlta),
        foto.modo === 'recorte' && foto.naBase && styles.naBase,
      )}
    />
  );
}

export function CartaoPeca({ href, nome, precoCents, fotos, esgotado = false, prioridade = false, nivel = 3 }: CartaoPecaProps) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  const { repouso, segunda } = fotos;
  return (
    <li className={styles.cartao}>
      <Link href={href} className={styles.cartaoLink}>
        <span className={classes(styles.quadro, segunda && styles.quadroDuplo)}>
          {repouso ? (
            <Vista foto={repouso} prioridade={prioridade} />
          ) : (
            <FotoPeca alt={nome} className={styles.vista} />
          )}
          {repouso && segunda ? <Vista foto={segunda} segunda /> : null}
        </span>
        <Titulo className={styles.nome}>{nome}</Titulo>
        <p className={styles.preco}>
          {formatBRL(precoCents)}
          {esgotado ? (
            <>
              {' '}
              <span className={styles.esgotado}>Esgotado</span>
            </>
          ) : null}
        </p>
      </Link>
    </li>
  );
}
