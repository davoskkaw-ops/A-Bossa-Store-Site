'use client';

import { useState } from 'react';
import cls from './admin.module.css';
import { dataHora } from './format';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import {
  iniciarSeparacaoAction,
  liberarExpedicaoAction,
  marcarEnviadoAction,
  registrarConsultaAction,
  registrarFotoAction,
  reabrirSeparacaoAction,
  salvarConferenciaAction,
  salvarRastreioAction,
} from '@/app/actions/admin';

interface Item { sku: string; name: string; optionsLabel: string; qty: number }
interface Foto { id: string; step: string; sku?: string; label: string; takenAt: string }

export interface PackingFlowProps {
  orderId: string;
  itens: Item[];
  skus: string[];
  marcados: string[];
  fotos: Foto[];
  precisaProtecao: boolean;
  rastreio?: string;
  liberado: boolean;
  fulfillment: string;
  pagamentoOk: boolean;
  faltam: string[];
  etapaPendente: { etapa: string; rotulo: string } | null;
  acessos: { at: string; actor: string }[];
  ultimoSalvamento?: string;
  podeIniciar: boolean;
}

/** Registro de expedição em 6 passos. Rascunho fica na tela se a gravação falhar. O servidor valida tudo de novo. */
export function PackingFlow(p: PackingFlowProps) {
  const acao = useAcao();
  const [marcados, setMarcados] = useState<string[]>(p.marcados);
  const [rastreio, setRastreio] = useState(p.rastreio ?? '');
  const [postado, setPostado] = useState(false);
  const [motivoReabrir, setMotivoReabrir] = useState('');

  const fotoProduto = (sku: string) => p.fotos.find((f) => f.step === 'fotos_produtos' && f.sku === sku);
  const fotoCaixa = (label: string) => p.fotos.find((f) => f.step === 'caixa_aberta' && f.label === label);
  const lacre = p.fotos.find((f) => f.step === 'caixa_fechada');

  const passo1 = p.skus.every((s) => p.marcados.includes(s));
  const passo2 = p.skus.every((s) => !!fotoProduto(s));
  const passo3 = !!fotoCaixa('geral') && (!p.precisaProtecao || !!fotoCaixa('protecao'));
  const passo4 = !!lacre;
  const passo5 = p.liberado;
  const editavel = p.pagamentoOk && !p.liberado && p.fulfillment === 'em_separacao';
  const pendenteEtapa = p.etapaPendente?.etapa;

  const alternar = (sku: string) =>
    setMarcados((atual) => (atual.includes(sku) ? atual.filter((s) => s !== sku) : [...atual, sku]));

  return (
    <div className={cls.steps}>
      <StatusMsg aviso={acao.aviso} />

      {p.podeIniciar ? (
        <section className={cls.step} aria-labelledby="iniciar-sep">
          <h3 id="iniciar-sep">Separação ainda não começou</h3>
          <p className="muted" style={{ margin: '4px 0 12px' }}>Inicie a separação para liberar as etapas de conferência e fotos.</p>
          <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={() => acao.executar(() => iniciarSeparacaoAction(p.orderId))}>
            Iniciar separação
          </button>
        </section>
      ) : null}

      <section className={cls.step} data-feito={passo1} data-pendente={pendenteEtapa === 'conferencia'} aria-labelledby="passo-1">
        <div className={cls.stepTitle}>
          <h3 id="passo-1">1 · Conferência por SKU</h3>
          <span className="badge">{passo1 ? 'Concluído' : 'Pendente'}</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>Marque cada item conferido: produto, cor, tamanho ou volume e quantidade.</p>
        <ul className={cls.checkList}>
          {p.itens.map((i) => (
            <li key={i.sku}>
              <label>
                <input type="checkbox" checked={marcados.includes(i.sku)} onChange={() => alternar(i.sku)} disabled={!editavel} />
                <span>
                  {i.name}{i.optionsLabel ? ` · ${i.optionsLabel}` : ''} · {i.qty} un. · <span className="muted">SKU {i.sku}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className={cls.actions} style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--primary" disabled={!editavel || acao.pendente} onClick={() => acao.executar(() => salvarConferenciaAction(p.orderId, marcados))}>
            Salvar conferência
          </button>
        </div>
      </section>

      <section className={cls.step} data-feito={passo2} data-pendente={pendenteEtapa === 'fotos_produtos'} aria-labelledby="passo-2">
        <div className={cls.stepTitle}>
          <h3 id="passo-2">2 · Fotos dos produtos</h3>
          <span className="badge">{passo2 ? 'Concluído' : 'Pendente'}</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>Uma foto por SKU, mostrando o estado visível da peça. Repetir a captura substitui a anterior.</p>
        {p.skus.map((sku) => {
          const f = fotoProduto(sku);
          const item = p.itens.find((i) => i.sku === sku);
          return (
            <div key={sku} className={cls.photoRow}>
              <span>
                {item?.name ?? sku} <span className="muted">· {sku}</span>
                <span className="muted" style={{ display: 'block', fontSize: 13 }}>{f ? `Registrada em ${dataHora(f.takenAt)}` : 'Ainda não registrada'}</span>
              </span>
              <button type="button" className="btn btn--small" disabled={!editavel || acao.pendente} onClick={() => acao.executar(() => registrarFotoAction(p.orderId, { step: 'fotos_produtos', sku }))}>
                {f ? 'Repetir captura' : 'Registrar foto'}<span className="sr-only"> do SKU {sku}</span>
              </button>
            </div>
          );
        })}
      </section>

      <section className={cls.step} data-feito={passo3} data-pendente={pendenteEtapa === 'caixa_aberta'} aria-labelledby="passo-3">
        <div className={cls.stepTitle}>
          <h3 id="passo-3">3 · Caixa aberta</h3>
          <span className="badge">{passo3 ? 'Concluído' : 'Pendente'}</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>Foto de cima com todos os produtos. Sem endereço, telefone ou documentos na imagem.</p>
        <div className={cls.photoRow}>
          <span>Foto geral da caixa aberta <span className="muted" style={{ display: 'block', fontSize: 13 }}>{fotoCaixa('geral') ? `Registrada em ${dataHora(fotoCaixa('geral')!.takenAt)}` : 'Ainda não registrada'}</span></span>
          <button type="button" className="btn btn--small" disabled={!editavel || acao.pendente} onClick={() => acao.executar(() => registrarFotoAction(p.orderId, { step: 'caixa_aberta', tipo: 'geral' }))}>
            {fotoCaixa('geral') ? 'Repetir captura' : 'Registrar foto geral'}
          </button>
        </div>
        {p.precisaProtecao ? (
          <div className={cls.photoRow}>
            <span>Foto da proteção aplicada <span className="muted" style={{ display: 'block', fontSize: 13 }}>{fotoCaixa('protecao') ? `Registrada em ${dataHora(fotoCaixa('protecao')!.takenAt)}` : 'Ainda não registrada'}</span></span>
            <button type="button" className="btn btn--small" disabled={!editavel || acao.pendente} onClick={() => acao.executar(() => registrarFotoAction(p.orderId, { step: 'caixa_aberta', tipo: 'protecao' }))}>
              {fotoCaixa('protecao') ? 'Repetir captura' : 'Registrar proteção'}
            </button>
          </div>
        ) : null}
      </section>

      <section className={cls.step} data-feito={passo4} data-pendente={pendenteEtapa === 'caixa_fechada'} aria-labelledby="passo-4">
        <div className={cls.stepTitle}>
          <h3 id="passo-4">4 · Caixa fechada e lacre</h3>
          <span className="badge">{passo4 ? 'Concluído' : 'Pendente'}</span>
        </div>
        <div className={cls.photoRow}>
          <span>Foto da caixa fechada com o lacre <span className="muted" style={{ display: 'block', fontSize: 13 }}>{lacre ? `Registrada em ${dataHora(lacre.takenAt)}` : 'Ainda não registrada'}</span></span>
          <button type="button" className="btn btn--small" disabled={!editavel || acao.pendente} onClick={() => acao.executar(() => registrarFotoAction(p.orderId, { step: 'caixa_fechada' }))}>
            {lacre ? 'Repetir captura' : 'Registrar lacre'}
          </button>
        </div>
        <form className={cls.stack} style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); acao.executar(() => salvarRastreioAction(p.orderId, rastreio)); }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="rastreio-registro">Código de rastreio</label>
            <input className="input" id="rastreio-registro" value={rastreio} onChange={(e) => setRastreio(e.target.value)} autoComplete="off" aria-describedby="rastreio-registro-ajuda" disabled={!editavel} />
            <span className="hint" id="rastreio-registro-ajuda">Registrado à parte da foto. Letras e números, 8 a 30 caracteres.</span>
          </div>
          <div><button type="submit" className="btn btn--small" disabled={!editavel || acao.pendente}>Salvar código de rastreio</button></div>
        </form>
      </section>

      <section className={cls.step} data-feito={passo5} aria-labelledby="passo-5">
        <div className={cls.stepTitle}>
          <h3 id="passo-5">5 · Liberar expedição</h3>
          <span className="badge">{passo5 ? 'Liberada' : 'Bloqueada até completar'}</span>
        </div>
        {!passo5 ? (
          <>
            {p.faltam.length > 0 ? (
              <ul style={{ margin: '0 0 12px', paddingLeft: 20 }} aria-label="O que falta">
                {p.faltam.map((f) => <li key={f}>{f}</li>)}
              </ul>
            ) : null}
            <button type="button" className="btn btn--primary" disabled={!editavel || p.faltam.length > 0 || acao.pendente} onClick={() => acao.executar(() => liberarExpedicaoAction(p.orderId))}>
              Liberar expedição
            </button>
            <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>A liberação é validada no servidor: mesmo com o botão ativo, o servidor recusa se faltar foto, conferência ou lacre.</p>
          </>
        ) : (
          <>
            <p style={{ margin: '0 0 12px' }}>Expedição liberada. Confirme a postagem real antes de marcar como enviado.</p>
            <form className={cls.stack} onSubmit={(e) => { e.preventDefault(); acao.executar(() => marcarEnviadoAction(p.orderId, rastreio, postado)); }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="rastreio-envio">Código de rastreio da postagem</label>
                <input className="input" id="rastreio-envio" value={rastreio} onChange={(e) => setRastreio(e.target.value)} autoComplete="off" />
              </div>
              <label className={cls.checkboxLine}>
                <input type="checkbox" checked={postado} onChange={(e) => setPostado(e.target.checked)} />
                Confirmo que o pacote foi postado.
              </label>
              <div><button type="submit" className="btn btn--primary" disabled={!postado || acao.pendente || p.fulfillment !== 'embalado'}>Marcar como enviado</button></div>
            </form>
            {p.fulfillment === 'embalado' ? (
              <form className={cls.stack} style={{ marginTop: 20 }} onSubmit={(e) => { e.preventDefault(); acao.executar(() => reabrirSeparacaoAction(p.orderId, motivoReabrir)); }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="label" htmlFor="motivo-reabrir">Reabrir separação (motivo)</label>
                  <input className="input" id="motivo-reabrir" value={motivoReabrir} onChange={(e) => setMotivoReabrir(e.target.value)} required minLength={3} maxLength={200} />
                </div>
                <div><button type="submit" className="btn btn--small" disabled={acao.pendente || motivoReabrir.trim().length < 3}>Reabrir separação</button></div>
              </form>
            ) : null}
          </>
        )}
      </section>

      <section className={cls.step} aria-labelledby="passo-6">
        <div className={cls.stepTitle}>
          <h3 id="passo-6">6 · Consulta restrita</h3>
          <span className="badge">Só registro de acessos</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          A consulta fica registrada com operador e horário. Originais das fotos ficam em área privada (pendência de armazenamento).
        </p>
        <div className={cls.actions} style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--small" disabled={acao.pendente} onClick={() => acao.executar(() => registrarConsultaAction(p.orderId))}>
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
