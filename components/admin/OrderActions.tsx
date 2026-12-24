'use client';

import Link from 'next/link';
import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { TextField } from '@/components/store/Field';
import cls from './admin.module.css';
import { AreaField, Marcar } from './campos';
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
    <div className={styles.stack} style={{ gap: 28 }}>
      <StatusMsg aviso={acao.aviso} />

      <section aria-labelledby="acao-separacao" className={cls.stack}>
        <h3 id="acao-separacao">Separação</h3>
        {a.inicio.ok ? (
          <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={() => acao.executar(() => iniciarSeparacaoAction(a.orderId))}>
            {acao.pendente ? 'Registrando…' : 'Iniciar separação'}
          </button>
        ) : a.naFila ? (
          <Link href={`/admin/expedicao/${a.orderId}`} className="btn btn--primary">Continuar a conferência</Link>
        ) : (
          <p style={{ margin: 0 }}>{a.inicio.reason ?? 'A separação deste pedido já terminou.'}</p>
        )}
        {a.inicio.ok && a.naFila ? <Link href={`/admin/expedicao/${a.orderId}`} className={styles.linkAcao}>Abrir a conferência de expedição</Link> : null}
      </section>

      <section aria-labelledby="acao-envio" className={cls.stack}>
        <h3 id="acao-envio">Envio</h3>
        {a.envio.ok ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              acao.executar(() => marcarEnviadoAction(a.orderId, codigo, postado));
            }}
          >
            <TextField id="rastreio" label="Código de rastreio" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" hint="Letras e números, informado depois da postagem." required />
            <Marcar checked={postado} onChange={(e) => setPostado(e.target.checked)}>Confirmo que o pacote foi postado.</Marcar>
            <button type="submit" className="btn btn--primary" style={{ marginTop: 8 }} disabled={acao.pendente || !postado}>Marcar como enviado</button>
          </form>
        ) : (
          <p style={{ margin: 0 }}>{a.envio.reason}</p>
        )}
        {a.podeEntregar ? (
          <div>
            <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => marcarEntregueAction(a.orderId))}>
              Marcar como entregue
            </button>
          </div>
        ) : null}
      </section>

      {a.podeGestao && a.emConciliacao ? (
        <section aria-labelledby="acao-conciliacao" className={cls.stack}>
          <h3 id="acao-conciliacao">Conciliação</h3>
          <p style={{ margin: 0 }}>Libere para expedição, se houver estoque, ou registre o estorno.</p>
          <div>
            <AreaField id="motivo-conciliacao" label="Motivo da decisão" value={motivoConciliacao} onChange={(e) => setMotivoConciliacao(e.target.value)} required minLength={3} maxLength={200} />
            <div className={cls.actions}>
              <button type="button" className="btn btn--primary" disabled={acao.pendente || motivoConciliacao.trim().length < 3} onClick={() => acao.executar(() => resolverConciliacaoAction(a.orderId, 'liberar', motivoConciliacao))}>
                Liberar para expedição
              </button>
              <button type="button" className={styles.linkAcao} disabled={acao.pendente || motivoConciliacao.trim().length < 3} onClick={() => acao.executar(() => resolverConciliacaoAction(a.orderId, 'estornar', motivoConciliacao))}>
                Registrar estorno
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {a.podeGestao ? (
        <section aria-labelledby="acao-cancelar" className={cls.stack}>
          <h3 id="acao-cancelar">Cancelamento</h3>
          {a.podeCancelar ? (
            <form onSubmit={(e) => { e.preventDefault(); acao.executar(() => cancelarPedidoAction(a.orderId, motivo)); }}>
              <AreaField id="motivo-cancelar" label="Motivo do cancelamento" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} />
              <button type="submit" className="btn" disabled={acao.pendente}>Cancelar pedido</button>
            </form>
          ) : (
            <p style={{ margin: 0 }}>{a.motivoCancelar ?? 'Este pedido não pode ser cancelado.'}</p>
          )}
        </section>
      ) : null}

      {a.podeGestao && a.pagoAprovado ? (
        <section aria-labelledby="acao-estorno" className={cls.stack}>
          <h3 id="acao-estorno">Estorno</h3>
          <form onSubmit={(e) => { e.preventDefault(); acao.executar(() => registrarEstornoAction(a.orderId, motivoEstorno)); }}>
            <AreaField id="motivo-estorno" label="Motivo do estorno" value={motivoEstorno} onChange={(e) => setMotivoEstorno(e.target.value)} required minLength={3} maxLength={200} />
            <Marcar checked={confirmaEstorno} onChange={(e) => setConfirmaEstorno(e.target.checked)}>Confirmo o estorno do pagamento aprovado.</Marcar>
            <button type="submit" className="btn" style={{ marginTop: 8 }} disabled={acao.pendente || !confirmaEstorno}>Registrar estorno</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
