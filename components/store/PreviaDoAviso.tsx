'use client';

// Prévia da gestão: "Avisar quando voltar" como na página da peça, antes e depois do pedido. Fica inerte para nenhum
// pedido de aviso nascer de uma prévia.
import type { TextosDoAviso } from '@/lib/data/types';
import { AvisoReposicao, type AvisoReposicaoProps } from './AvisoReposicao';
import styles from './institucional.module.css';

const NADA = () => {};
const EXEMPLO: Omit<AvisoReposicaoProps, 'textos' | 'pedidoPara' | 'envioConfigurado'> = {
  productId: 'exemplo',
  sku: 'exemplo',
  opcao: 'Marfim, tamanho GG',
  email: '',
  onEmail: NADA,
  onPedido: NADA,
  onFaltaEscolha: NADA,
};

export function PreviaDoAviso({ textos, envioDeEmail }: { textos: TextosDoAviso; envioDeEmail: boolean }) {
  return (
    <div className={styles.pagina}>
      <h1 className="h1">Avisar quando voltar</h1>
      {(['Antes do pedido', 'Depois do pedido'] as const).map((titulo, i) => (
        <section key={titulo} className={styles.bloco} aria-labelledby={`momento-${i}`}>
          <h2 id={`momento-${i}`} className="h3">{titulo}</h2>
          <div inert style={{ maxWidth: 420 }}>
            <AvisoReposicao
              {...EXEMPLO}
              textos={textos}
              pedidoPara={i === 1 ? 'nome@exemplo.com' : undefined}
              envioConfigurado={envioDeEmail}
            />
          </div>
        </section>
      ))}
    </div>
  );
}
