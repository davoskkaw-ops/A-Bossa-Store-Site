'use client';

// Endereços da conta: incluir e editar (formulário) e remover (botão).
import { useActionState, useState, useTransition } from 'react';
import { removeAddressAction, saveAddressAction, type AccountState } from '@/app/actions/conta';
import { SelectField, TextField } from './Field';
import { UF_LIST } from './checkout-rules';
import type { SavedAddressView } from './CheckoutFlow';

export function AddressForm({ initial }: { initial: SavedAddressView | null }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(saveAddressAction, {});
  const v = (key: string, fallback: string) => state.values?.[key] ?? fallback;
  const e = (key: string) => state.errors?.[key];
  const base = initial ?? { id: '', label: '', cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '' };
  const [uf, setUf] = useState(v('uf', base.uf));

  return (
    <form key={initial?.id ?? 'novo'} action={formAction} className="panel" aria-labelledby="titulo-endereco" noValidate>
      <h2 id="titulo-endereco" className="h3">
        {initial ? 'Editar endereço' : 'Novo endereço'}
      </h2>
      <input type="hidden" name="id" value={initial?.id ?? ''} />
      <div className="grid-2">
        <TextField id="end-label" name="label" label="Identificação" hint="Ex.: Casa, Trabalho" maxLength={30} defaultValue={v('label', base.label)} error={e('label')} />
        <TextField id="end-cep" name="cep" label="CEP" inputMode="numeric" autoComplete="postal-code" maxLength={9} defaultValue={v('cep', base.cep)} error={e('cep')} />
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
      <div className="row">
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending || undefined}>
          {pending ? 'Salvando…' : initial ? 'Salvar alterações' : 'Salvar endereço'}
        </button>
        {initial ? (
          <a href="/conta/enderecos" className="btn btn--ghost">
            Cancelar edição
          </a>
        ) : null}
        {state.message ? (
          <p role="status" className={state.ok ? 'hint' : 'field-error'}>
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
        className="btn btn--ghost btn--small"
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
        <p className="hint" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
