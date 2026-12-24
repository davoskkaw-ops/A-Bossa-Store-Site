'use client';

// Pedido de troca parcial de um pedido entregue (C-02, C-12). Quantidade máxima calculada no servidor.
import { useActionState, useEffect, useRef, useState } from 'react';
import { solicitarTrocaAction, type AccountState } from '@/app/actions/conta';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { focoDaMiniatura, PROPORCAO_MINIATURA } from '@/components/cart/miniatura';
import { SelectField, TextField } from './Field';
import { enviarSemLimpar } from './conta-envio';
import styles from './conta.module.css';

export interface ItemTrocavel {
  sku: string;
  nome: string;
  maximo: number;
  /** Cor e tamanho comprados, para distinguir duas variações da mesma peça. */
  opcoes?: string;
  /** Fotografia da peça na cor comprada (caminho-base). */
  src?: string;
}

export function ExchangeForm({ orderId, itens }: { orderId: string; itens: ItemTrocavel[] }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(solicitarTrocaAction, {});
  const [sku, setSku] = useState(itens[0]?.sku ?? '');
  const [motivo, setMotivo] = useState('');
  const item = itens.find((i) => i.sku === sku) ?? itens[0];

  const anexo = useRef<HTMLInputElement>(null);

  // Troca registrada: motivo e anexo voltam vazios. Com erro, o que foi preenchido continua nos campos.
  useEffect(() => {
    if (!state.ok) return;
    setMotivo('');
    if (anexo.current) anexo.current.value = '';
  }, [state]);

  return (
    <form action={formAction} onSubmit={enviarSemLimpar(formAction)} className={styles.formulario} aria-labelledby="titulo-troca" noValidate>
      <h2 id="titulo-troca" className="h3">
        Pedir troca de uma peça
      </h2>
      <p className={styles.texto}>Você pode trocar parte do pedido. Depois, acompanhe a resposta da equipe pelo protocolo.</p>
      <input type="hidden" name="orderId" value={orderId} />
      <div className={styles.trocaPeca}>
        <FotoPeca
          src={item?.src}
          foco={focoDaMiniatura(item?.src)}
          alt=""
          proporcao={PROPORCAO_MINIATURA}
          sizes="96px"
          className={styles.trocaFoto}
        />
        <div>
          <SelectField
            id="troca-sku"
            name="sku"
            label="Peça"
            value={item?.sku ?? ''}
            onChange={(e) => setSku(e.target.value)}
            error={state.errors?.sku ?? state.errors?.pedido}
          >
            {itens.map((i) => (
              <option key={i.sku} value={i.sku}>
                {i.nome}
                {i.opcoes ? `, ${i.opcoes}` : ''}
              </option>
            ))}
          </SelectField>
          <TextField
            key={item?.sku}
            id="troca-qty"
            name="qty"
            label="Quantidade"
            hint={item ? `Até ${item.maximo} ${item.maximo === 1 ? 'unidade' : 'unidades'}` : undefined}
            type="number"
            inputMode="numeric"
            min={1}
            max={item?.maximo}
            defaultValue={1}
            error={state.errors?.qty}
          />
        </div>
      </div>
      <div className={styles.area}>
        <label htmlFor="troca-motivo" className={styles.rotulo}>
          Motivo
        </label>
        <textarea
          id="troca-motivo"
          name="motivo"
          className="textarea"
          rows={3}
          maxLength={300}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          aria-invalid={state.errors?.motivo ? true : undefined}
          aria-describedby={state.errors?.motivo ? 'troca-motivo-erro' : undefined}
        />
        {state.errors?.motivo ? (
          <p id="troca-motivo-erro" className="field-error" role="alert">
            {state.errors.motivo}
          </p>
        ) : null}
      </div>
      <div className={styles.area}>
        <label htmlFor="troca-anexo" className={styles.rotulo}>
          Anexo opcional, em PDF ou imagem de até 5 MB
        </label>
        <input
          ref={anexo}
          id="troca-anexo"
          name="anexo"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className={styles.arquivo}
          aria-invalid={state.errors?.attachment ? true : undefined}
          aria-describedby={state.errors?.attachment ? 'troca-anexo-erro' : undefined}
        />
        {state.errors?.attachment ? (
          <p id="troca-anexo-erro" className="field-error" role="alert">
            {state.errors.attachment}
          </p>
        ) : null}
      </div>
      <div className={styles.acoes}>
        <button type="submit" className="btn btn--primary" disabled={pending || itens.length === 0} aria-busy={pending || undefined}>
          {pending ? 'Enviando…' : 'Pedir troca'}
        </button>
        {state.message ? (
          <p role="status" className={state.ok ? styles.mensagem : styles.mensagemErro}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
