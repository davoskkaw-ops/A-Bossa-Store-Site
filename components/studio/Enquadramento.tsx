'use client';

// Enquadramento da peça no editor, um grupo de campos para cada quadro em que ela aparece. É o mesmo controle do
// recorte da vitrine: 50 deixa a peça no eixo. A prévia muda junto e os limites mantêm a peça no quadro.
import { useId, useState, type InputHTMLAttributes } from 'react';
import { TextField } from '@/components/store/Field';
import type { ContentVersion, EnquadramentoDaPeca, QuadroDaPeca } from '@/lib/data/types';
import { dentroDosLimites, efeitoDoEnquadramento, enquadramentoDeSaida, limitesDoEnquadramento, QUADROS, ZOOM_MAXIMO, type MedidaDaFoto } from '@/lib/domain/enquadramento';
import styles from './studio.module.css';

/** Número inteiro com limites. O que está sendo digitado só vale quando cabe neles; ao sair do campo, vai para o limite. */
function CampoNumero({
  valor,
  min,
  max,
  aoMudar,
  ...campo
}: { id: string; label: string; hint?: string; valor: number; min: number; max: number; aoMudar: (n: number) => void } & Pick<InputHTMLAttributes<HTMLInputElement>, 'disabled'>) {
  const [digitando, setDigitando] = useState<string>();
  const concluir = () => {
    if (digitando === undefined) return;
    const n = Math.round(Number(digitando));
    if (digitando.trim() !== '' && Number.isFinite(n)) aoMudar(Math.min(max, Math.max(min, n)));
    setDigitando(undefined);
  };
  return (
    <TextField
      {...campo}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      step={1}
      value={digitando ?? valor}
      onChange={(e) => {
        setDigitando(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() !== '' && Number.isInteger(n) && n >= min && n <= max) aoMudar(n);
      }}
      onBlur={concluir}
      onKeyDown={(e) => {
        if (e.key === 'Enter') concluir();
      }}
    />
  );
}

export function CamposDeEnquadramento({
  quadros,
  valores,
  src,
  fotos,
  naTela,
  erro,
  aoMudar,
}: {
  quadros: QuadroDaPeca[];
  valores: ContentVersion['enquadramentos'];
  /** Foto escolhida: o controle parte do recorte que ela já mostra. */
  src?: string;
  /** Todas as fotos que podem aparecer no quadro: os limites servem a todas. */
  fotos: MedidaDaFoto[];
  /** Fotos que a prévia mostra agora: dizem em qual direção há folga para mover. */
  naTela: MedidaDaFoto[];
  erro?: string;
  aoMudar: (valores: ContentVersion['enquadramentos']) => void;
}) {
  const id = useId();
  return quadros.map((quadro) => {
    const ajustado = valores?.[quadro];
    const e = dentroDosLimites(ajustado ?? enquadramentoDeSaida(quadro, src), quadro, fotos);
    const lim = limitesDoEnquadramento(quadro, fotos, e.zoom);
    const efeito = efeitoDoEnquadramento(quadro, naTela, e.zoom);
    const mudar = (parte: Partial<EnquadramentoDaPeca>) => aoMudar({ ...valores, [quadro]: dentroDosLimites({ ...e, ...parte }, quadro, fotos) });
    const voltar = () => {
      const { [quadro]: _, ...outros } = valores ?? {};
      aoMudar(Object.keys(outros).length > 0 ? outros : undefined);
    };
    const dica = (eixo: 'x' | 'y') => (efeito[eixo] ? `De ${lim[eixo]} a ${100 - lim[eixo]}.` : 'Aproxime a foto para mover nesta direção.');
    return (
      <fieldset key={quadro} className={`${styles.grupo} ${styles.enquadramento}`} data-quadro={quadro}>
        <legend className={styles.rotulo}>Enquadramento, {QUADROS[quadro].rotulo}</legend>
        <p className="hint">
          50 deixa a peça no centro. Menos leva para a esquerda ou para cima; mais, para a direita ou para baixo.
          {quadro === 'vertical' && ' Vale para todas as cenas.'}
        </p>
        <div className={styles.enquadramentoCampos}>
          <CampoNumero id={`${id}-${quadro}-x`} label="Posição horizontal" hint={dica('x')} valor={e.x} min={lim.x} max={100 - lim.x} disabled={!efeito.x} aoMudar={(x) => mudar({ x })} />
          <CampoNumero id={`${id}-${quadro}-y`} label="Posição vertical" hint={dica('y')} valor={e.y} min={lim.y} max={100 - lim.y} disabled={!efeito.y} aoMudar={(y) => mudar({ y })} />
          <CampoNumero id={`${id}-${quadro}-zoom`} label="Aproximação (%)" hint={`De 100 a ${ZOOM_MAXIMO}.`} valor={e.zoom} min={100} max={ZOOM_MAXIMO} aoMudar={(zoom) => mudar({ zoom })} />
        </div>
        {erro && (
          <p className="field-error" role="alert">
            {erro}
          </p>
        )}
        <div className={styles.linhaAcoes}>
          <button type="button" className={styles.linkBotao} onClick={() => mudar({ x: 50, y: 50, zoom: ajustado?.zoom ?? 100 })}>
            Centralizar a peça
          </button>
          {ajustado && (
            <button type="button" className={styles.linkBotao} onClick={voltar}>
              Voltar ao recorte padrão
            </button>
          )}
        </div>
      </fieldset>
    );
  });
}
