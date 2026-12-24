'use client';

// Primeira tela da peça: galeria e coluna de compra. A escolha (cor, tamanho, volume) fica aqui para que
// cor, fotos e disponibilidade acompanhem o item em foco, venha a troca da coluna ou do arrasto na galeria.
import { useMemo, useState, type CSSProperties } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import { medidasDaColuna, ProductBuy, type AvisoDeCompra, type CampoDeEscolha } from './ProductBuy';
import { ProductGallery } from './ProductGallery';
import {
  colorsOf,
  findVariant,
  missingChoice,
  selecaoComOpcoesUnicas,
  selectionAfterColorChange,
  volumesOf,
  type ProductView,
  type Selection,
} from './product-options';
import styles from './produto.module.css';

const TEXTO_DA_ESCOLHA: Record<CampoDeEscolha, string> = { cor: 'uma cor', tamanho: 'um tamanho', volume: 'um volume' };

export function ProductPdp({
  product,
  threshold,
  isLoggedIn,
  favorited,
}: {
  product: ProductView;
  threshold: number;
  isLoggedIn: boolean;
  favorited: boolean;
}) {
  const { add, lines } = useCart();
  const cores = useMemo(() => colorsOf(product), [product]);
  // Altura das opções desta peça: a galeria reserva o que sobra da primeira tela no celular.
  const reserva = useMemo(() => {
    const { blocos, corte } = medidasDaColuna(product);
    return { '--blocos': `${blocos}px`, '--corte': `${corte}px` } as CSSProperties;
  }, [product]);
  // Começa com a primeira cor e com as opções de valor único. Tamanho e volume com mais de uma opção ficam sem padrão.
  const [sel, setSel] = useState<Selection>(() => selecaoComOpcoesUnicas(product));
  const [aviso, setAviso] = useState<AvisoDeCompra | null>(null);
  const [falta, setFalta] = useState<{ campo: CampoDeEscolha; vez: number } | null>(null);

  const variante = findVariant(product, sel);
  const naSacola = !!variante && lines.some((l) => l.productId === product.id && l.variantId === variante.sku);

  function escolherCor(cor: string) {
    if (cor === sel.color) return;
    // Se o tamanho escolhido não existir na nova cor, ele é desmarcado e a página explica.
    const r = selectionAfterColorChange(product, sel, cor);
    setSel(selecaoComOpcoesUnicas(product, r.selection));
    setAviso(r.notice ? { tom: 'alerta', texto: r.notice, campo: 'tamanho' } : null);
    setFalta(null);
  }

  function escolherTamanho(size: string) {
    setSel({ ...sel, size });
    setAviso(null);
    setFalta(null);
  }

  function escolherVolume(volume: string) {
    setSel({ ...sel, volume });
    setAviso(null);
    setFalta(null);
  }

  function explicarIndisponivel(campo: 'tamanho' | 'volume', valor: string, motivo: 'esgotado' | 'inexistente') {
    const nome = campo === 'tamanho' ? `O tamanho ${valor}` : `O volume ${valor}`;
    const naCor = campo === 'tamanho' && sel.color ? ` na cor ${sel.color}` : '';
    setAviso({ tom: 'alerta', texto: motivo === 'esgotado' ? `${nome} está esgotado${naCor}.` : `${nome} não existe${naCor}.`, campo });
  }

  function adicionar() {
    // A variação é confirmada antes de a sacola abrir.
    const campo = missingChoice(product, sel);
    if (campo) {
      setAviso({ tom: 'erro', texto: `Escolha ${TEXTO_DA_ESCOLHA[campo]} para continuar.`, campo });
      setFalta((f) => ({ campo, vez: (f?.vez ?? 0) + 1 }));
      return;
    }
    if (!variante) {
      setAviso({ tom: 'erro', texto: 'Esta combinação não existe. Escolha outra opção.' });
      return;
    }
    if (variante.available <= 0) {
      const outra = volumesOf(product).length > 1 ? 'outro volume' : 'outra cor ou tamanho';
      setAviso({ tom: 'erro', texto: `Esta combinação está esgotada. Escolha ${outra}.` });
      return;
    }
    if (add(product.id, variante.sku, 1)) {
      const escolha = [product.name, sel.color, sel.size, sel.volume].filter(Boolean).join(' · ');
      setAviso({ tom: 'ok', texto: `Adicionado à sacola: ${escolha}.` });
    } else {
      setAviso({ tom: 'erro', texto: 'Não há unidades disponíveis agora.' });
    }
  }

  return (
    <div className={styles.pdp} style={reserva}>
      <ProductGallery name={product.name} images={product.images} colors={cores} color={sel.color} onColorChange={escolherCor} />
      <ProductBuy
        product={product}
        threshold={threshold}
        isLoggedIn={isLoggedIn}
        favorited={favorited}
        sel={sel}
        aviso={aviso}
        falta={falta}
        naSacola={naSacola}
        onCor={escolherCor}
        onTamanho={escolherTamanho}
        onVolume={escolherVolume}
        onIndisponivel={explicarIndisponivel}
        onAdicionar={adicionar}
      />
    </div>
  );
}
