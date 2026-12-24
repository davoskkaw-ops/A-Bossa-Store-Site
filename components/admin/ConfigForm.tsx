'use client';

import styles from '@/app/admin/admin.module.css';
import { useState } from 'react';
import { TextField } from '@/components/store/Field';
import { AreaField, Marcar } from './campos';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarConfigAction } from '@/app/actions/admin';
import type { ConfigLojaInput } from '@/lib/services/configuracoes';

export function ConfigForm({ inicial, categorias }: { inicial: ConfigLojaInput; categorias: { chave: string; rotulo: string }[] }) {
  const acao = useAcao();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [v, setV] = useState<ConfigLojaInput>(inicial);
  const set = <K extends keyof ConfigLojaInput>(k: K, x: ConfigLojaInput[K]) => setV((a) => ({ ...a, [k]: x }));
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        acao.executar(() => salvarConfigAction(v), undefined, (r) => setErros(r?.erros ?? {}));
      }}
    >
      <StatusMsg aviso={acao.aviso} />
      <fieldset className={styles.fieldset}>
        <legend>Descontos</legend>
        <div className={styles.formGrid}>
          <TextField id="pix" error={erros.pixDescontoPercent} label="Desconto no Pix, %" inputMode="numeric" value={v.pixDescontoPercent} onChange={(e) => set('pixDescontoPercent', e.target.value)} hint="0 desliga o desconto." />
        </div>
        <Marcar checked={v.acumula} onChange={(e) => set('acumula', e.target.checked)}>Somar Pix e cupom. Desmarcado, vale o maior desconto.</Marcar>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Parcelas no cartão</legend>
        <div className={styles.formGrid}>
          <TextField id="parcelas" error={erros.parcelasMax} label="Parcelar em até" inputMode="numeric" value={v.parcelasMax} onChange={(e) => set('parcelasMax', e.target.value)} maxLength={2} hint="De 1 a 12 parcelas. Com 1, a loja vende só à vista." />
          <TextField id="parcela-minima" error={erros.parcelaMinima} label="Valor mínimo da parcela" inputMode="decimal" value={v.parcelaMinima} onChange={(e) => set('parcelaMinima', e.target.value)} hint="Em reais. Vazio não define mínimo." />
        </div>
        <p className="hint" style={{ margin: 0 }}>O total da compra não muda com as parcelas: a loja não acrescenta juros.</p>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Entrega</legend>
        <div className={styles.formGrid}>
          <TextField id="entrega" error={erros.entregaLocal} label="Entrega local em reais" inputMode="decimal" value={v.entregaLocal} onChange={(e) => set('entregaLocal', e.target.value)} />
          <TextField id="cep-de" error={erros.cepDe} label="CEP inicial" inputMode="numeric" value={v.cepDe} onChange={(e) => set('cepDe', e.target.value)} maxLength={8} hint="Começo da área de entrega local." />
          <TextField id="cep-ate" label="CEP final" inputMode="numeric" value={v.cepAte} onChange={(e) => set('cepAte', e.target.value)} maxLength={8} hint="Fim da área de entrega local." />
          <TextField id="gratis" error={erros.freteGratisDe} label="Frete grátis a partir de" inputMode="decimal" value={v.freteGratisDe} onChange={(e) => set('freteGratisDe', e.target.value)} hint="Em reais. Vazio não oferece frete grátis." />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Retirada combinada</legend>
        <Marcar checked={v.retirada} onChange={(e) => set('retirada', e.target.checked)}>Oferecer a retirada na compra, sem frete.</Marcar>
        <AreaField id="retirada-instrucoes" error={erros.retiradaInstrucoes} label="Onde e como retirar" value={v.retiradaInstrucoes} onChange={(e) => set('retiradaInstrucoes', e.target.value)} maxLength={400} rows={4} hint="O cliente lê este texto na etapa Entrega e no pedido. Informe local, dias e horários." />
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Estoque</legend>
        <div className={styles.formGrid}>
          <TextField id="baixo" error={erros.estoqueBaixo} label="Limite de estoque baixo" inputMode="numeric" value={v.estoqueBaixo} onChange={(e) => set('estoqueBaixo', e.target.value)} hint="Unidades disponíveis por variação." />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Preço e margem</legend>
        <div className={styles.formGrid}>
          <TextField id="taxas-loja" error={erros.taxasPercent} label="Taxas sobre a venda, %" inputMode="decimal" value={v.taxasPercent ?? ''} onChange={(e) => set('taxasPercent', e.target.value)} />
          {categorias.map((c) => (
            <TextField
              key={c.chave}
              id={`margem-${c.chave}`}
              error={erros[`margem.${c.chave}`]}
              label={`Margem, ${c.rotulo}, %`}
              inputMode="decimal"
              value={v.margens?.[c.chave] ?? ''}
              onChange={(e) => set('margens', { ...(v.margens ?? {}), [c.chave]: e.target.value })}
            />
          ))}
        </div>
        <p className="hint" style={{ margin: 0 }}>Categoria sem margem fica sem preço sugerido.</p>
      </fieldset>

      <button type="submit" className="btn btn--primary" style={{ marginTop: 12 }} disabled={acao.pendente}>{acao.pendente ? 'Salvando…' : 'Salvar configurações'}</button>
    </form>
  );
}
