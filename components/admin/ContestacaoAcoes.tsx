'use client';

// Contestação de cobrança nas ações do pedido: registrar, liberar a expedição mesmo assim e encerrar. Só a gestão vê.
import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { abrirContestacaoAction, encerrarContestacaoAction, liberarContestacaoAction } from '@/app/actions/admin';
import { SelectField, TextField } from '@/components/store/Field';
import { RESULTADO_CONTESTACAO } from '@/lib/domain/contestacao';
import { parseBRLToCents } from '@/lib/domain/money';
import { AreaField } from './campos';
import { reais } from './format';
import type { useAcao } from './useAcao';

type Acao = ReturnType<typeof useAcao>;

export interface ContestacaoTela {
  /** Contestação aberta agora. */
  aberta?: { id: string; valorCents: number };
  retida: boolean;
  /** Pagamento aprovado, com valor que ainda pode ser contestado. 0 = não cabe registrar. */
  contestavelCents: number;
  /** Hoje, no Recife, no formato AAAA-MM-DD. */
  hoje: string;
}

export function ContestacaoAcoes({ orderId, acao, aberta, retida, contestavelCents, hoje }: { orderId: string; acao: Acao } & ContestacaoTela) {
  const [liberando, setLiberando] = useState('');
  if (aberta) {
    return (
      <>
        <p style={{ margin: 0 }}>{reais(aberta.valorCents)} em contestação. A resposta ao comprador é feita no painel do provedor.</p>
        {retida ? (
          <form onSubmit={(e) => { e.preventDefault(); acao.executar(() => liberarContestacaoAction(orderId, liberando)); }}>
            <p style={{ margin: '0 0 12px' }}>A expedição está retida até o resultado.</p>
            <AreaField id="motivo-liberar" label="Motivo para liberar" value={liberando} onChange={(e) => setLiberando(e.target.value)} required minLength={3} maxLength={200} />
            <button type="submit" className="btn" disabled={acao.pendente || liberando.trim().length < 3}>Liberar mesmo assim</button>
          </form>
        ) : null}
        <EncerrarForm key={aberta.id} orderId={orderId} id={aberta.id} acao={acao} />
      </>
    );
  }
  return (
    <details className={styles.dias} style={{ marginTop: 0 }}>
      <summary>Registrar contestação</summary>
      <p style={{ margin: '4px 0 16px' }}>Use quando o comprador contestar a cobrança no banco ou no provedor. O registro fica só no painel.</p>
      <AbrirForm key={contestavelCents} orderId={orderId} contestavelCents={contestavelCents} hoje={hoje} acao={acao} />
    </details>
  );
}

function AbrirForm({ orderId, contestavelCents, hoje, acao }: { orderId: string; contestavelCents: number; hoje: string; acao: Acao }) {
  const [valor, setValor] = useState((contestavelCents / 100).toFixed(2).replace('.', ','));
  const [avisadaEm, setAvisadaEm] = useState(hoje);
  const [motivo, setMotivo] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const [chave] = useState(() => crypto.randomUUID());
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        acao.executar(
          () => abrirContestacaoAction(orderId, { valorCents: parseBRLToCents(valor) ?? 0, motivo, avisadaEm, chave }),
          undefined,
          (r) => setErros(r?.erros ?? {}),
        );
      }}
    >
      <TextField id="valor-contestacao" label="Valor contestado (R$)" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} error={erros.valor} hint={`Até ${reais(contestavelCents)}, que é o que resta do pagamento.`} required />
      <TextField id="data-contestacao" label="Dia em que o provedor avisou" type="date" max={hoje} value={avisadaEm} onChange={(e) => setAvisadaEm(e.target.value)} error={erros.avisadaEm} required />
      <AreaField id="motivo-contestacao" label="Motivo da contestação" value={motivo} onChange={(e) => setMotivo(e.target.value)} error={erros.motivo} required maxLength={200} />
      <button type="submit" className="btn" disabled={acao.pendente}>Registrar contestação</button>
    </form>
  );
}

function EncerrarForm({ orderId, id, acao }: { orderId: string; id: string; acao: Acao }) {
  const [resultado, setResultado] = useState('');
  const [observacao, setObservacao] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        acao.executar(() => encerrarContestacaoAction(orderId, { id, resultado, observacao }), undefined, (r) => setErros(r?.erros ?? {}));
      }}
    >
      <SelectField id="resultado-contestacao" label="Resultado" value={resultado} onChange={(e) => setResultado(e.target.value)} error={erros.resultado} hint={resultado === 'perdeu' ? 'O valor passa a contar como devolvido. Se cobrir o que resta, o pagamento fica estornado.' : resultado === 'ganhou' ? 'O pagamento do pedido continua como está.' : undefined}>
        <option value="">Escolha</option>
        {Object.entries(RESULTADO_CONTESTACAO).map(([v, rotulo]) => <option key={v} value={v}>{rotulo}</option>)}
      </SelectField>
      <AreaField id="observacao-contestacao" label="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} error={erros.observacao} required maxLength={500} />
      <button type="submit" className="btn" disabled={acao.pendente}>Encerrar contestação</button>
    </form>
  );
}
