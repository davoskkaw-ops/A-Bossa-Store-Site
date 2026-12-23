'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { StatusMsg } from './StatusMsg';
import type { Aviso } from './useAcao';
import { salvarProdutoAction } from '@/app/actions/admin';
import {
  ART_KINDS,
  ART_LABEL,
  DEPARTMENT_LABEL,
  OPTION_LABEL,
  PRODUCT_STATUS_LABEL,
  type ProdutoInput,
} from '@/lib/services/admin-catalog';
import type { Department, OptionKey, ProductStatus } from '@/lib/data/types';

type Erros = Record<string, string>;

function Texto({ id, label, value, onChange, erro, ajuda, type = 'text', required, maxLength, inputMode, autoComplete }: {
  id: string; label: string; value: string; onChange: (v: string) => void; erro?: string; ajuda?: string;
  type?: string; required?: boolean; maxLength?: number; inputMode?: 'text' | 'decimal' | 'numeric'; autoComplete?: string;
}) {
  const ajudaId = `${id}-ajuda`;
  const erroId = `${id}-erro`;
  const describedBy = [ajuda ? ajudaId : '', erro ? erroId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}{required ? ' (obrigatório)' : ''}</label>
      <input id={id} className="input" type={type} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!erro} aria-describedby={describedBy} required={required} maxLength={maxLength} inputMode={inputMode} autoComplete={autoComplete} />
      {ajuda ? <span className="hint" id={ajudaId}>{ajuda}</span> : null}
      {erro ? <p className={cls.fieldErro} id={erroId}>{erro}</p> : null}
    </div>
  );
}

function Area({ id, label, value, onChange, erro, ajuda, required, maxLength }: {
  id: string; label: string; value: string; onChange: (v: string) => void; erro?: string; ajuda?: string; required?: boolean; maxLength?: number;
}) {
  const ajudaId = `${id}-ajuda`;
  const erroId = `${id}-erro`;
  const describedBy = [ajuda ? ajudaId : '', erro ? erroId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}{required ? ' (obrigatório)' : ''}</label>
      <textarea id={id} className="textarea" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!erro} aria-describedby={describedBy} required={required} maxLength={maxLength} />
      {ajuda ? <span className="hint" id={ajudaId}>{ajuda}</span> : null}
      {erro ? <p className={cls.fieldErro} id={erroId}>{erro}</p> : null}
    </div>
  );
}

type Variante = ProdutoInput['variants'][number];
type Imagem = ProdutoInput['images'][number];

export interface ProductFormProps {
  modo: 'novo' | 'editar';
  produtoId?: string;
  inicial: ProdutoInput;
  temVersao: boolean;
}

/** Formulário de produto. Preço em reais é convertido no servidor (parseBRLToCents). Erros aparecem no campo. */
export function ProductForm({ modo, produtoId, inicial, temVersao }: ProductFormProps) {
  const router = useRouter();
  const [v, setV] = useState<ProdutoInput>(inicial);
  const [erros, setErros] = useState<Erros>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [pendente, iniciar] = useTransition();

  const set = <K extends keyof ProdutoInput>(k: K, val: ProdutoInput[K]) => setV((atual) => ({ ...atual, [k]: val }));
  const setVar = (i: number, patch: Partial<Variante>) =>
    setV((atual) => ({ ...atual, variants: atual.variants.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) }));
  const setImg = (i: number, patch: Partial<Imagem>) =>
    setV((atual) => ({ ...atual, images: atual.images.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) }));
  const alternarOpcao = (k: OptionKey) =>
    set('optionKeys', v.optionKeys.includes(k) ? v.optionKeys.filter((x) => x !== k) : [...v.optionKeys, k]);

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    iniciar(async () => {
      try {
        const r = await salvarProdutoAction({ ...v, id: modo === 'editar' ? produtoId : undefined });
        if (r.ok) {
          setErros({});
          setAviso({ tipo: 'ok', texto: r.mensagem });
          if (modo === 'novo' && r.id) router.push(`/admin/produtos/${r.id}`);
          else router.refresh();
        } else {
          setErros(r.erros ?? {});
          setAviso({ tipo: 'erro', texto: r.erro });
        }
      } catch {
        setAviso({ tipo: 'erro', texto: 'Não foi possível salvar agora. Seu rascunho continua na tela; tente de novo.' });
      }
    });
  }

  const temCor = v.optionKeys.includes('color');
  const temTam = v.optionKeys.includes('size');
  const temVol = v.optionKeys.includes('volume');

  return (
    <form onSubmit={salvar} noValidate aria-label={modo === 'novo' ? 'Novo produto' : 'Editar produto'}>
      <StatusMsg aviso={aviso} />

      <fieldset className={styles.fieldset}>
        <legend>Dados do produto</legend>
        <div className={styles.formGrid}>
          <Texto id="name" label="Título" value={v.name} onChange={(x) => set('name', x)} erro={erros.name} required maxLength={120} />
          <Texto id="brand" label="Marca" value={v.brand} onChange={(x) => set('brand', x)} erro={erros.brand} required maxLength={60} />
          <div className="field">
            <label className="label" htmlFor="category">Categoria</label>
            <select id="category" className="select" value={v.category} onChange={(e) => set('category', e.target.value as ProdutoInput['category'])} aria-invalid={!!erros.category} aria-describedby={erros.category ? 'category-erro' : undefined}>
              {ART_KINDS.map((k) => <option key={k} value={k}>{ART_LABEL[k]}</option>)}
            </select>
            {erros.category ? <p className={cls.fieldErro} id="category-erro">{erros.category}</p> : null}
          </div>
          <div className="field">
            <label className="label" htmlFor="department">Departamento</label>
            <select id="department" className="select" value={v.department} onChange={(e) => set('department', e.target.value as Department)} aria-invalid={!!erros.department}>
              {(Object.keys(DEPARTMENT_LABEL) as Department[]).map((d) => <option key={d} value={d}>{DEPARTMENT_LABEL[d]}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="status">Status</label>
            <select id="status" className="select" value={v.status} onChange={(e) => set('status', e.target.value as ProductStatus)} aria-invalid={!!erros.status}>
              {(Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[]).map((s) => <option key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</option>)}
            </select>
            <span className="hint">Publicado aparece na loja. Arquivado sai da loja e preserva pedidos antigos.</span>
          </div>
          <Texto id="tags" label="Tags" value={v.tags} onChange={(x) => set('tags', x)} ajuda="Separe por vírgula." />
        </div>
        <label className={cls.checkboxLine}>
          <input type="checkbox" checked={v.unisex} onChange={(e) => set('unisex', e.target.checked)} />
          Unissex (aparece em Feminino e Masculino com um só cadastro e o mesmo estoque)
        </label>
        <label className={cls.checkboxLine}>
          <input type="checkbox" checked={v.isNew} onChange={(e) => set('isNew', e.target.checked)} />
          Novidade
        </label>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Textos e preço</legend>
        <Area id="description" label="Descrição" value={v.description} onChange={(x) => set('description', x)} erro={erros.description} required maxLength={1000} />
        <Area id="details" label="Detalhes" value={v.details} onChange={(x) => set('details', x)} ajuda="Um detalhe por linha, por exemplo: Linho 100%." />
        <Area id="care" label="Cuidados" value={v.care} onChange={(x) => set('care', x)} maxLength={400} />
        <Area id="fit" label="Caimento" value={v.fit ?? ''} onChange={(x) => set('fit', x)} maxLength={200} ajuda="Como a peça cai no corpo. Vazio = não exibido na vitrine." />
        <div className={styles.formGrid}>
          <Texto id="olfactoryFamily" label="Família olfativa" value={v.olfactoryFamily ?? ''} onChange={(x) => set('olfactoryFamily', x)} maxLength={40} ajuda="Só para perfumes (ex.: Floral)." />
          <Texto id="material" label="Material" value={v.material ?? ''} onChange={(x) => set('material', x)} maxLength={60} ajuda="Relógios e acessórios (ex.: Aço inoxidável)." />
          <Texto id="diameterMm" label="Diâmetro (mm)" value={v.diameterMm ?? ''} onChange={(x) => set('diameterMm', x)} inputMode="numeric" maxLength={3} ajuda="Só para relógios." />
        </div>
        <div className={styles.formGrid}>
          <Texto id="price" label="Preço em reais" value={v.priceText} onChange={(x) => set('priceText', x)} erro={erros.priceText} ajuda="Ex.: 189,00. Guardado em centavos." inputMode="decimal" required />
          <Texto id="cost" label="Custo unitário em reais" value={v.costText} onChange={(x) => set('costText', x)} erro={erros.costText} ajuda="Opcional. Sem custo, o lucro fica marcado como incompleto." inputMode="decimal" />
          <Texto id="unit-expense" label="Despesas unitárias em reais" value={v.unitExpenseText ?? ''} onChange={(x) => set('unitExpenseText', x)} erro={erros.unitExpenseText} ajuda="Embalagem, separação e outras despesas por unidade. Entram no preço sugerido." inputMode="decimal" />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Opções e variações</legend>
        <div className="chips" role="group" aria-label="Opções do produto" style={{ marginBottom: 12 }}>
          {(Object.keys(OPTION_LABEL) as OptionKey[]).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={v.optionKeys.includes(k)} onClick={() => alternarOpcao(k)}>
              {OPTION_LABEL[k]}
            </button>
          ))}
        </div>
        {erros.variants ? <p className={cls.fieldErro} role="alert">{erros.variants}</p> : null}
        <ul className={cls.hotspotList}>
          {v.variants.map((x, i) => (
            <li key={i} className={cls.hotspotItem}>
              <div className={styles.formGrid}>
                <Texto id={`sku-${i}`} label={`SKU da variação ${i + 1}`} value={x.sku} onChange={(s) => setVar(i, { sku: s })} erro={erros[`variants.${i}.sku`]} required maxLength={40} />
                {temCor ? <Texto id={`cor-${i}`} label="Cor" value={x.color} onChange={(s) => setVar(i, { color: s })} erro={erros[`variants.${i}.color`]} /> : null}
                {temTam ? <Texto id={`tam-${i}`} label="Tamanho" value={x.size} onChange={(s) => setVar(i, { size: s })} erro={erros[`variants.${i}.size`]} /> : null}
                {temVol ? <Texto id={`vol-${i}`} label="Volume" value={x.volume} onChange={(s) => setVar(i, { volume: s })} erro={erros[`variants.${i}.volume`]} /> : null}
                <Texto id={`estoque-${i}`} label="Estoque físico" type="number" value={String(x.stock)} onChange={(s) => setVar(i, { stock: Number(s) })} erro={erros[`variants.${i}.stock`]} inputMode="numeric" />
                <Texto id={`peso-${i}`} label="Peso em gramas" value={x.weightText ?? ''} onChange={(s) => setVar(i, { weightText: s })} erro={erros[`variants.${i}.weight`]} inputMode="numeric" ajuda="Para o cálculo de frete e embalagem." />
                <Texto id={`dim-${i}`} label="Dimensões em cm (LxCxA)" value={x.dimensionsText ?? ''} onChange={(s) => setVar(i, { dimensionsText: s })} erro={erros[`variants.${i}.dimensions`]} ajuda="Por exemplo 30x20x5." />
                <Texto id={`minimo-${i}`} label="Estoque mínimo desta variação" value={x.minStockText ?? ''} onChange={(s) => setVar(i, { minStockText: s })} erro={erros[`variants.${i}.minStock`]} inputMode="numeric" ajuda="Vazio usa o limite geral de Configurações." />
              </div>
              <div className={cls.actions}>
                <button type="button" className="btn btn--small" disabled={v.variants.length <= 1} onClick={() => set('variants', v.variants.filter((_, idx) => idx !== i))}>
                  Remover variação {i + 1}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--small" style={{ marginTop: 12 }} onClick={() => set('variants', [...v.variants, { sku: '', color: '', size: '', volume: '', stock: 0, weightText: '', dimensionsText: '', minStockText: '' }])}>
          Adicionar variação
        </button>
        <p className="hint" style={{ marginTop: 8 }}>Peso e dimensões por variação: pendência (o modelo de dados ainda não tem esses campos).</p>
        {modo === 'editar' ? (
          <Area id="motivo-estoque" label="Motivo, se o estoque físico mudou" value={v.motivoEstoque ?? ''} onChange={(x) => set('motivoEstoque', x)} erro={erros.motivoEstoque} ajuda="Obrigatório só quando você altera o estoque físico. Fica no histórico." maxLength={200} />
        ) : null}
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Imagens</legend>
        <p className="hint" style={{ margin: '0 0 12px' }}>Ilustrações provisórias são marcadas. Troca por foto real: pendência do upload de imagens.</p>
        <ul className={cls.hotspotList}>
          {v.images.map((im, i) => (
            <li key={i} className={cls.hotspotItem}>
              <div className={styles.formGrid}>
                <Texto id={`alt-${i}`} label={`Texto alternativo da imagem ${i + 1}`} value={im.alt} onChange={(s) => setImg(i, { alt: s })} erro={erros[`images.${i}.alt`]} required maxLength={200} />
                <div className="field">
                  <label className="label" htmlFor={`art-${i}`}>Ilustração provisória</label>
                  <select id={`art-${i}`} className="select" value={im.art} onChange={(e) => setImg(i, { art: e.target.value as Imagem['art'] })}>
                    {ART_KINDS.map((k) => <option key={k} value={k}>{ART_LABEL[k]}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="label" htmlFor={`kind-${i}`}>Tipo de foto</label>
                  <select id={`kind-${i}`} className="select" value={im.kind} onChange={(e) => setImg(i, { kind: e.target.value as Imagem['kind'] })}>
                    <option value="frente">Peça em repouso</option>
                    <option value="corpo">No modelo</option>
                  </select>
                </div>
              </div>
              <label className={cls.checkboxLine}>
                <input type="checkbox" checked={im.placeholder} onChange={(e) => setImg(i, { placeholder: e.target.checked })} />
                Ainda é ilustração provisória
              </label>
              <div className={cls.actions}>
                <button type="button" className="btn btn--small" disabled={v.images.length <= 1} onClick={() => set('images', v.images.filter((_, idx) => idx !== i))}>
                  Remover imagem {i + 1}
                </button>
              </div>
            </li>
          ))}
        </ul>
        {erros.images ? <p className={cls.fieldErro} role="alert">{erros.images}</p> : null}
        <button type="button" className="btn btn--small" style={{ marginTop: 12 }} onClick={() => set('images', [...v.images, { alt: '', art: 'camisa', kind: 'frente', placeholder: true }])}>
          Adicionar imagem
        </button>
      </fieldset>

      <div className={cls.actions}>
        <button type="submit" className="btn btn--primary" disabled={pendente}>{pendente ? 'Salvando…' : 'Salvar produto'}</button>
        <button type="button" className="btn" onClick={() => router.push('/admin/produtos')}>Voltar à lista</button>
      </div>
      {modo === 'editar' && temVersao ? <p className="hint" style={{ marginTop: 12 }}>Há uma versão anterior registrada. Use “Restaurar versão anterior” abaixo.</p> : null}
    </form>
  );
}
