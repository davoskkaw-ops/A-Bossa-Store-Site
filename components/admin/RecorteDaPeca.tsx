'use client';

// Foto recortada da peça, sem fundo: a única que a abertura da loja aceita. Fica separada das fotos comuns porque não passa
// pelo conversor para JPEG, que apagaria a transparência. A prévia é a mesma cena da abertura.
import { useRef, useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { TextField } from '@/components/store/Field';
import type { RecorteDaAbertura } from '@/lib/data/types';
import { medidasNaAbertura } from '@/lib/domain/abertura';
import { POSICAO_FOTO_PADRAO } from '@/lib/domain/framing';
import type { RecorteInput } from '@/lib/services/admin-catalog';
import cls from './admin.module.css';
import { CenaDaAbertura } from './CenaDaAbertura';
import { prepararRecorte } from './comprimirFoto';
import { DadosDaFoto } from './DadosDaFoto';

export interface RecorteNaLoja {
  preparado?: RecorteDaAbertura;
  destaque: boolean;
}

export function RecorteDaPeca({ valor, peca, naLoja, erros, ocupado, onOcupado, onChange }: {
  valor: RecorteInput | null;
  peca: { nome: string; categoria: string; cor: string };
  naLoja?: RecorteNaLoja;
  erros: Record<string, string>;
  ocupado: boolean;
  onOcupado: (x: boolean) => void;
  onChange: (valor: RecorteInput | null) => void;
}) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [falha, setFalha] = useState('');
  const erro = falha || erros.recorte;
  const enviado: RecorteDaAbertura | undefined =
    valor?.src && valor.width && valor.height ? { src: valor.src, ...medidasNaAbertura(peca.categoria, valor.width, valor.height) } : undefined;
  const mostrado = enviado ?? naLoja?.preparado;

  async function receber(f: File) {
    setFalha('');
    onOcupado(true);
    try {
      const foto = await prepararRecorte(f);
      const color = valor?.color ?? peca.cor;
      onChange({ alt: valor?.alt || [peca.nome.trim(), color.toLowerCase()].filter(Boolean).join(', '), color, ...foto, autorizada: false });
    } catch (e) {
      setFalha(e instanceof Error ? e.message : 'Não foi possível ler a foto.');
    } finally {
      onOcupado(false);
    }
  }

  const situacao = enviado
    ? naLoja?.destaque && 'Esta peça está na abertura da loja. Se você trocar a foto, a abertura muda quando a ficha for salva.'
    : naLoja?.preparado
      ? 'Esta é a foto recortada que a loja já tem. Se você enviar outra, a nova vale na abertura.'
      : naLoja?.destaque
        ? 'Sem foto recortada, esta peça some da abertura até alguém trocar o destaque.'
        : 'Esta peça ainda não tem foto recortada e não pode entrar na abertura.';

  return (
    <fieldset id="recorte" className={styles.fieldset}>
      <legend>Foto recortada para a abertura (sem fundo)</legend>
      <p id="recorte-dica" className="hint" style={{ margin: '0 0 16px' }}>
        É a foto da peça sozinha, com o fundo transparente. Só ela pode aparecer na abertura da loja, sobre o nome BOSSA. Aparece também
        entre as fotos da página da peça. Envie PNG ou WebP, de preferência com 1200 pixels ou mais de altura.
      </p>
      <input
        ref={arquivo}
        type="file"
        accept="image/png,image/webp"
        hidden
        tabIndex={-1}
        aria-label="Escolher a foto recortada"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void receber(f);
        }}
      />
      <div className={cls.comFoto}>
        <div className={cls.telas}>
          <CenaDaAbertura tela="desktop" peca={mostrado} alt={mostrado ? 'Prévia da foto recortada na abertura' : ''} recorte={POSICAO_FOTO_PADRAO} />
          <CenaDaAbertura tela="mobile" peca={mostrado} alt="" recorte={POSICAO_FOTO_PADRAO} />
        </div>
        <div>
          {situacao ? <p style={{ margin: '0 0 12px' }}>{situacao}</p> : null}
          {enviado && valor ? (
            <div className={styles.formGrid} data-duas="">
              <div className={styles.larga}>
                <TextField id="recorte-alt" label="Texto alternativo da foto recortada *" value={valor.alt} onChange={(e) => onChange({ ...valor, alt: e.target.value })} error={erros['recorte.alt']} maxLength={200} hint="Descreva a foto para quem usa leitor de tela." />
              </div>
              <TextField id="recorte-cor" label="Cor mostrada" value={valor.color ?? ''} onChange={(e) => onChange({ ...valor, color: e.target.value })} list="cores-da-peca" hint="Vazio vale para todas as cores." />
            </div>
          ) : null}
          {enviado && valor ? <DadosDaFoto id="recorte-foto" foto={valor} onAutorizar={(autorizada) => onChange({ ...valor, autorizada })} /> : null}
          {erro ? <p id="recorte-erro" className={cls.erro} role="alert">{erro}</p> : null}
          <div className={cls.actions}>
            <button type="button" className="btn" disabled={ocupado} aria-describedby={erro ? 'recorte-dica recorte-erro' : 'recorte-dica'} onClick={() => arquivo.current?.click()}>
              {ocupado ? 'Preparando…' : enviado ? 'Trocar a foto recortada' : 'Enviar foto recortada'}
            </button>
            {enviado ? (
              <button type="button" className={cls.botaoFoto} disabled={ocupado} onClick={() => { setFalha(''); onChange(null); }}>Remover a foto recortada</button>
            ) : null}
          </div>
        </div>
      </div>
    </fieldset>
  );
}
