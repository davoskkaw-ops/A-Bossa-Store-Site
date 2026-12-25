'use client';

import Link from 'next/link';
import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { TextField } from '@/components/store/Field';
import { parseBRLToCents } from '@/lib/domain/money';
import cls from './admin.module.css';
import { AreaField, Marcar } from './campos';
import { ContestacaoAcoes, type ContestacaoTela } from './ContestacaoAcoes';
import { dataHora, quemRegistrou, reais } from './format';
import { SaidaParaEntrega } from './SaidaParaEntrega';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { ValorDiferente, type ValorDiferenteTela } from './ValorDiferente';
import {
  cancelarPedidoAction,
  concluirConferenciaAction,
  informarIdentificadorAction,
  iniciarSeparacaoAction,
  marcarDisponivelAction,
  marcarEntregueAction,
  marcarEnviadoAction,
  registrarReembolsoAction,
  resolverConciliacaoAction,
} from '@/app/actions/admin';

export interface AcoesPedido {
  orderId: string;
  podeGestao: boolean;
  /** Quanto do pagamento aprovado ainda pode voltar ao cliente. 0 = sem estorno a registrar. Ausente para a expedição. */
  aDevolverCents?: number;
  /** Por que cada passo não cabe agora. Null = cabe, e só então o botão aparece. */
  recusa: Record<'iniciar' | 'enviar' | 'disponivel' | 'entregar' | 'cancelar', string | null>;
  /** Pedido de retirada não tem postagem. */
  retirada: boolean;
  /** Só a transportadora devolve um código de rastreio. Ausente = a própria loja entrega. */
  comRastreio?: boolean;
  /** Dividido em caixas: cada uma é enviada no registro de expedição. */
  emVolumes: boolean;
  trackingCode?: string;
  emSeparacao: boolean;
  /** Pagamento chegou com reserva vencida: a expedição só libera depois da conciliação. */
  emConciliacao?: boolean;
  /** Pagamento recebido com outro valor, à espera da decisão. Ausente para a expedição. */
  valorDiferente?: ValorDiferenteTela;
  /** Ausente para a expedição, que só vê o aviso de retenção. */
  contestacao?: ContestacaoTela;
  /** Preenchido quando todo o valor voltou ao cliente. */
  estorno?: { em?: string; por?: string; ref?: string };
  /** Peça que já saiu não se estorna pela conciliação. */
  podeEstornarConciliacao: boolean;
}

/** Ações do pedido. Cada uma é validada de novo no servidor; a tela só esconde o que não cabe. */
export function OrderActions(a: AcoesPedido) {
  const acao = useAcao({ atualizarNaRecusa: true });
  const registro = `/admin/expedicao/${a.orderId}`;
  const [motivo, setMotivo] = useState('');
  const [codigo, setCodigo] = useState(a.trackingCode ?? '');
  const [postado, setPostado] = useState(false);
  const [motivoConciliacao, setMotivoConciliacao] = useState('');

  return (
    <div className={styles.stack} style={{ gap: 28 }}>
      <StatusMsg aviso={acao.aviso} />

      {a.valorDiferente ? (
        <section aria-labelledby="acao-valor" className={cls.stack}>
          <h3 id="acao-valor">Pagamento com valor diferente</h3>
          <ValorDiferente orderId={a.orderId} acao={acao} {...a.valorDiferente} />
        </section>
      ) : null}

      <section aria-labelledby="acao-separacao" className={cls.stack}>
        <h3 id="acao-separacao">Separação</h3>
        {!a.recusa.iniciar ? (
          <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={() => acao.executar(() => iniciarSeparacaoAction(a.orderId))}>
            {acao.pendente ? 'Registrando…' : 'Iniciar separação'}
          </button>
        ) : a.emSeparacao ? (
          <Link href={registro} className="btn btn--primary">Continuar a conferência</Link>
        ) : (
          <p style={{ margin: 0 }}>{a.recusa.iniciar}</p>
        )}
        {a.emSeparacao ? null : <Link href={registro} className={styles.linkAcao}>Abrir o registro de expedição</Link>}
      </section>

      <section aria-labelledby="acao-envio" className={cls.stack}>
        <h3 id="acao-envio">{a.retirada ? 'Retirada' : 'Envio'}</h3>
        {a.retirada ? (
          !a.recusa.disponivel ? (
            <button type="button" className="btn btn--primary" disabled={acao.pendente} onClick={() => acao.executar(() => marcarDisponivelAction(a.orderId))}>
              Marcar como disponível
            </button>
          ) : (
            <p style={{ margin: 0 }}>{a.recusa.disponivel}</p>
          )
        ) : a.emVolumes && !a.recusa.enviar ? (
          <p style={{ margin: 0 }}>{a.comRastreio ? 'Cada volume é marcado como enviado' : 'A saída de cada volume é marcada'} no registro de expedição.</p>
        ) : !a.recusa.enviar && !a.comRastreio ? (
          <SaidaParaEntrega orderId={a.orderId} acao={acao} />
        ) : !a.recusa.enviar ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              acao.executar(() => marcarEnviadoAction(a.orderId, { trackingCode: codigo, postado }));
            }}
          >
            <TextField id="rastreio" label="Código de rastreio" value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" hint="Letras e números, informado depois da postagem." required />
            <Marcar checked={postado} onChange={(e) => setPostado(e.target.checked)}>Confirmo que o pacote foi postado.</Marcar>
            <button type="submit" className="btn btn--primary" style={{ marginTop: 8 }} disabled={acao.pendente || !postado}>Marcar como enviado</button>
          </form>
        ) : (
          <p style={{ margin: 0 }}>{a.recusa.enviar}</p>
        )}
        {!a.recusa.entregar ? (
          <div>
            <button type="button" className="btn" disabled={acao.pendente} onClick={() => acao.executar(() => marcarEntregueAction(a.orderId))}>
              {a.retirada ? 'Registrar a retirada' : 'Marcar como entregue'}
            </button>
          </div>
        ) : null}
      </section>

      {a.estorno ? (
        <section aria-labelledby="acao-estornado" className={cls.stack}>
          <h3 id="acao-estornado">Estorno</h3>
          <p style={{ margin: 0 }}>{textoDoEstorno(a.estorno)}</p>
          {!a.podeGestao ? null : a.estorno.ref ? (
            <p style={{ margin: 0, overflowWrap: 'anywhere' }}>Identificador do estorno no provedor: {a.estorno.ref}.</p>
          ) : (
            <IdentificadorForm orderId={a.orderId} acao={acao} />
          )}
        </section>
      ) : null}

      {a.podeGestao && a.emConciliacao && a.estorno ? (
        <section aria-labelledby="acao-conferencia" className={cls.stack}>
          <h3 id="acao-conferencia">Valor a conferir</h3>
          <p style={{ margin: 0 }}>Depois do estorno, ainda há um pagamento deste pedido para conferir no painel do provedor. Veja o histórico, resolva por lá e registre aqui o que foi feito.</p>
          <form onSubmit={(e) => { e.preventDefault(); acao.executar(() => concluirConferenciaAction(a.orderId, motivoConciliacao)); }}>
            <AreaField id="motivo-conferencia" label="O que foi feito" value={motivoConciliacao} onChange={(e) => setMotivoConciliacao(e.target.value)} required minLength={3} maxLength={200} />
            <button type="submit" className="btn btn--primary" disabled={acao.pendente || motivoConciliacao.trim().length < 3}>Concluir a conferência</button>
          </form>
        </section>
      ) : null}

      {a.podeGestao && a.emConciliacao && !a.valorDiferente && !a.estorno ? (
        <section aria-labelledby="acao-conciliacao" className={cls.stack}>
          <h3 id="acao-conciliacao">Conciliação</h3>
          <p style={{ margin: 0 }}>{a.podeEstornarConciliacao ? 'Libere para expedição, se houver estoque, ou registre o estorno.' : 'O pedido já saiu da loja: a devolução do valor é registrada em Estorno.'}</p>
          <div>
            <AreaField id="motivo-conciliacao" label="Motivo da decisão" value={motivoConciliacao} onChange={(e) => setMotivoConciliacao(e.target.value)} required minLength={3} maxLength={200} />
            <div className={cls.actions}>
              <button type="button" className="btn btn--primary" disabled={acao.pendente || motivoConciliacao.trim().length < 3} onClick={() => acao.executar(() => resolverConciliacaoAction(a.orderId, 'liberar', motivoConciliacao))}>
                {a.podeEstornarConciliacao ? 'Liberar para expedição' : 'Concluir a conciliação'}
              </button>
              {a.podeEstornarConciliacao ? (
                <button type="button" className={styles.linkAcao} disabled={acao.pendente || motivoConciliacao.trim().length < 3} onClick={() => acao.executar(() => resolverConciliacaoAction(a.orderId, 'estornar', motivoConciliacao))}>
                  Registrar estorno
                </button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {a.contestacao && (a.contestacao.aberta || a.contestacao.contestavelCents > 0) ? (
        <section aria-labelledby="acao-contestacao" className={cls.stack}>
          <h3 id="acao-contestacao">Contestação</h3>
          <ContestacaoAcoes orderId={a.orderId} acao={acao} {...a.contestacao} />
        </section>
      ) : null}

      {a.podeGestao ? (
        <section aria-labelledby="acao-cancelar" className={cls.stack}>
          <h3 id="acao-cancelar">Cancelamento</h3>
          {!a.recusa.cancelar ? (
            <form onSubmit={(e) => { e.preventDefault(); acao.executar(() => cancelarPedidoAction(a.orderId, motivo)); }}>
              <AreaField id="motivo-cancelar" label="Motivo do cancelamento" value={motivo} onChange={(e) => setMotivo(e.target.value)} required minLength={3} maxLength={200} />
              <button type="submit" className="btn" disabled={acao.pendente}>Cancelar pedido</button>
            </form>
          ) : (
            <p style={{ margin: 0 }}>{a.recusa.cancelar}</p>
          )}
        </section>
      ) : null}

      {a.podeGestao && a.aDevolverCents ? (
        <section aria-labelledby="acao-estorno" className={cls.stack}>
          <h3 id="acao-estorno">Estorno</h3>
          {/* A cada devolução registrada, o formulário recomeça com o que ainda falta. */}
          <EstornoForm key={a.aDevolverCents} orderId={a.orderId} restanteCents={a.aDevolverCents} emContestacao={!!a.contestacao?.aberta} acao={acao} />
        </section>
      ) : null}
    </div>
  );
}

function textoDoEstorno({ em, por }: { em?: string; por?: string }): string {
  if (!em || !por) return 'O pagamento foi estornado por inteiro.';
  return `O pagamento foi estornado por inteiro em ${dataHora(em)}, ${por === 'pagamento' ? 'por aviso do provedor de pagamento' : `por ${quemRegistrou(por)}`}.`;
}

/** Sem o identificador, o pedido fica para conferir na Conciliação. */
function IdentificadorForm({ orderId, acao }: { orderId: string; acao: ReturnType<typeof useAcao> }) {
  const [identificador, setIdentificador] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        acao.executar(() => informarIdentificadorAction(orderId, identificador), undefined, (r) => setErros(r?.erros ?? {}));
      }}
    >
      <TextField id="identificador-informar" label="Identificador do estorno no provedor" autoComplete="off" maxLength={64} value={identificador} onChange={(e) => setIdentificador(e.target.value)} error={erros.identificador} hint="O código que o painel do provedor mostra para esta devolução. Sem ele, o pedido fica para conferir na Conciliação." required />
      <button type="submit" className="btn" disabled={acao.pendente}>Informar identificador do estorno</button>
    </form>
  );
}

function EstornoForm({ orderId, restanteCents, emContestacao, acao }: { orderId: string; restanteCents: number; emContestacao: boolean; acao: ReturnType<typeof useAcao> }) {
  const [valor, setValor] = useState((restanteCents / 100).toFixed(2).replace('.', ','));
  const [motivo, setMotivo] = useState('');
  const [identificador, setIdentificador] = useState('');
  const [confirma, setConfirma] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  // Uma chave por formulário aberto: clique repetido ou nova tentativa após queda de conexão não devolve duas vezes.
  const [chave] = useState(() => crypto.randomUUID());

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        acao.executar(
          () => registrarReembolsoAction(orderId, { valorCents: parseBRLToCents(valor) ?? 0, motivo, chave, identificador }),
          undefined,
          (r) => setErros(r?.erros ?? {}),
        );
      }}
    >
      <TextField id="valor-estorno" label="Valor a devolver (R$)" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} error={erros.valor} hint={`Pode devolver até ${reais(restanteCents)}. ${emContestacao ? 'O valor em contestação espera o resultado.' : 'Devolver tudo encerra o pedido que ainda não saiu.'}`} required />
      <AreaField id="motivo-estorno" label="Motivo do estorno" value={motivo} onChange={(e) => setMotivo(e.target.value)} error={erros.motivo} required minLength={3} maxLength={200} />
      <TextField id="identificador-estorno" label="Identificador do estorno no provedor (opcional)" autoComplete="off" maxLength={64} value={identificador} onChange={(e) => setIdentificador(e.target.value)} error={erros.identificador} hint="O código que o painel do provedor mostra para esta devolução. Dá para informar depois." />
      <Marcar checked={confirma} onChange={(e) => setConfirma(e.target.checked)}>Confirmo que este valor já foi devolvido no painel do provedor de pagamento.</Marcar>
      <button type="submit" className="btn" style={{ marginTop: 8 }} disabled={acao.pendente || !confirma}>Registrar devolução</button>
    </form>
  );
}
