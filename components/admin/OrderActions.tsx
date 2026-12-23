'use client';

import { useState } from 'react';
import cls from './admin.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import {
  cancelarPedidoAction,
  iniciarSeparacaoAction,
  marcarEntregueAction,
  marcarEnviadoAction,
  registrarEstornoAction,
  resolverConciliacaoAction,
} from '@/app/actions/admin';

export interface AcoesPedido {
  orderId: string;
  podeGestao: boolean;
  pagoAprovado: boolean;
  inicio: { ok: boolean; reason?: string };
  podeCancelar: boolean;
  motivoCancelar?: string;
  envio: { ok: boolean; reason?: string };
  podeEntregar: boolean;
  trackingCode?: string;
  naFila: boolean;
  /** Pagamento chegou com reserva vencida: a expedição só libera depois da conciliação. */
  emConciliacao?: boolean;
}

/** Ações do pedido. Cada uma é validada de novo no servidor; a tela só esconde o que não cabe. */
export function OrderActions(a: AcoesPedido) {
  const acao = useAcao();
  const [motivo, setMotivo] = useState('');
  const [codigo, setCodigo] = useState(a.trackingCode ?? '');
  const [postado, setPostado] = useState(false);
  const [motivoEstorno, setMotivoEstorno] = useState('');
  const [confirmaEstorno, setConfirmaEstorno] = useState(false);
  const [motivoConciliacao, setMotivoConciliacao] = useState('');

  return (
    <div className="stack" style={{ gap: 20 }}>
      <StatusMsg aviso={acao.aviso} />

      <section aria-labelledby="acao-separacao">
        <h3 id="acao-separacao" className="h3" style={{ fontSize: 22 }}>Separação</h3>
        {a.inicio.ok ? (
          <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={() => acao.executar(() => iniciarSeparacaoAction(a.orderId))}>
            Iniciar separação
          </button>
        ) : (
          <p className="muted" style={{ margin: 0 }}>{a.inicio.reason ?? 'Separação indisponível para este pedido.'}</p>
        )}
        {a.naFila ? (
          <p style={{ margin: '12px 0 0' }}>
            <a href={`/admin/expedicao/${a.orderId}`}>Abrir o registro de expedição em 6 passos</a>
          </p>
        ) : null}
      </section>

      <section aria-labelledby="acao-envio">
        <h3 id="acao-envio" className="h3" style={{ fontSize: 22 }}>Marcar como enviado</h3>
        {a.envio.ok ? (
          <form
            className={cls.stack}
            onSubmit={(e) => {
              e.preventDefault();
              acao.executar(() => marcarEnviadoAction(a.orderId, codigo, postado));
            }}
          >
            <div className="field">
              <label className="label" htmlFor="rastreio">Código de rastreio</label>
              <input className="input" id="rastreio" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" aria-describedby="rastreio-ajuda" required />
              <span className="hint" id="rastreio-ajuda">Código separado, informado depois da postagem real. Letras e números.</span>
            </div>
            <label className={cls.checkboxLine}>
              <input type="checkbox" checked={postado} onChange={(e) => setPostado(e.target.checked)} />
              Confirmo que o pacote foi postado.
            </label>
            <div><button type="submit" className="btn btn--primary" disabled={acao.pendente || !postado}>Marcar como enviado</button></div>
          </form>
        ) : (
          <p className="muted" style={{ margin: 0 }}>{a.envio.reason}</p>
        )}
        {a.podeEntregar ? (
          <button type="button" className="btn" style={{ marginTop: 12 }} disabled={acao.pendente} onClick={() => acao.executar(() => marcarEntregueAction(a.orderId))}>
            Marcar como entregue
          </button>
        ) : null}
      </section>

      {a.podeGestao ? (
        <section aria-labelledby="acao-cancelar">
          <h3 id="acao-cancelar" className="h3" style={{ fontSize: 22 }}>Cancelar</h3>
          {a.podeCancelar ? (
            <form className={cls.stack} onSubmit={(e) => { e.preventDefault(); acao.executar(() => cancelarPedidoAction(a.orderId, motivo)); }}>
              <div className="field">
                <label className="label" htmlFor="motivo-cancelar">Motivo do cancelamento</label>
                <textarea className="textarea" id="motivo-cancelar" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} />
              </div>
              <div><button type="submit" className="btn" disabled={acao.pendente}>Cancelar pedido</button></div>
            </form>
          ) : (
            <p className="muted" style={{ margin: 0 }}>{a.motivoCancelar ?? 'Este pedido não pode ser cancelado.'}</p>
          )}
        </section>
      ) : null}

      {a.podeGestao && a.emConciliacao ? (
        <section aria-labelledby="acao-conciliacao">
          <h3 id="acao-conciliacao" className="h3" style={{ fontSize: 22 }}>Conciliação</h3>
          <p className="muted" style={{ margin: '0 0 12px' }}>
            O pagamento chegou depois da liberação da reserva. Libere para expedição (se houver estoque) ou registre o estorno.
          </p>
          <div className="field">
            <label className="label" htmlFor="motivo-conciliacao">Motivo da decisão</label>
            <textarea className="textarea" id="motivo-conciliacao" value={motivoConciliacao} onChange={(e) => setMotivoConciliacao(e.target.value)} required minLength={3} maxLength={200} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn--primary" disabled={acao.pendente || motivoConciliacao.trim().length < 3} onClick={() => acao.executar(() => resolverConciliacaoAction(a.orderId, 'liberar', motivoConciliacao))}>
              Liberar para expedição
            </button>
            <button type="button" className="btn" disabled={acao.pendente || motivoConciliacao.trim().length < 3} onClick={() => acao.executar(() => resolverConciliacaoAction(a.orderId, 'estornar', motivoConciliacao))}>
              Registrar estorno
            </button>
          </div>
        </section>
      ) : null}

      {a.podeGestao && a.pagoAprovado ? (
        <section aria-labelledby="acao-estorno">
          <h3 id="acao-estorno" className="h3" style={{ fontSize: 22 }}>Estorno</h3>
          <form className={cls.stack} onSubmit={(e) => { e.preventDefault(); acao.executar(() => registrarEstornoAction(a.orderId, motivoEstorno)); }}>
            <div className="field">
              <label className="label" htmlFor="motivo-estorno">Motivo do estorno</label>
              <textarea className="textarea" id="motivo-estorno" value={motivoEstorno} onChange={(e) => setMotivoEstorno(e.target.value)} required minLength={3} maxLength={200} />
            </div>
            <label className={cls.checkboxLine}>
              <input type="checkbox" checked={confirmaEstorno} onChange={(e) => setConfirmaEstorno(e.target.checked)} />
              Confirmo o estorno do pagamento aprovado.
            </label>
            <div><button type="submit" className="btn" disabled={acao.pendente || !confirmaEstorno}>Registrar estorno</button></div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
