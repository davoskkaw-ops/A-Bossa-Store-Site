'use client';

// Endereços da conta: incluir e editar (formulário) e remover (botão).
import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { removeAddressAction, saveAddressAction, type AccountState } from '@/app/actions/conta';
import { useBuscaPorCep } from './busca-cep';
import { SelectField, TextField } from './Field';
import { UF_LIST } from './checkout-rules';
import type { SavedAddressView } from './CheckoutFlow';
import { enviarSemLimpar } from './conta-envio';
import styles from './conta.module.css';

export function AddressForm({ initial }: { initial: SavedAddressView | null }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(saveAddressAction, {});
  const v = (key: string, fallback: string) => state.values?.[key] ?? fallback;
  const e = (key: string) => state.errors?.[key];
  const base = initial ?? { id: '', label: '', cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '' };
  const [uf, setUf] = useState(v('uf', base.uf));

  const [cep, setCep] = useState(v('cep', base.cep));

  const formulario = useRef<HTMLFormElement>(null);
  const campo = (nome: string) => formulario.current?.elements.namedItem(nome) as HTMLInputElement | null;
  const busca = useBuscaPorCep(
    cep,
    true,
    () => ({ street: campo('street')?.value ?? '', district: campo('district')?.value ?? '', city: campo('city')?.value ?? '', uf }),
    ({ uf: novaUf, ...textos }) => {
      for (const [nome, valor] of Object.entries(textos)) {
        const alvo = campo(nome);
        if (alvo) alvo.value = valor;
      }
      if (novaUf !== undefined) setUf(novaUf);
    },
    base.cep.replace(/\D/g, ''),
  );

  // Endereço novo salvo: o formulário volta vazio, inclusive a UF.
  useEffect(() => {
    if (state.ok && !initial) {
      formulario.current?.reset();
      setUf('');
      setCep('');
    }
  }, [state, initial]);

  return (
    <form ref={formulario} key={initial?.id ?? 'novo'} action={formAction} onSubmit={enviarSemLimpar(formAction)} className={styles.formulario} aria-labelledby="titulo-endereco" noValidate>
      <h2 id="titulo-endereco" className="h3">
        {initial ? 'Editar endereço' : 'Novo endereço'}
      </h2>
      <input type="hidden" name="id" value={initial?.id ?? ''} />
      <div className={styles.duasColunas}>
        <TextField id="end-label" name="label" label="Identificação" hint="Ex.: Casa, Trabalho" maxLength={30} defaultValue={v('label', base.label)} error={e('label')} />
        <TextField id="end-cep" name="cep" label="CEP" inputMode="numeric" autoComplete="postal-code" maxLength={9} defaultValue={v('cep', base.cep)} onChange={(ev) => setCep(ev.target.value)} error={e('cep')} />
        <p id="end-cep-situacao" className={styles.cepSituacao} role="status">
          {busca.situacao}
        </p>
        <TextField id="end-rua" name="street" label="Logradouro" autoComplete="address-line1" maxLength={160} defaultValue={v('street', base.street)} error={e('street')} />
        <TextField id="end-numero" name="number" label="Número" maxLength={20} defaultValue={v('number', base.number)} error={e('number')} />
        <TextField id="end-compl" name="complement" label="Complemento (opcional)" maxLength={60} defaultValue={v('complement', base.complement ?? '')} error={e('complement')} />
        <TextField id="end-bairro" name="district" label="Bairro" maxLength={80} defaultValue={v('district', base.district)} error={e('district')} />
        <TextField id="end-cidade" name="city" label="Cidade" autoComplete="address-level2" maxLength={80} defaultValue={v('city', base.city)} error={e('city')} />
        <SelectField id="end-uf" name="uf" label="UF" value={uf} onChange={(ev) => setUf(ev.target.value)} error={e('uf')}>
          <option value="">Escolha a UF</option>
          {UF_LIST.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </SelectField>
      </div>
      <div className={styles.acoes}>
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : initial ? 'Salvar alterações' : 'Salvar endereço'}
        </button>
        {initial ? (
          <Link href="/conta/enderecos" className={styles.link}>
            Cancelar edição
          </Link>
        ) : null}
        {state.message ? (
          <p role="status" className={state.ok ? styles.mensagem : styles.mensagemErro}>
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function RemoveAddressButton({ id, label }: { id: string; label: string }) {
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <button
        type="button"
        className={styles.link}
        disabled={pending}
        aria-label={`Remover endereço ${label}`}
        onClick={() =>
          startTransition(async () => {
            const r = await removeAddressAction(id);
            setMessage(r.message ?? '');
          })
        }
      >
        Remover
      </button>
      {message ? (
        <p className={styles.nota} role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
