'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from '@/app/admin/admin.module.css';
import cls from './admin.module.css';
import { dataHora } from './format';
import { TextField, SelectField } from '@/components/store/Field';
import { CloseButton } from '@/components/site/CloseButton';
import { Marcar } from './campos';
import { Icone } from './icones';
import { Badge, Miniatura } from './ui';
import { comprimirFoto } from './comprimirFoto';
import { ContadorDeUnidades } from './ContadorDeUnidades';
import { textoEtapa } from './etapas';
import { ProtecaoNaEmbalagem } from './ProtecaoNaEmbalagem';
import { SaidaParaEntrega } from './SaidaParaEntrega';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import {
  definirVolumesAction,
  iniciarSeparacaoAction,
  liberarExpedicaoAction,
  marcarDisponivelAction,
  marcarEnviadoAction,
  registrarConsultaAction,
  registrarFotoAction,
  reabrirSeparacaoAction,
  salvarConferenciaAction,
  salvarRastreioAction,
} from '@/app/actions/admin';
import type { FotoInput, Resultado } from '@/lib/services/fulfillment';

interface Item { src?: string; sku: string; name: string; optionsLabel: string; qty: number }
interface FotoTela { id: string; step: string; sku?: string; label: string; takenAt: string; imagem: boolean }

/** Volume (ou o pedido de um volume só) como a tela recebe do servidor. As miniaturas vêm da rota privada. */
export interface PacoteTela {
  id: string;
  numero: number;
  multiplo: boolean;
  skus: string[];
  /** Unidades de cada peça neste volume, e quantas delas o servidor já tem como conferidas. */
  unidades: Record<string, number>;
  conferidas: Record<string, number>;
  fotos: FotoTela[];
  liberado: boolean;
  enviado: boolean;
  rastreio?: string;
  /** Quem saiu com a caixa, na entrega da própria loja. */
  entregador?: string;
  faltam: string[];
  etapaPendente: { etapa: string; rotulo: string } | null;
  ultimoSalvamento?: string;
}

export interface PackingFlowProps {
  orderId: string;
  itens: Item[];
  /** Proteção extra na caixa: se é exigida, se veio de uma peça e se quem está aqui pode dispensar. */
  protecao: { exigida: boolean; daPeca: boolean; podeDispensar: boolean };
  retirada: boolean;
  /** Só a transportadora posta a caixa e devolve um código. */
  comRastreio: boolean;
  /** Por que cada passo não cabe agora. Null = cabe, e só então o controle aparece. */
  recusa: Record<'iniciar' | 'registrar' | 'enviar' | 'disponivel' | 'reabrir', string | null>;
  pacotes: PacoteTela[];
  podeDividir: boolean;
  fotosDisponiveis: boolean;
  /** true na prévia: a foto é simulada, guardada só no estado da prévia. */
  fotosEmPrevia: boolean;
  acessos: { at: string; actor: string }[];
}

type FotoEnvio = Omit<FotoInput, 'dataUrl'>;
interface Rascunho { dataUrl: string; erro: string; salvoEm: string; foto: FotoEnvio }

const PREFIXO_RASCUNHO = 'bossa-expedicao';
const MAX_VOLUMES_TELA = 5;

/** Chave do rascunho: pedido, volume, etapa e item. Uma chave por foto pendente. */
function chaveRascunho(orderId: string, volumeId: string, foto: FotoEnvio): string {
  return [PREFIXO_RASCUNHO, orderId, volumeId, foto.step, foto.sku ?? foto.tipo ?? 'lacre'].join(':');
}

/** Rascunhos de foto guardados neste aparelho (localStorage). Não contam como registro no servidor. */
function useRascunhos(orderId: string) {
  const [mapa, setMapa] = useState<Record<string, Rascunho>>({});

  useEffect(() => {
    const lidos: Record<string, Rascunho> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const chave = localStorage.key(i);
        if (!chave?.startsWith(`${PREFIXO_RASCUNHO}:${orderId}:`)) continue;
        const bruto = localStorage.getItem(chave);
        if (bruto) lidos[chave] = JSON.parse(bruto) as Rascunho;
      }
    } catch {
      // Armazenamento bloqueado ou dado corrompido: a tela segue sem rascunhos.
    }
    setMapa(lidos);
  }, [orderId]);

  function salvar(chave: string, r: Rascunho) {
    setMapa((m) => ({ ...m, [chave]: r }));
    try {
      localStorage.setItem(chave, JSON.stringify(r));
    } catch {
      // Cheio ou bloqueado: o rascunho fica só nesta tela até a página ser recarregada.
    }
  }

  function remover(chave: string) {
    setMapa((m) => {
      const copia = { ...m };
      delete copia[chave];
      return copia;
    });
    try {
      localStorage.removeItem(chave);
    } catch {
      // Nada a fazer: a chave já saiu da tela.
    }
  }

  return { mapa, salvar, remover };
}

/** Abre a câmera do aparelho ou a escolha de arquivo. */
function BotaoFoto({ rotulo, desabilitado, aoEscolher }: { rotulo: string; desabilitado: boolean; aoEscolher: (arquivo: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={cls.botaoFoto} disabled={desabilitado} onClick={() => ref.current?.click()}>
        {rotulo}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = '';
          if (arquivo) aoEscolher(arquivo);
        }}
      />
    </>
  );
}

function DividirVolumes({
  orderId,
  itens,
  executar,
  pendente,
}: {
  orderId: string;
  itens: Item[];
  executar: (fn: () => Promise<Resultado>) => void;
  pendente: boolean;
}) {
  const [quantidade, setQuantidade] = useState(2);
  const [escolha, setEscolha] = useState<Record<string, number>>({});
  // Uma linha por unidade: duas da mesma peça podem ir em caixas diferentes.
  const unidades = itens.flatMap((item) => Array.from({ length: item.qty }, (_, i) => ({ item, n: i + 1, chave: `${item.sku}#${i + 1}` })));
  const maximo = Math.min(MAX_VOLUMES_TELA, unidades.length);
  const volumeDo = (chave: string) => Math.min(escolha[chave] ?? 1, quantidade);
  const grupos = Array.from({ length: quantidade }, (_, i) => {
    const nesta = unidades.filter((u) => volumeDo(u.chave) === i + 1);
    return itens.map((it) => ({ sku: it.sku, qty: nesta.filter((u) => u.item === it).length })).filter((g) => g.qty > 0);
  });
  const algumVazio = grupos.some((g) => g.length === 0);

  return (
    <section className={cls.step} aria-labelledby="dividir-volumes">
      <h3 id="dividir-volumes">Mais de uma caixa?</h3>
      <p>Divida o pedido em volumes. Cada um terá conferência, fotos e lacre próprios.</p>
      <div style={{ maxWidth: 240 }}>
        <SelectField id="quantidade-volumes" label="Quantidade de volumes" value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))}>
          {Array.from({ length: maximo - 1 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n}</option>)}
        </SelectField>
      </div>
      <ul className={cls.checkList}>
        {unidades.map(({ item: it, n, chave }) => (
          <li key={chave} className={cls.linhaVolume}>
            <Miniatura src={it.src} />
            <DadosItem item={it} quantidade={it.qty > 1 ? `unidade ${n} de ${it.qty}` : undefined} />
            <select
              aria-label={`Volume de ${it.name}, código ${it.sku}${it.qty > 1 ? `, unidade ${n} de ${it.qty}` : ''}`}
              className="select"
              value={volumeDo(chave)}
              onChange={(e) => {
                const v = Number(e.target.value);
                setEscolha((atual) => ({ ...atual, [chave]: v }));
              }}
            >
              {Array.from({ length: quantidade }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Volume {n}</option>)}
            </select>
          </li>
        ))}
      </ul>
      {algumVazio ? <p>Cada volume precisa de pelo menos um item.</p> : null}
      <button type="button" className="btn" style={{ marginTop: 14 }} disabled={pendente || algumVazio} onClick={() => executar(() => definirVolumesAction(orderId, grupos))}>
        Dividir pedido
      </button>
    </section>
  );
}

function DadosItem({ item, quantidade = `${item.qty} ${item.qty === 1 ? 'unidade' : 'unidades'}` }: { item: Item; quantidade?: string }) {
  return (
    <span>
      <span className={styles.pecaNome}>{item.name}</span>
      <span className={cls.quantidade}>{item.optionsLabel ? `${item.optionsLabel}, ` : ''}{quantidade}</span>
      <span className={styles.sub}>Código {item.sku}</span>
    </span>
  );
}

/** Registro de expedição. Um pedido de um volume usa um bloco; com volumes, um bloco por caixa. O servidor valida tudo de novo. */
export function PackingFlow(p: PackingFlowProps) {
  const acao = useAcao({ atualizarNaRecusa: true });
  const rascunhos = useRascunhos(p.orderId);
  const [contagemLocal, setContagemLocal] = useState<Record<string, Record<string, number>>>({});
  const [rastreioLocal, setRastreioLocal] = useState<Record<string, string>>({});
  const [postado, setPostado] = useState<Record<string, boolean>>({});
  const [motivoReabrir, setMotivoReabrir] = useState<Record<string, string>>({});
  const pendente = acao.pendente;
  const [enviando, setEnviando] = useState<string | null>(null);
  const [ampliada, setAmpliada] = useState<{ src: string; titulo: string } | null>(null);
  const janela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ampliada) janela.current?.showModal();
  }, [ampliada]);

  const volDe = (pk: PacoteTela) => (pk.multiplo ? pk.id : undefined);

  /** Envia a foto. Se falhar, o rascunho fica neste aparelho até o envio dar certo ou ser descartado. */
  function enviarFoto(chave: string, foto: FotoEnvio, dataUrl: string) {
    setEnviando(chave);
    acao.executar(
      () => registrarFotoAction(p.orderId, { ...foto, dataUrl }),
      () => rascunhos.remover(chave),
      (erro) =>
        rascunhos.salvar(chave, {
          dataUrl,
          erro: erro?.erro ?? 'Falha de conexão.',
          salvoEm: new Date().toISOString(),
          foto,
        }),
    );
  }

  async function capturar(pk: PacoteTela, foto: FotoEnvio, arquivo: File) {
    let dataUrl: string;
    try {
      dataUrl = await comprimirFoto(arquivo);
    } catch (e) {
      const erro = e instanceof Error ? e.message : 'Não foi possível preparar a foto.';
      acao.executar(async (): Promise<Resultado> => ({ ok: false, erro }));
      return;
    }
    enviarFoto(chaveRascunho(p.orderId, pk.id, foto), foto, dataUrl);
  }

  function contar(pk: PacoteTela, sku: string, n: number) {
    setContagemLocal((m) => ({ ...m, [pk.id]: { ...(m[pk.id] ?? pk.conferidas), [sku]: n } }));
  }

  function renderFoto(pk: PacoteTela, foto: FotoEnvio, titulo: string, apoio: string, feita: FotoTela | undefined, rotuloNovo: string, editavel: boolean) {
    const chave = chaveRascunho(p.orderId, pk.id, foto);
    const rascunho = rascunhos.mapa[chave];
    const emEnvio = pendente && enviando === chave;
    const original = feita?.imagem ? `/admin/expedicao/${p.orderId}/foto/${feita.id}` : undefined;
    const src = rascunho?.dataUrl ?? original;
    return (
      <div className={cls.photoRow} key={chave}>
        {/* Ampliar busca o original de novo, com endereço próprio, para esta abertura também ficar registrada. */}
        {src ? (
          <button type="button" className={cls.registro} aria-label={`Ampliar: ${titulo}`} onClick={() => setAmpliada({ src: rascunho?.dataUrl ?? `${original}?de=ampliada&em=${Date.now()}`, titulo })}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" />
          </button>
        ) : (
          <span className={cls.registro} aria-hidden="true"><Icone nome="camera" /></span>
        )}
        <div>
          {titulo}
          {apoio ? <small>{apoio}</small> : null}
          <small role="status" data-erro={rascunho && !emEnvio ? 'true' : undefined}>
            {emEnvio
              ? 'Enviando a foto…'
              : rascunho
                ? `Não enviada: ${rascunho.erro} A foto está guardada neste aparelho desde ${dataHora(rascunho.salvoEm)}.`
                : feita
                  ? `Registrada em ${dataHora(feita.takenAt)}`
                  : 'Falta registrar'}
          </small>
          <span className={cls.actions}>
            {rascunho && editavel ? (
              <button type="button" className={cls.botaoFoto} disabled={!p.fotosDisponiveis || pendente} onClick={() => enviarFoto(chave, rascunho.foto, rascunho.dataUrl)}>
                Enviar de novo
              </button>
            ) : null}
            {editavel ? (
              <BotaoFoto
                rotulo={feita || rascunho ? 'Repetir a foto' : rotuloNovo}
                desabilitado={!p.fotosDisponiveis || pendente}
                aoEscolher={(arquivo) => void capturar(pk, foto, arquivo)}
              />
            ) : null}
            {rascunho ? <button type="button" className={cls.botaoFoto} onClick={() => rascunhos.remover(chave)}>Descartar</button> : null}
          </span>
        </div>
      </div>
    );
  }

  function renderVolume(pk: PacoteTela) {
    const vol = volDe(pk);
    const contadas = contagemLocal[pk.id] ?? pk.conferidas;
    const rastreio = rastreioLocal[pk.id] ?? pk.rastreio ?? '';
    const editavel = !p.recusa.registrar && !pk.liberado && !pk.enviado;
    const fotoProduto = (sku: string) => pk.fotos.find((f) => f.step === 'fotos_produtos' && f.sku === sku);
    const fotoCaixa = (label: string) => pk.fotos.find((f) => f.step === 'caixa_aberta' && f.label === label);
    const lacre = pk.fotos.find((f) => f.step === 'caixa_fechada');
    const passo1 = pk.skus.every((s) => pk.conferidas[s] === pk.unidades[s]);
    const passo2 = pk.skus.every((s) => !!fotoProduto(s));
    const passo3 = !!fotoCaixa('geral') && (!p.protecao.exigida || !!fotoCaixa('protecao'));
    const passo4 = !!lacre && (!p.comRastreio || !!pk.rastreio);
    const saida = p.retirada ? 'Disponível' : pk.entregador ? 'Saiu para entrega' : 'Enviado';
    const situacao = pk.enviado ? saida : pk.liberado ? 'Liberado' : pk.etapaPendente ? `Falta: ${textoEtapa(pk.etapaPendente)}` : 'Pronto para liberar';

    const etapa = (n: number, titulo: string, feito: boolean, conteudo: ReactNode, estado = feito ? 'Concluído' : 'Pendente') => (
      <section className={cls.step} aria-labelledby={`${pk.id}-passo-${n}`}>
        <div className={cls.stepTitle}>
          <h3 id={`${pk.id}-passo-${n}`}>{n}. {titulo}</h3>
          <Badge tom={feito ? 'ok' : 'neutro'}>{estado}</Badge>
        </div>
        {conteudo}
      </section>
    );
    const nomeAcao = pk.multiplo ? 'volume' : 'expedição';

    return (
      <div key={pk.id}>
        {pk.multiplo ? <h2 id={`volume-${pk.id}`} className={`h2 ${cls.volume}`}>Volume {pk.numero}</h2> : null}
        {pk.multiplo ? <p style={{ margin: '0 0 12px' }}>{situacao}</p> : null}

        {etapa(1, 'Conferência dos itens', passo1, (
          <>
            <p>Confira a peça, a cor, o tamanho e a quantidade.</p>
            <ul className={cls.checkList}>
              {p.itens.filter((i) => pk.skus.includes(i.sku)).map((i) => {
                const total = pk.unidades[i.sku];
                const dados = <DadosItem item={{ ...i, qty: total }} quantidade={total < i.qty ? `${total} de ${i.qty} unidades neste volume` : undefined} />;
                return (
                  <li key={i.sku}>
                    {total > 1 ? (
                      <ContadorDeUnidades nome={`${i.name}, código ${i.sku}`} contadas={contadas[i.sku]} total={total} travado={!editavel} aoContar={(n) => contar(pk, i.sku, n)}>
                        <Miniatura src={i.src} />
                        {dados}
                      </ContadorDeUnidades>
                    ) : (
                      <label>
                        <input type="checkbox" checked={contadas[i.sku] === 1} onChange={(e) => contar(pk, i.sku, e.target.checked ? 1 : 0)} disabled={!editavel} />
                        <Miniatura src={i.src} />
                        {dados}
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
            {editavel ? (
              <button type="button" className="btn" style={{ marginTop: 16 }} disabled={pendente} onClick={() => acao.executar(() => salvarConferenciaAction(p.orderId, pk.skus.map((sku) => ({ sku, qty: contadas[sku] })), vol))}>
                Salvar conferência
              </button>
            ) : null}
          </>
        ))}

        {etapa(2, 'Fotos dos produtos', passo2, (
          <>
            <p>Uma foto de cada peça, com o estado visível e os acessórios. Amplie para conferir a nitidez.</p>
            {pk.skus.map((sku) => {
              const item = p.itens.find((i) => i.sku === sku);
              return renderFoto(pk, { step: 'fotos_produtos', sku, volumeId: vol }, item?.name ?? sku, item?.optionsLabel ?? '', fotoProduto(sku), 'Fotografar', editavel);
            })}
          </>
        ))}

        {etapa(3, 'Caixa aberta', passo3, (
          <>
            <p>Foto de cima, com todos os produtos à vista. Sem endereço, telefone ou documentos.</p>
            {renderFoto(pk, { step: 'caixa_aberta', tipo: 'geral', volumeId: vol }, 'Caixa com todos os produtos', '', fotoCaixa('geral'), 'Fotografar', editavel)}
            {p.protecao.exigida
              ? renderFoto(pk, { step: 'caixa_aberta', tipo: 'protecao', volumeId: vol }, 'Proteção aplicada', p.protecao.daPeca ? 'Obrigatória: exigida por uma peça deste pedido' : 'Obrigatória neste pedido', fotoCaixa('protecao'), 'Fotografar', editavel)
              : null}
            {editavel ? <ProtecaoNaEmbalagem orderId={p.orderId} volumeId={pk.id} {...p.protecao} acao={acao} /> : null}
          </>
        ))}

        {etapa(4, 'Caixa fechada e lacre', passo4, (
          <>
            {renderFoto(pk, { step: 'caixa_fechada', volumeId: vol }, 'Caixa fechada com o lacre', '', lacre, 'Fotografar', editavel)}
            {!editavel && pk.rastreio ? <p style={{ margin: '18px 0 0' }}>Código de rastreio da caixa: {pk.rastreio}</p> : null}
            {editavel && p.comRastreio ? <form
              style={{ marginTop: 18, maxWidth: 460 }}
              onSubmit={(e) => {
                e.preventDefault();
                acao.executar(() => salvarRastreioAction(p.orderId, rastreio, vol));
              }}
            >
              <TextField
                id={`rastreio-${pk.id}`}
                label="Código de rastreio da caixa"
                value={rastreio}
                onChange={(e) => setRastreioLocal((m) => ({ ...m, [pk.id]: e.target.value }))}
                autoComplete="off"
                hint="Letras e números, de 8 a 30 caracteres."
              />
              <button type="submit" className="btn" disabled={pendente}>Salvar código</button>
            </form> : null}
          </>
        ))}

        {etapa(5, `Liberar ${nomeAcao}`, pk.liberado, (
          !pk.liberado && !editavel ? (
            <p style={{ margin: 0 }}>{p.recusa.registrar}</p>
          ) : !pk.liberado ? (
            <>
              {pk.faltam.length > 0 ? (
                <div className={styles.larga}>
                  <p style={{ margin: '0 0 4px' }}>Falta para liberar {p.retirada ? 'a retirada' : 'o envio'}:</p>
                  <ul style={{ margin: '0 0 16px', paddingLeft: 20 }} aria-label="O que falta">
                    {pk.faltam.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                </div>
              ) : <p>Tudo registrado. {p.retirada ? 'Libere para a retirada.' : p.comRastreio ? 'Libere para postar.' : 'Libere para a entrega.'}</p>}
              <button
                type="button"
                className="btn btn--primary"
                disabled={pk.faltam.length > 0 || pendente}
                onClick={() => acao.executar(() => liberarExpedicaoAction(p.orderId, vol))}
              >
                Liberar {nomeAcao}
              </button>
            </>
          ) : pk.enviado ? (
            <p style={{ margin: 0 }}>{p.retirada ? 'O cliente já vê o pedido como disponível para retirada.' : pk.entregador ? `Saiu para entrega com ${pk.entregador}.` : pk.rastreio ? `Enviado com o rastreio ${pk.rastreio}.` : 'Enviado.'}</p>
          ) : p.recusa[p.retirada ? 'disponivel' : 'enviar'] ? (
            <p style={{ margin: 0 }}>{p.recusa[p.retirada ? 'disponivel' : 'enviar']}</p>
          ) : (
            <div style={{ maxWidth: 460 }}>
              <p>{p.retirada ? 'Marque quando a peça puder ser retirada. O pedido do cliente passa a mostrar.' : p.comRastreio ? 'Confirme a postagem antes de marcar como enviado.' : 'Diga quem saiu com a caixa. O cliente passa a ler que o pedido saiu para entrega.'}</p>
              {p.retirada ? (
                <button type="button" className="btn btn--primary" disabled={pendente} onClick={() => acao.executar(() => marcarDisponivelAction(p.orderId))}>
                  Marcar como disponível
                </button>
              ) : !p.comRastreio ? <SaidaParaEntrega orderId={p.orderId} volumeId={vol} acao={acao} /> : <form
                onSubmit={(e) => {
                  e.preventDefault();
                  acao.executar(() => marcarEnviadoAction(p.orderId, { trackingCode: rastreio, postado: !!postado[pk.id], volumeId: vol }));
                }}
              >
                <TextField id={`rastreio-envio-${pk.id}`} label="Código de rastreio da postagem" value={rastreio} onChange={(e) => setRastreioLocal((m) => ({ ...m, [pk.id]: e.target.value }))} autoComplete="off" />
                <Marcar checked={!!postado[pk.id]} onChange={(e) => setPostado((m) => ({ ...m, [pk.id]: e.target.checked }))}>Confirmo que o pacote foi postado.</Marcar>
                <button type="submit" className="btn btn--primary" style={{ marginTop: 8 }} disabled={!postado[pk.id] || pendente}>
                  {pk.multiplo ? 'Marcar volume como enviado' : 'Marcar como enviado'}
                </button>
              </form>}
              {!p.recusa.reabrir ? <form
                style={{ marginTop: 28 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  acao.executar(() => reabrirSeparacaoAction(p.orderId, motivoReabrir[pk.id] ?? '', vol));
                }}
              >
                <TextField
                  id={`motivo-reabrir-${pk.id}`}
                  label={`Motivo para reabrir ${pk.multiplo ? 'o volume' : 'a separação'}`}
                  value={motivoReabrir[pk.id] ?? ''}
                  onChange={(e) => setMotivoReabrir((m) => ({ ...m, [pk.id]: e.target.value }))}
                  required
                  minLength={3}
                  maxLength={200}
                />
                <button type="submit" className={cls.botaoFoto} disabled={pendente || (motivoReabrir[pk.id] ?? '').trim().length < 3}>
                  Reabrir {pk.multiplo ? 'volume' : 'separação'}
                </button>
              </form> : null}
            </div>
          )
        ), pk.enviado ? saida : pk.liberado ? 'Liberado' : 'Bloqueado')}
      </div>
    );
  }

  return (
    <div>
      <StatusMsg aviso={acao.aviso} />

      {!p.recusa.iniciar ? (
        <section className={cls.step} aria-labelledby="iniciar-sep">
          <h3 id="iniciar-sep">A separação ainda não começou</h3>
          <p>Inicie para liberar a conferência e as fotos.</p>
          <button type="button" className="btn btn--primary" disabled={pendente} onClick={() => acao.executar(() => iniciarSeparacaoAction(p.orderId))}>
            Iniciar separação
          </button>
        </section>
      ) : null}

      {p.podeDividir ? (
        <DividirVolumes orderId={p.orderId} itens={p.itens} executar={(fn) => acao.executar(fn)} pendente={pendente} />
      ) : null}

      {p.pacotes.map((pk) => renderVolume(pk))}

      <section className={cls.step} aria-labelledby="passo-6">
        <h3 id="passo-6">6. Consulta restrita</h3>
        <p>
          As fotos só aparecem para a gestão e a expedição. Cada abertura fica registrada.
          {p.fotosEmPrevia ? ' Nesta versão de teste, elas ficam guardadas só até o sistema reiniciar.' : ''}
        </p>
        <button type="button" className={cls.botaoFoto} disabled={pendente} onClick={() => acao.executar(() => registrarConsultaAction(p.orderId))}>
          Registrar consulta
        </button>
        {p.acessos.length > 0 ? (
          <ol className={styles.history} aria-label="Últimas consultas">
            {p.acessos.map((a, idx) => <li key={`${a.at}-${idx}`}><time dateTime={a.at}>{dataHora(a.at)}</time>{a.actor}</li>)}
          </ol>
        ) : null}
      </section>

      <dialog
        ref={janela}
        className={cls.ampliada}
        aria-label={ampliada?.titulo ?? 'Foto ampliada'}
        onClose={() => setAmpliada(null)}
        onClick={(e) => { if (e.target === janela.current) janela.current?.close(); }}
      >
        {ampliada ? (
          <>
            <div><p>{ampliada.titulo}</p><CloseButton onClick={() => janela.current?.close()} label="Fechar foto" /></div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ampliada.src} alt={ampliada.titulo} />
          </>
        ) : null}
      </dialog>
    </div>
  );
}
