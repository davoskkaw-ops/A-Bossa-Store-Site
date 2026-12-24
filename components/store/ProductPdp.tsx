'use client';

// Primeira tela da peça: galeria e coluna de compra. A escolha (cor, tamanho, volume) fica aqui para que
// cor, fotos e disponibilidade acompanhem o item em foco, venha a troca da coluna ou do arrasto na galeria.
import { useMemo, useState, type CSSProperties } from 'react';
import { useCart } from '@/components/cart/CartProvider';
import type { TextosDoAviso } from '@/lib/data/types';
import { medidasDaColuna, ProductBuy, TEXTO_DA_ESCOLHA, type AvisoDeCompra, type CampoDeEscolha } from './ProductBuy';
import { ProductGallery } from './ProductGallery';
import {
  colorsOf,
  esgotamento,
  findVariant,
  missingChoice,
  selecaoComOpcoesUnicas,
  selectionAfterColorChange,
  type ProductView,
  type Selection,
} from './product-options';
import styles from './produto.module.css';

export function ProductPdp({
  product,
  threshold,
  isLoggedIn,
  favorited,
  email = '',
  avisosPedidos = [],
  textosDoAviso,
  envioDeEmail,
}: {
  product: ProductView;
  threshold: number;
  isLoggedIn: boolean;
  favorited: boolean;
  /** E-mail da conta de quem entrou, para o aviso de reposição. */
  email?: string;
  /** Variações (SKU) que a conta já pediu para ser avisada. */
  avisosPedidos?: string[];
  textosDoAviso: TextosDoAviso;
  /** O servidor tem envio de e-mail configurado. */
  envioDeEmail: boolean;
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

  const [emailDoAviso, setEmailDoAviso] = useState(email);
  const [pedidos, setPedidos] = useState<Record<string, string>>(() => Object.fromEntries(avisosPedidos.map((sku) => [sku, email])));

  const variante = findVariant(product, sel);
  const naSacola = !!variante && lines.some((l) => l.productId === product.id && l.variantId === variante.sku);

  /** Só a opção escolhida está esgotada: a mensagem fica junto dela. Peça ou cor inteira aparece ao lado do preço. */
  function avisoDeEsgotado(nova: Selection): AvisoDeCompra | null {
    if (esgotamento(product, nova) !== 'opcao') return null;
    const naCor = nova.color ? ` na cor ${nova.color}` : '';
    return nova.size
      ? { tom: 'alerta', texto: `O tamanho ${nova.size} está esgotado${naCor}.`, campo: 'tamanho' }
      : { tom: 'alerta', texto: `O volume ${nova.volume} está esgotado${naCor}.`, campo: 'volume' };
  }

  function escolherCor(cor: string) {
    if (cor === sel.color) return;
    // Se o tamanho escolhido não existir na nova cor, ele é desmarcado e a página explica.
    const r = selectionAfterColorChange(product, sel, cor);
    const nova = selecaoComOpcoesUnicas(product, r.selection);
    setSel(nova);
    setAviso(r.notice ? { tom: 'alerta', texto: r.notice, campo: 'tamanho' } : avisoDeEsgotado(nova));
    setFalta(null);
  }

  function escolherTamanho(size: string) {
    const nova = { ...sel, size };
    setSel(nova);
    setAviso(avisoDeEsgotado(nova));
    setFalta(null);
  }

  function escolherVolume(volume: string) {
    const nova = { ...sel, volume };
    setSel(nova);
    setAviso(avisoDeEsgotado(nova));
    setFalta(null);
  }

  function explicarInexistente(campo: 'tamanho' | 'volume', valor: string) {
    const nome = campo === 'tamanho' ? `O tamanho ${valor}` : `O volume ${valor}`;
    const naCor = campo === 'tamanho' && sel.color ? ` na cor ${sel.color}` : '';
    setAviso({ tom: 'alerta', texto: `${nome} não existe${naCor}.`, campo });
  }

  function pedirEscolha(campo: CampoDeEscolha, para: string) {
    setAviso({ tom: 'erro', texto: `Escolha ${TEXTO_DA_ESCOLHA[campo]} para ${para}.`, campo });
    setFalta((f) => ({ campo, vez: (f?.vez ?? 0) + 1 }));
  }

  function adicionar() {
    // A variação é confirmada antes de a sacola abrir.
    const campo = missingChoice(product, sel);
    if (campo) {
      pedirEscolha(campo, 'continuar');
      return;
    }
    if (!variante) {
      setAviso({ tom: 'erro', texto: 'Esta combinação não existe. Escolha outra opção.' });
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
        onInexistente={explicarInexistente}
        onAdicionar={adicionar}
        emailDoAviso={emailDoAviso}
        avisosPedidos={pedidos}
        textosDoAviso={textosDoAviso}
        envioDeEmail={envioDeEmail}
        onEmailDoAviso={setEmailDoAviso}
        onAvisoPedido={(sku, para) => setPedidos((p) => ({ ...p, [sku]: para }))}
        onAvisoSemEscolha={(campo) => pedirEscolha(campo, 'receber o aviso')}
      />
    </div>
  );
}
