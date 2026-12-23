'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import cls from './admin.module.css';
import { dataHora } from './format';
import { comprimirFoto } from './comprimirFoto';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import {
  definirVolumesAction,
  iniciarSeparacaoAction,
  liberarExpedicaoAction,
  marcarEnviadoAction,
  registrarConsultaAction,
  registrarFotoAction,
  reabrirSeparacaoAction,
  salvarConferenciaAction,
  salvarRastreioAction,
} from '@/app/actions/admin';
import type { FotoInput, Resultado } from '@/lib/services/fulfillment';

interface Item { sku: string; name: string; optionsLabel: string; qty: number }
interface FotoTela { id: string; step: string; sku?: string; label: string; takenAt: string }

/** Volume (ou o pedido de um volume só) como a tela recebe do servidor. Sem imagens: só rótulo e horário. */
export interface PacoteTela {
  id: string;
  numero: number;
  multiplo: boolean;
  skus: string[];
  marcados: string[];
  fotos: FotoTela[];
  liberado: boolean;
  enviado: boolean;
  rastreio?: string;
  faltam: string[];
  etapaPendente: { etapa: string; rotulo: string } | null;
  ultimoSalvamento?: string;
}

export interface PackingFlowProps {
  orderId: string;
  itens: Item[];
  skus?: string[];
  precisaProtecao: boolean;
  fulfillment: string;
  pagamentoOk: boolean;
  pacotes: PacoteTela[];
  multiplo: boolean;
  podeDividir: boolean;
  fotosDisponiveis: boolean;
  /** true na prévia: a foto é simulada, guardada só no estado da prévia. */
  fotosEmPrevia: boolean;
  acessos: { at: string; actor: string }[];
  podeIniciar: boolean;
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

function BotaoFoto({ rotulo, desabilitado, aoEscolher }: { rotulo: string; desabilitado: boolean; aoEscolher: (arquivo: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn btn--small" disabled={desabilitado} onClick={() => ref.current?.click()}>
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
  const volumeDo = (sku: string) => Math.min(escolha[sku] ?? 1, quantidade);
  const grupos = Array.from({ length: quantidade }, (_, i) => itens.filter((it) => volumeDo(it.sku) === i + 1).map((it) => it.sku));
  const algumVazio = grupos.some((g) => g.length === 0);

  return (
    <section className={cls.step} aria-labelledby="dividir-volumes">
      <h3 id="dividir-volumes">Dividir em volumes</h3>
      <p className="muted" style={{ margin: '4px 0 12px' }}>
        Pedido com mais de uma caixa: cada volume terá conferência, fotos e lacre próprios. Cada item vai para um volume só.
      </p>
      <div className="field" style={{ maxWidth: 220 }}>
        <label className="label" htmlFor="quantidade-volumes">Quantidade de volumes</label>
        <select id="quantidade-volumes" className="input" value={quantidade} onChange={(e) => setQuantidade(Number(e.target.value))}>
          {Array.from({ length: MAX_VOLUMES_TELA - 1 }, (_, i) => i + 2).map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>
      <ul className={cls.checkList} style={{ marginTop: 12 }}>
        {itens.map((it) => (
          <li key={it.sku}>
            <span>
              {it.name}{it.optionsLabel ? ` · ${it.optionsLabel}` : ''} · {it.qty} un. · <span className="muted">SKU {it.sku}</span>
            </span>
            <select
              aria-label={`Volume do SKU ${it.sku}`}
              className="input"
              style={{ maxWidth: 140, marginLeft: 8 }}
              value={volumeDo(it.sku)}
              onChange={(e) => {
                const v = Number(e.target.value);
                setEscolha((atual) => ({ ...atual, [it.sku]: v }));
              }}
            >
              {Array.from({ length: quantidade }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>Volume {n}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
      {algumVazio ? <p className="muted" style={{ margin: '8px 0 0' }}>Cada volume precisa de pelo menos um item.</p> : null}
      <div className={cls.actions} style={{ marginTop: 12 }}>
        <button type="button" className="btn btn--primary" disabled={pendente || algumVazio} onClick={() => executar(() => definirVolumesAction(orderId, grupos))}>
          Dividir pedido
        </button>
      </div>
    </section>
  );
}

/** Registro de expedição. Um pedido de um volume usa um bloco; com volumes, um bloco por caixa. O servidor valida tudo de novo. */
export function PackingFlow(p: PackingFlowProps) {
  const acao = useAcao();
  const rascunhos = useRascunhos(p.orderId);
  const [marcadosLocais, setMarcadosLocais] = useState<Record<string, string[]>>({});
  const [rastreioLocal, setRastreioLocal] = useState<Record<string, string>>({});
  const [postado, setPostado] = useState<Record<string, boolean>>({});
  const [motivoReabrir, setMotivoReabrir] = useState<Record<string, string>>({});
  const pendente = acao.pendente;

  const volDe = (pk: PacoteTela) => (pk.multiplo ? pk.id : undefined);

  /** Envia a foto. Se falhar, o rascunho fica neste aparelho até o envio dar certo ou ser descartado. */
  function enviarFoto(chave: string, foto: FotoEnvio, dataUrl: string) {
    acao.executar(
      () => registrarFotoAction(p.orderId, { ...foto, dataUrl }),
      () => rascunhos.remover(chave),
      (erro) =>
        rascunhos.salvar(chave, {
          dataUrl,
          erro: erro?.erro ?? 'Falha de conexão. A foto ficou guardada neste aparelho.',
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

  function alternar(pk: PacoteTela, sku: string) {
    const atual = marcadosLocais[pk.id] ?? pk.marcados;
    const proximo = atual.includes(sku) ? atual.filter((s) => s !== sku) : [...atual, sku];
    setMarcadosLocais((m) => ({ ...m, [pk.id]: proximo }));
  }

  function renderFoto(pk: PacoteTela, foto: FotoEnvio, titulo: ReactNode, feita: FotoTela | undefined, rotuloNovo: string, desabilitado: boolean) {
    const chave = chaveRascunho(p.orderId, pk.id, foto);
    const rascunho = rascunhos.mapa[chave];
    return (
      <div className={cls.photoRow} key={chave}>
        <span>
          {titulo}
          <span className="muted" style={{ display: 'block', fontSize: 13 }}>
            {feita ? `Registrada em ${dataHora(feita.takenAt)}` : 'Ainda não registrada'}
          </span>
          {rascunho ? (
            <span role="status" className="muted" style={{ display: 'block', fontSize: 13 }}>
              Rascunho neste aparelho, não gravado no servidor ({rascunho.erro}). Salvo em {dataHora(rascunho.salvoEm)}.
            </span>
          ) : null}
        </span>
        <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <BotaoFoto
            rotulo={feita ? 'Repetir captura' : rotuloNovo}
            desabilitado={desabilitado || pendente}
            aoEscolher={(arquivo) => void capturar(pk, foto, arquivo)}
          />
          {rascunho ? (
            <>
              <button type="button" className="btn btn--small" disabled={desabilitado || pendente} onClick={() => enviarFoto(chave, rascunho.foto, rascunho.dataUrl)}>
                Reenviar foto
              </button>
              <button type="button" className="btn btn--small" onClick={() => rascunhos.remover(chave)}>
                Descartar rascunho
              </button>
            </>
          ) : null}
        </span>
      </div>
    );
  }

  function renderVolume(pk: PacoteTela) {
    const vol = volDe(pk);
    const marcados = marcadosLocais[pk.id] ?? pk.marcados;
    const rastreio = rastreioLocal[pk.id] ?? pk.rastreio ?? '';
    const editavel = p.pagamentoOk && !pk.liberado && !pk.enviado && p.fulfillment === 'em_separacao';
    const fotoLiberada = editavel && p.fotosDisponiveis;
    const fotoProduto = (sku: string) => pk.fotos.find((f) => f.step === 'fotos_produtos' && f.sku === sku);
    const fotoCaixa = (label: string) => pk.fotos.find((f) => f.step === 'caixa_aberta' && f.label === label);
    const lacre = pk.fotos.find((f) => f.step === 'caixa_fechada');
    const passo1 = pk.skus.every((s) => pk.marcados.includes(s));
    const passo2 = pk.skus.every((s) => !!fotoProduto(s));
    const passo3 = !!fotoCaixa('geral') && (!p.precisaProtecao || !!fotoCaixa('protecao'));
    const passo4 = !!lacre && !!pk.rastreio;
    const pendenteEtapa = pk.etapaPendente?.etapa;
    const podeEnviar = pk.liberado && !pk.enviado && (pk.multiplo || p.fulfillment === 'embalado');
    const situacao = pk.enviado ? 'Enviado' : pk.liberado ? 'Liberado' : pk.etapaPendente ? `Falta: ${pk.etapaPendente.rotulo}` : 'Pronto para liberar';

    return (
      <div key={pk.id} style={{ display: 'grid', gap: 16 }}>
        {pk.multiplo ? (
          <h2 id={`volume-${pk.id}`} className="h3" style={{ fontSize: 22, margin: '8px 0 0' }}>
            Volume {pk.numero} <span className="muted" style={{ fontSize: 14 }}>· {situacao}</span>
          </h2>
        ) : null}

        <section className={cls.step} data-feito={passo1} data-pendente={pendenteEtapa === 'conferencia'} aria-labelledby={`${pk.id}-passo-1`}>
          <div className={cls.stepTitle}>
            <h3 id={`${pk.id}-passo-1`}>1 · Conferência por SKU</h3>
            <span className="badge">{passo1 ? 'Concluído' : 'Pendente'}</span>
          </div>
          <p className="muted" style={{ margin: 0 }}>Marque cada item conferido: produto, cor, tamanho ou volume e quantidade.</p>
          <ul className={cls.checkList}>
            {p.itens
              .filter((i) => pk.skus.includes(i.sku))
              .map((i) => (
                <li key={i.sku}>
                  <label>
                    <input type="checkbox" checked={marcados.includes(i.sku)} onChange={() => alternar(pk, i.sku)} disabled={!editavel} />
                    <span>
                      {i.name}{i.optionsLabel ? ` · ${i.optionsLabel}` : ''} · {i.qty} un. · <span className="muted">SKU {i.sku}</span>
                    </span>
                  </label>
                </li>
              ))}
          </ul>
          <div className={cls.actions} style={{ marginTop: 12 }}>
            <button type="button" className="btn btn--primary" disabled={!editavel || pendente} onClick={() => acao.executar(() => salvarConferenciaAction(p.orderId, marcados, vol))}>
              Salvar conferência
            </button>
          </div>
        </section>

        <section className={cls.step} data-feito={passo2} data-pendente={pendenteEtapa === 'fotos_produtos'} aria-labelledby={`${pk.id}-passo-2`}>
          <div className={cls.stepTitle}>
            <h3 id={`${pk.id}-passo-2`}>2 · Fotos dos produtos</h3>
            <span className="badge">{passo2 ? 'Concluído' : 'Pendente'}</span>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            Uma foto por SKU, mostrando o estado visível da peça. Repetir a captura substitui a anterior.
            {p.fotosEmPrevia ? ' Prévia: a foto fica guardada só nesta prévia (simulação).' : ''}
          </p>
          {pk.skus.map((sku) => {
            const item = p.itens.find((i) => i.sku === sku);
            return renderFoto(
              pk,
              { step: 'fotos_produtos', sku, volumeId: vol },
              <>{item?.name ?? sku} <span className="muted">· {sku}</span></>,
              fotoProduto(sku),
              'Registrar foto',
              !fotoLiberada,
            );
          })}
        </section>

        <section className={cls.step} data-feito={passo3} data-pendente={pendenteEtapa === 'caixa_aberta'} aria-labelledby={`${pk.id}-passo-3`}>
          <div className={cls.stepTitle}>
            <h3 id={`${pk.id}-passo-3`}>3 · Caixa aberta</h3>
            <span className="badge">{passo3 ? 'Concluído' : 'Pendente'}</span>
          </div>
          <p className="muted" style={{ margin: 0 }}>Foto de cima com todos os produtos. Sem endereço, telefone ou documentos na imagem.</p>
          {renderFoto(pk, { step: 'caixa_aberta', tipo: 'geral', volumeId: vol }, 'Foto geral da caixa aberta', fotoCaixa('geral'), 'Registrar foto geral', !fotoLiberada)}
          {p.precisaProtecao
            ? renderFoto(pk, { step: 'caixa_aberta', tipo: 'protecao', volumeId: vol }, 'Foto da proteção aplicada', fotoCaixa('protecao'), 'Registrar proteção', !fotoLiberada)
            : null}
        </section>

        <section className={cls.step} data-feito={passo4} data-pendente={pendenteEtapa === 'caixa_fechada'} aria-labelledby={`${pk.id}-passo-4`}>
          <div className={cls.stepTitle}>
            <h3 id={`${pk.id}-passo-4`}>4 · Caixa fechada, lacre e rastreio</h3>
            <span className="badge">{passo4 ? 'Concluído' : 'Pendente'}</span>
          </div>
          {renderFoto(pk, { step: 'caixa_fechada', volumeId: vol }, 'Foto da caixa fechada com o lacre', lacre, 'Registrar lacre', !fotoLiberada)}
          <form
            className={cls.stack}
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              acao.executar(() => salvarRastreioAction(p.orderId, rastreio, vol));
            }}
          >
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor={`rastreio-${pk.id}`}>Código de rastreio da caixa</label>
              <input
                className="input"
                id={`rastreio-${pk.id}`}
                value={rastreio}
                onChange={(e) => setRastreioLocal((m) => ({ ...m, [pk.id]: e.target.value }))}
                autoComplete="off"
                aria-describedby={`rastreio-ajuda-${pk.id}`}
                disabled={!editavel}
              />
              <span className="hint" id={`rastreio-ajuda-${pk.id}`}>Registrado à parte da foto. Letras e números, 8 a 30 caracteres.</span>
            </div>
            <div><button type="submit" className="btn btn--small" disabled={!editavel || pendente}>Salvar código de rastreio</button></div>
          </form>
        </section>

        <section className={cls.step} data-feito={pk.liberado} aria-labelledby={`${pk.id}-passo-5`}>
          <div className={cls.stepTitle}>
            <h3 id={`${pk.id}-passo-5`}>5 · Liberar {pk.multiplo ? 'volume' : 'expedição'}</h3>
            <span className="badge">{pk.liberado ? 'Liberada' : 'Bloqueada até completar'}</span>
          </div>
          {!pk.liberado ? (
            <>
              {pk.faltam.length > 0 ? (
                <ul style={{ margin: '0 0 12px', paddingLeft: 20 }} aria-label="O que falta">
                  {pk.faltam.map((f) => <li key={f}>{f}</li>)}
                </ul>
              ) : null}
              <button
                type="button"
                className="btn btn--primary"
                disabled={!editavel || pk.faltam.length > 0 || pendente}
                onClick={() => acao.executar(() => liberarExpedicaoAction(p.orderId, vol))}
              >
                Liberar {pk.multiplo ? 'volume' : 'expedição'}
              </button>
              <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>
                A liberação é validada no servidor: mesmo com o botão ativo, o servidor recusa se faltar foto, conferência, lacre ou rastreio.
              </p>
            </>
          ) : pk.enviado ? (
            <p style={{ margin: 0 }}>Enviado com o rastreio {pk.rastreio}.</p>
          ) : (
            <>
              <p style={{ margin: '0 0 12px' }}>Liberado. Confirme a postagem real antes de marcar como enviado.</p>
              <form
                className={cls.stack}
                onSubmit={(e) => {
                  e.preventDefault();
                  acao.executar(() => marcarEnviadoAction(p.orderId, rastreio, !!postado[pk.id], vol));
                }}
              >
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor={`rastreio-envio-${pk.id}`}>Código de rastreio da postagem</label>
                  <input className="input" id={`rastreio-envio-${pk.id}`} value={rastreio} onChange={(e) => setRastreioLocal((m) => ({ ...m, [pk.id]: e.target.value }))} autoComplete="off" />
                </div>
                <label className={cls.checkboxLine}>
                  <input type="checkbox" checked={!!postado[pk.id]} onChange={(e) => setPostado((m) => ({ ...m, [pk.id]: e.target.checked }))} />
                  Confirmo que o pacote foi postado.
                </label>
                <div>
                  <button type="submit" className="btn btn--primary" disabled={!postado[pk.id] || pendente || !podeEnviar}>
                    {pk.multiplo ? 'Marcar volume como enviado' : 'Marcar como enviado'}
                  </button>
                </div>
              </form>
              <form
                className={cls.stack}
                style={{ marginTop: 20 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  acao.executar(() => reabrirSeparacaoAction(p.orderId, motivoReabrir[pk.id] ?? '', vol));
                }}
              >
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor={`motivo-reabrir-${pk.id}`}>Reabrir {pk.multiplo ? 'volume' : 'separação'} (motivo)</label>
                  <input
                    className="input"
                    id={`motivo-reabrir-${pk.id}`}
                    value={motivoReabrir[pk.id] ?? ''}
                    onChange={(e) => setMotivoReabrir((m) => ({ ...m, [pk.id]: e.target.value }))}
                    required
                    minLength={3}
                    maxLength={200}
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn--small" disabled={pendente || (motivoReabrir[pk.id] ?? '').trim().length < 3}>
                    Reabrir {pk.multiplo ? 'volume' : 'separação'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className={cls.steps}>
      <StatusMsg aviso={acao.aviso} />

      {p.podeIniciar ? (
        <section className={cls.step} aria-labelledby="iniciar-sep">
          <h3 id="iniciar-sep">Separação ainda não começou</h3>
          <p className="muted" style={{ margin: '4px 0 12px' }}>Inicie a separação para liberar as etapas de conferência e fotos.</p>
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
        <div className={cls.stepTitle}>
          <h3 id="passo-6">6 · Consulta restrita</h3>
          <span className="badge">Só registro de acessos</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          A consulta fica registrada com operador e horário. Originais das fotos ficam em área privada (pendência de armazenamento).
        </p>
        <div className={cls.actions} style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--small" disabled={pendente} onClick={() => acao.executar(() => registrarConsultaAction(p.orderId))}>
            Registrar consulta deste registro
          </button>
        </div>
        {p.acessos.length > 0 ? (
          <ol className={cls.history} aria-label="Últimas consultas">
            {p.acessos.map((a, idx) => (
              <li key={`${a.at}-${idx}`}><time dateTime={a.at}>{dataHora(a.at)} · {a.actor}</time>Registro de expedição consultado.</li>
            ))}
          </ol>
        ) : null}
      </section>
    </div>
  );
}
