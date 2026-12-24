// Prévia de um destaque da abertura: a mesma cena da página inicial (as mesmas classes e contas de home.module.css),
// montada no tamanho real de cada tela e reduzida. Assim o recorte visto aqui é o que a loja mostra.
import type { CSSProperties } from 'react';
import { PalavraMonumental } from '@/components/site/Wordmark';
import { varsDoItem } from '@/components/store/HeroSequence';
import cena from '@/components/store/home.module.css';
import { Foto, fotoInfo } from '@/components/ui/Foto';
import type { PosicaoFoto } from '@/lib/data/types';
import cls from './admin.module.css';

export type TelaDaAbertura = 'desktop' | 'mobile';

/** Janela representada, já sem o cabeçalho, com os limites que a abertura usa em cada tela (home.module.css). */
const TELAS: Record<TelaDaAbertura, { largura: number; palco: number; larguraDaPeca: number; k: number }> = {
  desktop: { largura: 1440, palco: 808, larguraDaPeca: 662, k: 0.15 },
  mobile: { largura: 390, palco: 772, larguraDaPeca: 234, k: 0.1 },
};

export interface PecaDaCena {
  /** Recorte transparente (caminho-base). */
  src: string;
  escala?: number;
  fundeBase?: boolean;
}

export function CenaDaAbertura({ peca, alt, tela, recorte }: { peca?: PecaDaCena; alt: string; tela: TelaDaAbertura; recorte: PosicaoFoto }) {
  const t = TELAS[tela];
  const info = fotoInfo(peca?.src);
  // A janela da gestão não é a tela representada: as duas posições recebem o valor da tela mostrada.
  const vars = varsDoItem({
    escala: peca?.escala ?? 1,
    proporcao: info ? info.w / info.h : 0.8,
    recorte: { desktop: recorte[tela], mobile: recorte[tela] },
  });
  const medidas = {
    '--n': 1,
    '--palco': `${t.palco}px`,
    '--larg-max': `${t.larguraDaPeca}px`,
    '--k': t.k,
    width: t.largura,
  } as CSSProperties;
  return (
    <figure className={cls.tela} data-tela={tela}>
      <div className={cls.cena}>
        <div className={`${cena.abertura} ${cls.cenaReal}`} style={medidas}>
          <div className={cena.palco}>
            <PalavraMonumental className={cena.palavra} />
            {peca && !peca.fundeBase ? <span className={cena.sombra} style={vars} aria-hidden="true" /> : null}
            {peca ? (
              <div className={`${cena.momento} ${peca.fundeBase ? cena.momentoFlutua : ''}`} style={vars}>
                <span className={`${cena.peca} ${peca.fundeBase ? cena.pecaFunde : ''}`}>
                  <Foto src={peca.src} alt={alt} sizes="180px" />
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <figcaption>{tela === 'desktop' ? 'Computador' : 'Celular'}</figcaption>
    </figure>
  );
}
