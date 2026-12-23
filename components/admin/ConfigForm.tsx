'use client';

import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { useState } from 'react';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { salvarConfigAction } from '@/app/actions/admin';
import type { ConfigInput } from '@/lib/services/admin-catalog';

export function ConfigForm({ inicial, categorias }: { inicial: ConfigInput; categorias: { chave: string; rotulo: string }[] }) {
  const acao = useAcao();
  const [v, setV] = useState<ConfigInput>(inicial);
  const set = <K extends keyof ConfigInput>(k: K, x: ConfigInput[K]) => setV((a) => ({ ...a, [k]: x }));
  return (
    <form
      className={cls.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        acao.executar(() => salvarConfigAction(v));
      }}
    >
      <StatusMsg aviso={acao.aviso} />
      <fieldset className={styles.fieldset}>
        <legend>Descontos</legend>
        <div className={styles.formGrid}>
          <div className="field">
            <label className="label" htmlFor="pix">Desconto Pix (%)</label>
            <input id="pix" className="input" inputMode="numeric" value={v.pixDescontoPercent} onChange={(e) => set('pixDescontoPercent', e.target.value)} aria-describedby="pix-ajuda" />
            <span className="hint" id="pix-ajuda">0 desliga o desconto. Valor a confirmar pelo responsável.</span>
          </div>
        </div>
        <label className={cls.checkboxLine}>
          <input type="checkbox" checked={v.acumula} onChange={(e) => set('acumula', e.target.checked)} />
          Pix e cupom podem acumular (desligado: vale o maior)
        </label>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Entrega e frete</legend>
        <div className={styles.formGrid}>
          <div className="field">
            <label className="label" htmlFor="entrega">Entrega local em reais</label>
            <input id="entrega" className="input" inputMode="decimal" value={v.entregaLocal} onChange={(e) => set('entregaLocal', e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="cep-de">CEP inicial da entrega local</label>
            <input id="cep-de" className="input" inputMode="numeric" value={v.cepDe} onChange={(e) => set('cepDe', e.target.value)} maxLength={8} />
          </div>
          <div className="field">
            <label className="label" htmlFor="cep-ate">CEP final da entrega local</label>
            <input id="cep-ate" className="input" inputMode="numeric" value={v.cepAte} onChange={(e) => set('cepAte', e.target.value)} maxLength={8} />
          </div>
          <div className="field">
            <label className="label" htmlFor="gratis">Frete grátis a partir de (reais, vazio = sem regra)</label>
            <input id="gratis" className="input" inputMode="decimal" value={v.freteGratisDe} onChange={(e) => set('freteGratisDe', e.target.value)} />
          </div>
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Estoque</legend>
        <div className={styles.formGrid}>
          <div className="field">
            <label className="label" htmlFor="baixo">Limite de estoque baixo (unidades disponíveis)</label>
            <input id="baixo" className="input" inputMode="numeric" value={v.estoqueBaixo} onChange={(e) => set('estoqueBaixo', e.target.value)} />
          </div>
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Preço e margem</legend>
        <div className={styles.formGrid}>
          <div className="field">
            <label className="label" htmlFor="taxas-loja">Taxas sobre a venda (%)</label>
            <input id="taxas-loja" className="input" inputMode="decimal" value={v.taxasPercent ?? ''} onChange={(e) => set('taxasPercent', e.target.value)} aria-describedby="taxas-loja-ajuda" />
            <span className="hint" id="taxas-loja-ajuda">Usada no lucro estimado e no preço sugerido. Informe o percentual real.</span>
          </div>
          {categorias.map((c) => (
            <div className="field" key={c.chave}>
              <label className="label" htmlFor={`margem-${c.chave}`}>Margem-alvo: {c.rotulo} (%)</label>
              <input
                id={`margem-${c.chave}`}
                className="input"
                inputMode="decimal"
                value={v.margens?.[c.chave] ?? ''}
                onChange={(e) => set('margens', { ...(v.margens ?? {}), [c.chave]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <p className="hint">Categoria sem margem fica com preço sugerido e lucro marcados como incompletos.</p>
      </fieldset>

      <div className={cls.actions}>
        <button type="submit" className="btn btn--primary" disabled={acao.pendente}>Salvar configurações</button>
      </div>
    </form>
  );
}
