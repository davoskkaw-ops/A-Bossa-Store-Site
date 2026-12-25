'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ComponentProps } from 'react';
import styles from '@/app/admin/admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { FotoPeca } from '@/components/ui/FotoPeca';
import cls from './admin.module.css';
import { AreaField, Marcar } from './campos';
import { DadosDaFoto } from './DadosDaFoto';
import { prepararFoto } from './comprimirFoto';
import { RecorteDaPeca, type RecorteNaLoja } from './RecorteDaPeca';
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

/** Limite somado das fotos enviadas em um salvamento: acima disso o servidor recusa o formulário inteiro. */
const MAX_ENVIO_CHARS = 940_000;
const LIMITE_FOTO_BYTES = 200 * 1024;

type TextoProps = Omit<ComponentProps<typeof TextField>, 'onChange' | 'error' | 'hint'> & { onChange: (v: string) => void; erro?: string; ajuda?: string };
const Texto = ({ onChange, erro, ajuda, ...p }: TextoProps) => <TextField {...p} error={erro} hint={ajuda} onChange={(e) => onChange(e.target.value)} />;
type AreaProps = Omit<ComponentProps<typeof AreaField>, 'onChange' | 'error' | 'hint'> & { onChange: (v: string) => void; erro?: string; ajuda?: string };
const Area = ({ onChange, erro, ajuda, ...p }: AreaProps) => <AreaField {...p} error={erro} hint={ajuda} onChange={(e) => onChange(e.target.value)} />;

type Variante = ProdutoInput['variants'][number];
type Imagem = ProdutoInput['images'][number];

export interface ProductFormProps {
  modo: 'novo' | 'editar';
  produtoId?: string;
  inicial: ProdutoInput;
  /** Muda quando a peça é restaurada ou arquivada fora do formulário: os campos passam a mostrar os valores atuais. */
  reposicao?: string;
  /** Como a abertura mostra a peça hoje, com os arquivos da loja, e se ela é um dos destaques. */
  naLoja?: RecorteNaLoja;
}

/** Formulário de produto. Preço em reais é convertido no servidor (parseBRLToCents). Erros aparecem no campo. */
export function ProductForm({ modo, produtoId, inicial, reposicao, naLoja }: ProductFormProps) {
  const router = useRouter();
  const [v, setV] = useState<ProdutoInput>(inicial);
  const [erros, setErros] = useState<Erros>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [pendente, iniciar] = useTransition();
  const [preparando, setPreparando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const alvo = useRef<number | undefined>(undefined);

  const [reposto, setReposto] = useState(reposicao);
  if (reposto !== reposicao) {
    setReposto(reposicao);
    setV(inicial);
    setErros({});
    setAviso(null);
  }

  // Os avisos da vitrine e do estúdio apontam para as fotos da ficha. A tela de carregamento gasta a rolagem do endereço
  // antes de os campos existirem: ao aparecer, a ficha desce até o bloco pedido.
  useEffect(() => {
    const bloco = window.location.hash.slice(1);
    if (bloco === 'fotos' || bloco === 'recorte') document.getElementById(bloco)?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, []);

  const set = <K extends keyof ProdutoInput>(k: K, val: ProdutoInput[K]) => setV((atual) => ({ ...atual, [k]: val }));
  const setVar = (i: number, patch: Partial<Variante>) =>
    setV((atual) => ({ ...atual, variants: atual.variants.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) }));
  const setImg = (i: number, patch: Partial<Imagem>) =>
    setV((atual) => ({ ...atual, images: atual.images.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) }));
  /** Leva para a tela o estoque de agora onde o que ela mostrava ficou para trás. Quantidade digitada sobre valor atual fica. */
  const conferirEstoques = (estoques: Record<string, number>) =>
    setV((atual) => ({
      ...atual,
      variants: atual.variants.map((x) => {
        const agora = estoques[x.sku.trim().toUpperCase()];
        return agora === undefined || agora === x.estoqueMostrado ? x : { ...x, stock: agora, estoqueMostrado: agora };
      }),
    }));
  const alternarOpcao = (k: OptionKey) =>
    set('optionKeys', v.optionKeys.includes(k) ? v.optionKeys.filter((x) => x !== k) : [...v.optionKeys, k]);

  const mover = (i: number, d: -1 | 1) =>
    setV((atual) => {
      const images = [...atual.images];
      if (!images[i + d]) return atual;
      [images[i], images[i + d]] = [images[i + d], images[i]];
      return { ...atual, images };
    });

  /** Prepara as fotos no aparelho. Com índice, troca a foto daquela posição; sem, acrescenta ao fim. */
  async function receberFotos(arquivos: File[], indice?: number) {
    setAviso(null);
    setPreparando(true);
    try {
      for (const arquivo of arquivos) {
        const foto = await prepararFoto(arquivo, LIMITE_FOTO_BYTES);
        // Foto nova começa sem autorização: a marca vale para a foto, e não para o lugar dela na lista.
        if (indice !== undefined) setImg(indice, { ...foto, autorizada: false, recorte: false, placeholder: false });
        else {
          setV((atual) => ({
            ...atual,
            images: [...atual.images.filter((im) => im.src || im.alt.trim()), { alt: '', art: atual.category, kind: 'frente', placeholder: false, ...foto, color: '', recorte: false, autorizada: false }],
          }));
        }
      }
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não foi possível ler a foto.' });
    } finally {
      setPreparando(false);
    }
  }
  const escolher = (indice?: number) => {
    alvo.current = indice;
    if (!arquivo.current) return;
    arquivo.current.multiple = indice === undefined;
    arquivo.current.click();
  };

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const envio = v.images.reduce((n, im) => n + (im.src?.startsWith('data:') ? im.src.length : 0), 0);
    if (envio > MAX_ENVIO_CHARS) {
      setErros({ images: 'São fotos demais para um só salvamento. Deixe até três fotos novas na peça.' });
      setAviso({ tipo: 'erro', texto: 'As fotos passaram do tamanho aceito. Nada foi salvo.' });
      return;
    }
    iniciar(async () => {
      try {
        const r = await salvarProdutoAction({ ...v, id: modo === 'editar' ? produtoId : undefined });
        if (r.estoques) conferirEstoques(r.estoques);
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

      <fieldset id="fotos" className={styles.fieldset}>
        <legend>Fotos</legend>
        <p className="hint" style={{ margin: '0 0 16px' }}>A primeira foto da peça em repouso é a principal da loja. Envie JPG, PNG ou WebP.</p>
        <input
          ref={arquivo}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          tabIndex={-1}
          aria-label="Escolher fotos"
          onChange={(e) => {
            const lista = [...(e.target.files ?? [])];
            e.target.value = '';
            if (lista.length) void receberFotos(lista, alvo.current);
          }}
        />
        <ol className={cls.itens}>
          {v.images.map((im, i) => (
            <li key={i} className={`${cls.item} ${cls.comFoto}`}>
              {im.src ? (
                <FotoPeca src={im.src} alt={im.alt || `Foto ${i + 1}`} recorte={im.recorte || undefined} proporcao="3 / 4" sizes="132px" className={cls.fotoItem} />
              ) : (
                <button type="button" className={cls.fotoVazia} disabled={preparando} onClick={() => escolher(i)}>Enviar a foto {i + 1}</button>
              )}
              <div>
                <Texto id={`alt-${i}`} label={`Texto alternativo da foto ${i + 1} *`} value={im.alt} onChange={(s) => setImg(i, { alt: s })} erro={erros[`images.${i}.alt`] ?? erros[`images.${i}.src`]} maxLength={200} ajuda="Descreva a foto para quem usa leitor de tela." />
                <div className={styles.formGrid} data-duas="">
                  <SelectField id={`kind-${i}`} label="Tipo de foto" value={im.kind} onChange={(e) => setImg(i, { kind: e.target.value as Imagem['kind'] })}>
                    <option value="frente">Peça em repouso</option>
                    <option value="corpo">No corpo</option>
                  </SelectField>
                  <Texto id={`foto-cor-${i}`} label="Cor mostrada" value={im.color ?? ''} onChange={(s) => setImg(i, { color: s })} list="cores-da-peca" ajuda="Vazio vale para todas as cores." />
                </div>
                {im.src ? (
                  <Marcar checked={im.placeholder} onChange={(e) => setImg(i, { placeholder: e.target.checked })}>Foto de exemplo, ainda será trocada</Marcar>
                ) : null}
                {im.src ? <DadosDaFoto id={`foto-${i}`} foto={im} onAutorizar={(autorizada) => setImg(i, { autorizada })} /> : null}
                <div className={cls.actions}>
                  {im.src ? <button type="button" className={cls.botaoFoto} disabled={preparando} onClick={() => escolher(i)} aria-label={`Trocar a foto ${i + 1}`}>Trocar</button> : null}
                  <button type="button" className={cls.botaoFoto} disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Mover a foto ${i + 1} para antes`}>Mover para antes</button>
                  <button type="button" className={cls.botaoFoto} disabled={i === v.images.length - 1} onClick={() => mover(i, 1)} aria-label={`Mover a foto ${i + 1} para depois`}>Mover para depois</button>
                  <button type="button" className={cls.botaoFoto} onClick={() => set('images', v.images.filter((_, idx) => idx !== i))} aria-label={`Remover a foto ${i + 1}`}>Remover</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <datalist id="cores-da-peca">{[...new Set(v.variants.map((x) => x.color).filter(Boolean))].map((c) => <option key={c} value={c} />)}</datalist>
        {erros.images ? <p className={cls.erro} role="alert">{erros.images}</p> : null}
        <button type="button" className="btn" style={{ marginTop: 8 }} disabled={preparando} onClick={() => escolher()}>{preparando ? 'Preparando…' : 'Adicionar fotos'}</button>
      </fieldset>

      <RecorteDaPeca
        key={reposicao}
        valor={v.recorte ?? null}
        peca={{ nome: v.name, categoria: v.category, cor: v.variants.find((x) => x.color)?.color ?? '' }}
        naLoja={naLoja}
        erros={erros}
        ocupado={preparando}
        onOcupado={setPreparando}
        onChange={(recorte) => set('recorte', recorte)}
      />

      <fieldset className={styles.fieldset}>
        <legend>Dados do produto</legend>
        <div className={styles.formGrid}>
          <Texto id="name" label="Título *" value={v.name} onChange={(x) => set('name', x)} erro={erros.name} maxLength={120} />
          <Texto id="brand" label="Marca *" value={v.brand} onChange={(x) => set('brand', x)} erro={erros.brand} maxLength={60} />
          <SelectField id="category" label="Categoria" value={v.category} onChange={(e) => set('category', e.target.value as ProdutoInput['category'])} error={erros.category}>
            {ART_KINDS.map((k) => <option key={k} value={k}>{ART_LABEL[k]}</option>)}
          </SelectField>
          <SelectField id="department" label="Departamento" value={v.department} onChange={(e) => set('department', e.target.value as Department)} error={erros.department}>
            {(Object.keys(DEPARTMENT_LABEL) as Department[]).map((d) => <option key={d} value={d}>{DEPARTMENT_LABEL[d]}</option>)}
          </SelectField>
          <SelectField id="status" label="Situação" value={v.status} onChange={(e) => set('status', e.target.value as ProductStatus)} error={erros.status} hint="Só a peça publicada aparece na loja.">
            {(Object.keys(PRODUCT_STATUS_LABEL) as ProductStatus[]).map((s) => <option key={s} value={s}>{PRODUCT_STATUS_LABEL[s]}</option>)}
          </SelectField>
          <Texto id="tags" label="Palavras de busca" value={v.tags} onChange={(x) => set('tags', x)} ajuda="Separe por vírgula." />
        </div>
        <Marcar checked={v.unisex} onChange={(e) => set('unisex', e.target.checked)}>Unissex: aparece em Feminino e em Masculino, com o mesmo estoque</Marcar>
        <Marcar checked={v.isNew} onChange={(e) => set('isNew', e.target.checked)}>Novidade</Marcar>
        <Marcar checked={!!v.needsProtection} onChange={(e) => set('needsProtection', e.target.checked)}>Exige proteção na embalagem: a expedição só libera com a foto da proteção</Marcar>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Preço</legend>
        <div className={styles.formGrid}>
          <Texto id="price" label="Preço em reais *" value={v.priceText} onChange={(x) => set('priceText', x)} erro={erros.priceText} ajuda="Por exemplo, 189,00." inputMode="decimal" />
          <Texto id="cost" label="Custo unitário em reais" value={v.costText} onChange={(x) => set('costText', x)} erro={erros.costText} ajuda="Sem custo, o lucro fica incompleto." inputMode="decimal" />
          <Texto id="unit-expense" label="Despesas por unidade em reais" value={v.unitExpenseText ?? ''} onChange={(x) => set('unitExpenseText', x)} erro={erros.unitExpenseText} ajuda="Embalagem e separação. Entram no preço sugerido e no lucro." inputMode="decimal" />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Textos</legend>
        <Area id="description" label="Descrição *" value={v.description} onChange={(x) => set('description', x)} erro={erros.description} maxLength={1000} />
        <div className={styles.formGrid} data-duas="">
          <Area id="details" label="Detalhes" value={v.details} onChange={(x) => set('details', x)} ajuda="Um por linha, por exemplo: Linho 100%." />
          <Area id="care" label="Cuidados" value={v.care} onChange={(x) => set('care', x)} maxLength={400} />
        </div>
        <div className={styles.formGrid}>
          <Texto id="fit" label="Caimento" value={v.fit ?? ''} onChange={(x) => set('fit', x)} maxLength={200} ajuda="Como a peça cai no corpo." />
          <Texto id="material" label="Material" value={v.material ?? ''} onChange={(x) => set('material', x)} maxLength={60} ajuda="Relógios e acessórios." />
          <Texto id="olfactoryFamily" label="Família olfativa" value={v.olfactoryFamily ?? ''} onChange={(x) => set('olfactoryFamily', x)} maxLength={40} ajuda="Só para perfumes." />
          <Texto id="diameterMm" label="Diâmetro em mm" value={v.diameterMm ?? ''} onChange={(x) => set('diameterMm', x)} inputMode="numeric" maxLength={3} ajuda="Só para relógios." />
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Variações</legend>
        <div className="chips" role="group" aria-label="Opções da peça" style={{ marginBottom: 20 }}>
          {(Object.keys(OPTION_LABEL) as OptionKey[]).map((k) => (
            <button key={k} type="button" className="chip" aria-pressed={v.optionKeys.includes(k)} onClick={() => alternarOpcao(k)}>
              {OPTION_LABEL[k]}
            </button>
          ))}
        </div>
        {erros.variants ? <p className={cls.erro} role="alert">{erros.variants}</p> : null}
        <ol className={cls.itens}>
          {v.variants.map((x, i) => (
            <li key={i} className={cls.item}>
              <p className={cls.itemTitulo}>{[x.color, x.size, x.volume].filter(Boolean).join(', ') || `Variação ${i + 1}`}</p>
              <div className={styles.formGrid} data-par="">
                <Texto id={`sku-${i}`} label="Código (SKU) *" value={x.sku} onChange={(s) => setVar(i, { sku: s })} erro={erros[`variants.${i}.sku`]} maxLength={40} />
                {temCor ? <Texto id={`cor-${i}`} label="Cor" value={x.color} onChange={(s) => setVar(i, { color: s })} erro={erros[`variants.${i}.color`]} /> : null}
                {temTam ? <Texto id={`tam-${i}`} label="Tamanho" value={x.size} onChange={(s) => setVar(i, { size: s })} erro={erros[`variants.${i}.size`]} /> : null}
                {temVol ? <Texto id={`vol-${i}`} label="Volume" value={x.volume} onChange={(s) => setVar(i, { volume: s })} erro={erros[`variants.${i}.volume`]} /> : null}
                <Texto id={`estoque-${i}`} label="Estoque físico" type="number" value={String(x.stock)} onChange={(s) => setVar(i, { stock: Number(s) })} erro={erros[`variants.${i}.stock`]} inputMode="numeric" />
                <Texto id={`minimo-${i}`} label="Estoque mínimo" value={x.minStockText ?? ''} onChange={(s) => setVar(i, { minStockText: s })} erro={erros[`variants.${i}.minStock`]} inputMode="numeric" ajuda="Vazio usa o limite geral." />
                <Texto id={`peso-${i}`} label="Peso em gramas" value={x.weightText ?? ''} onChange={(s) => setVar(i, { weightText: s })} erro={erros[`variants.${i}.weight`]} inputMode="numeric" ajuda="Para calcular o frete." />
                <Texto id={`dim-${i}`} label="Dimensões em cm" value={x.dimensionsText ?? ''} onChange={(s) => setVar(i, { dimensionsText: s })} erro={erros[`variants.${i}.dimensions`]} ajuda="Comprimento x largura x altura, como 30x20x5." />
              </div>
              <button type="button" className={cls.botaoFoto} disabled={v.variants.length <= 1} onClick={() => set('variants', v.variants.filter((_, idx) => idx !== i))} aria-label={`Remover a variação ${i + 1}`}>
                Remover variação
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn" style={{ margin: '8px 0 20px' }} onClick={() => set('variants', [...v.variants, { sku: '', color: '', size: '', volume: '', stock: 0, weightText: '', dimensionsText: '', minStockText: '' }])}>
          Adicionar variação
        </button>
        {modo === 'editar' ? (
          <Area id="motivo-estoque" label="Motivo da mudança de estoque" value={v.motivoEstoque ?? ''} onChange={(x) => set('motivoEstoque', x)} erro={erros.motivoEstoque} ajuda="Obrigatório só quando você altera o estoque físico. Fica no histórico." maxLength={200} />
        ) : null}
      </fieldset>

      <div className={cls.actions}>
        <button type="submit" className="btn btn--primary" disabled={pendente || preparando}>{pendente ? 'Salvando…' : 'Salvar produto'}</button>
        <button type="button" className={cls.botaoFoto} onClick={() => router.push('/admin/produtos')}>Voltar sem salvar</button>
      </div>
      <p className="hint" style={{ margin: '10px 0 0' }}>* Campo obrigatório.</p>
      {Object.keys(erros).length > 0 ? <p className={cls.erro}>Há campos para corrigir acima.</p> : null}
    </form>
  );
}
