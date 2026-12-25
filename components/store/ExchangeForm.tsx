'use client';

// Pedido de troca ou devolução de parte de um pedido entregue (C-02, C-12). O máximo de cada peça e o valor a devolver
// vêm calculados do servidor, que confere tudo de novo ao receber.
import { useEffect, useRef, useState } from 'react';
import { solicitarTrocaAction } from '@/app/actions/conta';
import { MESMA_OPCAO, TIPO_PROTOCOLO, type TipoDeProtocolo } from '@/lib/domain/atendimento';
import { formatBRL } from '@/lib/domain/money';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { focoDaMiniatura, PROPORCAO_MINIATURA } from '@/components/cart/miniatura';
import { SelectField, TextField } from './Field';
import { useEnvioComAnexo } from './conta-envio';
import styles from './conta.module.css';

export interface ItemTrocavel {
  sku: string;
  nome: string;
  maximo: number;
  /** Valor a devolver para 1, 2, 3... unidades, na ordem. */
  devolucaoCents: number[];
  /** Cor e tamanho comprados, para distinguir duas variações da mesma peça. */
  opcoes?: string;
  /** Cores e tamanhos da peça, para dizer qual quer na troca. */
  variacoes: { sku: string; rotulo: string; esgotada: boolean }[];
  /** Fotografia da peça na cor comprada (caminho-base). */
  src?: string;
}

export function ExchangeForm({ orderId, itens }: { orderId: string; itens: ItemTrocavel[] }) {
  const { state, pending, aoEnviar, aoEscolherAnexo, erroDoAnexo } = useEnvioComAnexo(solicitarTrocaAction);
  const [tipo, setTipo] = useState<TipoDeProtocolo>('troca');
  const [sku, setSku] = useState(itens[0]?.sku ?? '');
  const [qty, setQty] = useState('1');
  const [quer, setQuer] = useState('');
  const [motivo, setMotivo] = useState('');
  const item = itens.find((i) => i.sku === sku) ?? itens[0];
  const valor = item?.devolucaoCents[Number(qty) - 1];

  const anexo = useRef<HTMLInputElement>(null);
  const resposta = useRef<HTMLParagraphElement>(null);

  // Pedido registrado: motivo e anexo voltam vazios. Com erro, o que foi preenchido continua nos campos.
  useEffect(() => {
    if (!state.ok) return;
    setMotivo('');
    setQuer('');
    setQty('1');
    if (anexo.current) anexo.current.value = '';
    // Era a última peça: o formulário deu lugar à resposta, e é para ela que a pessoa vai.
    resposta.current?.focus();
  }, [state]);

  if (itens.length === 0) {
    return (
      <>
        <h2 className="h3">Trocar ou devolver uma peça</h2>
        <p ref={resposta} tabIndex={-1} className={state.ok ? styles.mensagem : styles.texto}>
          {state.ok ? state.message : 'Todas as peças deste pedido já têm protocolo.'}
        </p>
      </>
    );
  }

  return (
    <form onSubmit={aoEnviar} className={styles.formulario} aria-labelledby="titulo-troca" noValidate>
      <h2 id="titulo-troca" className="h3">
        Trocar ou devolver uma peça
      </h2>
      <p className={styles.texto}>Pode ser só parte do pedido. Depois, acompanhe a resposta da equipe pelo protocolo.</p>
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset className={styles.grupo} aria-describedby={state.errors?.kind ? 'troca-tipo-erro' : undefined}>
        <legend>O que você quer fazer?</legend>
        {(['troca', 'devolucao'] as const).map((t) => (
          <label key={t} className={styles.marcar}>
            <input type="radio" name="kind" value={t} checked={tipo === t} onChange={() => setTipo(t)} />
            {t === 'troca' ? 'Trocar a peça por outra cor ou tamanho' : 'Devolver a peça e receber o valor'}
          </label>
        ))}
        {state.errors?.kind ? (
          <p id="troca-tipo-erro" className="field-error" role="alert">
            {state.errors.kind}
          </p>
        ) : null}
      </fieldset>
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
            onChange={(e) => {
              setSku(e.target.value);
              setQuer('');
              setQty('1');
            }}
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
            id="troca-qty"
            name="qty"
            label="Quantidade"
            hint={item ? `Até ${item.maximo} ${item.maximo === 1 ? 'unidade' : 'unidades'}` : undefined}
            type="number"
            inputMode="numeric"
            min={1}
            max={item?.maximo}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            error={state.errors?.qty}
          />
          {tipo === 'troca' && item ? (
            <SelectField
              id="troca-quer"
              name="quer"
              label="Quero receber"
              hint="A mesma peça, em outra cor ou tamanho."
              value={quer}
              onChange={(e) => setQuer(e.target.value)}
              error={state.errors?.quer}
              required
            >
              <option value="">Escolha a opção</option>
              {item.variacoes
                .filter((v) => v.sku !== item.sku)
                .map((v) => (
                  <option key={v.sku} value={v.sku} disabled={v.esgotada}>
                    {v.rotulo}
                    {v.esgotada ? ', esgotada' : ''}
                  </option>
                ))}
              <option value={item.sku}>{MESMA_OPCAO}</option>
            </SelectField>
          ) : null}
        </div>
      </div>
      <div aria-live="polite">
        {tipo === 'devolucao' && valor !== undefined ? (
          <p className={styles.valorADevolver}>
            <strong>Valor a devolver: {formatBRL(valor)}</strong>
            <span>É o preço pago na peça, já com o desconto do pedido. A equipe confirma o valor e informa sobre o frete na resposta.</span>
          </p>
        ) : null}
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
          onChange={(e) => aoEscolherAnexo(e.target.files?.[0])}
          aria-invalid={erroDoAnexo ? true : undefined}
          aria-describedby={erroDoAnexo ? 'troca-anexo-erro' : undefined}
        />
        {erroDoAnexo ? (
          <p id="troca-anexo-erro" className="field-error" role="alert">
            {erroDoAnexo}
          </p>
        ) : null}
      </div>
      <div className={styles.acoes}>
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Enviando…' : `Pedir ${TIPO_PROTOCOLO[tipo].toLowerCase()}`}
        </button>
        {state.message ? (
          <p ref={resposta} tabIndex={-1} role="status" className={state.ok ? styles.mensagem : styles.mensagemErro}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
