'use client';

import { useState } from 'react';
import { dispensarProtecaoAction, exigirProtecaoAction } from '@/app/actions/admin';
import { TextField } from '@/components/store/Field';
import cls from './admin.module.css';
import type { useAcao } from './useAcao';

/** Liga a exigência de proteção no pedido inteiro, ou a dispensa com o motivo. A que veio da peça só a gestão dispensa. */
export function ProtecaoNaEmbalagem({
  orderId,
  volumeId,
  exigida,
  podeDispensar,
  acao,
}: {
  orderId: string;
  volumeId: string;
  exigida: boolean;
  podeDispensar: boolean;
  acao: ReturnType<typeof useAcao>;
}) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string>();
  if (!exigida) {
    return (
      <>
        <p style={{ margin: '14px 0 0' }}>Alguma peça precisa de proteção extra, como plástico bolha ou caixa rígida?</p>
        <button type="button" className={cls.botaoFoto} disabled={acao.pendente} onClick={() => acao.executar(() => exigirProtecaoAction(orderId))}>
          Exigir proteção na embalagem
        </button>
      </>
    );
  }
  if (!podeDispensar) return <p style={{ margin: '14px 0 0' }}>Só a gestão pode dispensar a proteção que uma peça exige.</p>;
  return (
    <form
      noValidate
      style={{ marginTop: 18, maxWidth: 460 }}
      onSubmit={(e) => {
        e.preventDefault();
        setErro(undefined);
        acao.executar(
          () => dispensarProtecaoAction(orderId, motivo),
          () => setMotivo(''),
          (r) => setErro(r?.erros?.motivo),
        );
      }}
    >
      <TextField
        id={`motivo-protecao-${volumeId}`}
        label="Motivo para dispensar a proteção"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        error={erro}
        autoComplete="off"
        maxLength={200}
        required
      />
      <button type="submit" className={cls.botaoFoto} disabled={acao.pendente}>Dispensar proteção</button>
    </form>
  );
}
