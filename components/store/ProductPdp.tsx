'use client';

// Área de compra da peça: a cor escolhida em ProductBuy conduz a galeria.
import { useState } from 'react';
import { ProductBuy } from './ProductBuy';
import { ProductGallery } from './ProductGallery';
import type { ProductView } from './product-options';
import styles from './store.module.css';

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
  const [color, setColor] = useState<string | undefined>(undefined);
  return (
    <div className={styles.pdp}>
      <ProductGallery name={product.name} images={product.images} color={color} />
      <ProductBuy
        product={product}
        threshold={threshold}
        isLoggedIn={isLoggedIn}
        favorited={favorited}
        onColorChange={setColor}
      />
    </div>
  );
}
