'use client';

// Coluna de compra da peça (prompt, seção 11): nome, preço, "Cor" com o nome e amostras circulares, "Tamanho"
// em linha e o botão café "Adicionar à sacola"; com a escolha esgotada, o botão dá lugar ao aviso de reposição. A escolha e os avisos vivem em ProductPdp, que também conduz a galeria.
import { useEffect, useRef } from 'react';
import { BagIcon } from '@/components/site/Icons';
import { formatBRL } from '@/lib/domain/money';
import { FavoriteButton } from './FavoriteButton';
import type { TextosDoAviso } from '@/lib/data/types';
import { AvisoReposicao } from './AvisoReposicao';
import { colorsOf, esgotamento, findVariant, missingChoice, sizesOf, volumesOf, type ProductView, type Selection } from './product-options';
import { swatchFor } from './labels';
import styles from './produto.module.css';

export type CampoDeEscolha = 'cor' | 'tamanho' | 'volume';

export interface AvisoDeCompra {
  tom: 'ok' | 'erro' | 'alerta';
  texto: string;
  /** Quando o aviso fala de uma escolha, aparece junto dela. Sem campo, aparece abaixo do botão. */
  campo?: CampoDeEscolha;
}

/**
 * Medidas da coluna no celular, em px: `blocos` é a soma das alturas de cor, tamanho e volume; `corte` é
 * onde a dobra deve cair quando nem tudo cabe (depois das amostras ou dos textos, com o próximo rótulo à vista).
 * A galeria usa as duas para reservar a altura da foto sem salto de tela. Os números acompanham os
 * espaçamentos mínimos de produto.module.css: mudou lá, ajuste aqui.
 */
export function medidasDaColuna(product: ProductView): { blocos: number; corte: number } {
  type Bloco = 'amostras' | 'opcoes' | 'texto';
  const lista: Bloco[] = [];
  const quantos = [colorsOf(product).length, sizesOf(product).length, volumesOf(product).length];
  quantos.forEach((n, k) => {
    if (n > 1) lista.push(k === 0 ? 'amostras' : 'opcoes');
    else if (n === 1) lista.push('texto');
  });
  const altura = (b: Bloco, anterior?: Bloco) =>
    b === 'amostras' ? 87 : b === 'opcoes' ? (anterior === 'amostras' || anterior === 'opcoes' ? 92 : 96) : anterior === 'texto' ? 27 : 39;
  const blocos = lista.reduce((soma, b, k) => soma + altura(b, lista[k - 1]), 0);
  // Até o preço são 76 px. A dobra vem antes do primeiro seletor de opções (rótulo à vista) ou antes do botão.
  const primeiroSeletor = lista.indexOf('opcoes');
  const antes = primeiroSeletor < 0 ? lista : lista.slice(0, primeiroSeletor);
  const corte = 76 + antes.reduce((soma, b, k) => soma + altura(b, antes[k - 1]), 0) + (primeiroSeletor < 0 ? 12 : 41);
  return { blocos, corte };
}

export interface ProductBuyProps {
  product: ProductView;
  threshold: number;
  isLoggedIn: boolean;
  favorited: boolean;
  sel: Selection;
  aviso: AvisoDeCompra | null;
  /** Escolha que faltou ao tentar adicionar: o foco vai até ela. `vez` muda a cada tentativa. */
  falta: { campo: CampoDeEscolha; vez: number } | null;
  /** A combinação escolhida já está na sacola. */
  naSacola: boolean;
  onCor: (cor: string) => void;
  onTamanho: (tamanho: string) => void;
  onVolume: (volume: string) => void;
  /** Toque em uma opção que não existe na cor escolhida: a página explica o motivo. */
  onInexistente: (campo: 'tamanho' | 'volume', valor: string) => void;
  onAdicionar: () => void;
  /** Aviso de reposição: e-mail digitado e e-mail de cada variação já pedida (por SKU). */
  emailDoAviso: string;
  avisosPedidos: Record<string, string>;
  onEmailDoAviso: (email: string) => void;
  onAvisoPedido: (sku: string, email: string) => void;
  /** Tentou pedir o aviso sem escolher o tamanho ou o volume. */
  onAvisoSemEscolha: (campo: CampoDeEscolha) => void;
  textosDoAviso: TextosDoAviso;
  envioDeEmail: boolean;
}

export const TEXTO_DA_ESCOLHA: Record<CampoDeEscolha, string> = { cor: 'uma cor', tamanho: 'um tamanho', volume: 'um volume' };

export function ProductBuy({
  product,
  threshold,
  isLoggedIn,
  favorited,
  sel,
  aviso,
  falta,
  naSacola,
  onCor,
  onTamanho,
  onVolume,
  onInexistente,
  onAdicionar,
  emailDoAviso,
  avisosPedidos,
  onEmailDoAviso,
  onAvisoPedido,
  onAvisoSemEscolha,
  textosDoAviso,
  envioDeEmail,
}: ProductBuyProps) {
  const grupoCor = useRef<HTMLFieldSetElement>(null);
  const grupoTamanho = useRef<HTMLFieldSetElement>(null);
  const grupoVolume = useRef<HTMLFieldSetElement>(null);

  // Se uma escolha faltar, o foco vai até ela.
  useEffect(() => {
    if (!falta) return;
    const alvo = { cor: grupoCor, tamanho: grupoTamanho, volume: grupoVolume }[falta.campo].current;
    alvo?.focus();
  }, [falta]);

  const cores = colorsOf(product);
  // Todos os tamanhos da peça, sempre na mesma ordem: o que não existe na cor escolhida aparece riscado.
  const tamanhos = sizesOf(product);
  const tamanhosDaCor = sizesOf(product, sel.color);
  const volumes = volumesOf(product);
  const variante = findVariant(product, sel);

  const esgotada = esgotamento(product, sel);
  const escolhaQueFalta = esgotada ? missingChoice(product, sel) : null;

  let estoque = '';
  if (variante && variante.available > 0) {
    if (variante.available <= threshold) {
      estoque = `Restam ${variante.available} ${variante.available === 1 ? 'unidade' : 'unidades'}.`;
    } else estoque = 'Em estoque.';
  }

  const avisoDe = (campo: CampoDeEscolha) => (aviso && aviso.campo === campo ? aviso : null);
  const avisoGeral = aviso && !aviso.campo ? aviso : null;

  function mensagemDoCampo(campo: CampoDeEscolha) {
    const a = avisoDe(campo);
    if (!a) return null;
    return (
      <p id={`aviso-${campo}`} className={styles.msgCampo} data-tom={a.tom} role={a.tom === 'erro' ? 'alert' : 'status'}>
        {a.texto}
      </p>
    );
  }

  return (
    <div className={styles.compra}>
      <h1 className={styles.titulo}>{product.name}</h1>
      <p className={styles.preco}>
        {formatBRL(product.priceCents)}{' '}
        <span className={styles.precoEstado} role="status">
          {esgotada === 'peca' ? 'Esgotado' : esgotada === 'cor' ? `Esgotado na cor ${sel.color}` : ''}
        </span>
      </p>

      {cores.length > 1 ? (
        <fieldset
          ref={grupoCor}
          tabIndex={-1}
          className={styles.grupo}
          aria-describedby={avisoDe('cor') ? 'aviso-cor' : undefined}
        >
          <legend className={styles.rotulo}>Cor{sel.color ? ` · ${sel.color}` : ''}</legend>
          <div className={styles.cores}>
            {cores.map((c) => (
              <button
                key={c}
                type="button"
                className={styles.cor}
                aria-pressed={sel.color === c}
                aria-label={`Cor ${c}`}
                title={c}
                onClick={() => onCor(c)}
              >
                <span className={styles.corPonto} style={{ background: swatchFor(c) }} aria-hidden="true" />
              </button>
            ))}
          </div>
          {mensagemDoCampo('cor')}
        </fieldset>
      ) : cores.length === 1 ? (
        <p className={styles.unica}>Cor · {cores[0]}</p>
      ) : null}

      {tamanhosDaCor.length > 1 || (tamanhosDaCor.length === 1 && tamanhos.length > 1) ? (
        <fieldset
          ref={grupoTamanho}
          tabIndex={-1}
          className={styles.grupo}
          aria-describedby={avisoDe('tamanho') ? 'aviso-tamanho' : undefined}
        >
          <legend className={styles.rotulo}>Tamanho</legend>
          <div className={styles.tamanhos} data-largos={tamanhos.some((t) => t.length > 3) ? 'sim' : 'nao'}>
            {tamanhos.map((t) => {
              const v = findVariant(product, { ...sel, size: t });
              const motivo = !v ? 'inexistente' : v.available <= 0 ? 'esgotado' : null;
              const rotulo =
                motivo === 'inexistente'
                  ? `Tamanho ${t}, indisponível${sel.color ? ` na cor ${sel.color}` : ''}`
                  : motivo === 'esgotado'
                    ? `Tamanho ${t}, esgotado`
                    : `Tamanho ${t}`;
              return (
                <button
                  key={t}
                  type="button"
                  className={styles.tamanho}
                  aria-pressed={sel.size === t}
                  data-esgotado={motivo === 'esgotado' ? '' : undefined}
                  aria-disabled={motivo === 'inexistente' ? true : undefined}
                  aria-label={rotulo}
                  onClick={() => (motivo === 'inexistente' ? onInexistente('tamanho', t) : onTamanho(t))}
                >
                  {t}
                </button>
              );
            })}
          </div>
          {mensagemDoCampo('tamanho')}
        </fieldset>
      ) : tamanhosDaCor.length === 1 ? (
        <p className={styles.unica}>Tamanho · {tamanhosDaCor[0]}</p>
      ) : null}

      {volumes.length > 1 ? (
        <fieldset
          ref={grupoVolume}
          tabIndex={-1}
          className={styles.grupo}
          aria-describedby={avisoDe('volume') ? 'aviso-volume' : undefined}
        >
          <legend className={styles.rotulo}>Volume</legend>
          <div className={styles.tamanhos} data-largos={volumes.some((v) => v.length > 3) ? 'sim' : 'nao'}>
            {volumes.map((vol) => {
              const v = findVariant(product, { ...sel, volume: vol });
              const motivo = !v ? 'inexistente' : v.available <= 0 ? 'esgotado' : null;
              return (
                <button
                  key={vol}
                  type="button"
                  className={styles.tamanho}
                  aria-pressed={sel.volume === vol}
                  data-esgotado={motivo === 'esgotado' ? '' : undefined}
                  aria-disabled={motivo === 'inexistente' ? true : undefined}
                  aria-label={motivo === 'esgotado' ? `Volume ${vol}, esgotado` : motivo ? `Volume ${vol}, indisponível` : `Volume ${vol}`}
                  onClick={() => (motivo === 'inexistente' ? onInexistente('volume', vol) : onVolume(vol))}
                >
                  {vol}
                </button>
              );
            })}
          </div>
          {mensagemDoCampo('volume')}
        </fieldset>
      ) : volumes.length === 1 ? (
        <p className={styles.unica}>Volume · {volumes[0]}</p>
      ) : null}

      {!esgotada ? (
        <button type="button" className={`btn btn--primary btn--block ${styles.adicionar}`} onClick={onAdicionar}>
          <BagIcon />
          Adicionar à sacola
        </button>
      ) : variante || escolhaQueFalta ? (
        <AvisoReposicao
          productId={product.id}
          sku={variante?.sku}
          opcao={[sel.color, sel.size && `tamanho ${sel.size}`, sel.volume].filter(Boolean).join(', ')}
          faltaEscolher={escolhaQueFalta ? TEXTO_DA_ESCOLHA[escolhaQueFalta] : undefined}
          email={emailDoAviso}
          onEmail={onEmailDoAviso}
          pedidoPara={variante ? avisosPedidos[variante.sku] : undefined}
          onPedido={onAvisoPedido}
          textos={textosDoAviso}
          envioConfigurado={envioDeEmail}
          onFaltaEscolha={() => (escolhaQueFalta ? onAvisoSemEscolha(escolhaQueFalta) : undefined)}
        />
      ) : null}

      <p className={styles.estado} role="status" aria-live="polite">
        {[estoque, naSacola ? 'Esta combinação já está na sacola.' : ''].filter(Boolean).join(' ')}
      </p>

      {avisoGeral ? (
        <p className={styles.msgAcao} data-tom={avisoGeral.tom} role={avisoGeral.tom === 'erro' ? 'alert' : 'status'}>
          {avisoGeral.texto}
        </p>
      ) : null}

      <div className={styles.favorito}>
        <FavoriteButton
          productId={product.id}
          initial={favorited}
          isLoggedIn={isLoggedIn}
          nextPath={`/produto/${product.slug}`}
        />
      </div>
    </div>
  );
}
