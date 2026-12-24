'use client';

// Próximo passo de uma troca ou devolução: situação e resposta, que o cliente lê na conta. Ao concluir uma troca, a gestão
// diz qual opção da peça foi para o cliente.
import { useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { atualizarProtocoloAction, registrarSaidaDaTrocaAction, virarDevolucaoAction } from '@/app/actions/admin';
import { SelectField, TextField } from '@/components/store/Field';
import type { Exchange } from '@/lib/data/types';
import { PROXIMAS_SITUACOES, SITUACAO_PROTOCOLO, type OpcaoDaPeca } from '@/lib/domain/atendimento';
import { AreaField } from './campos';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';

/** O que a tela precisa para perguntar qual peça sai. Ausente na devolução, em que nenhuma sai. */
export interface TrocaDaTela {
  opcoes: OpcaoDaPeca[];
  /** Opção já escolhida quando o campo aparece. */
  padrao: string;
}

function useSaida(troca: TrocaDaTela | undefined, qty: number) {
  const [sku, setSku] = useState(troca?.opcoes.some((x) => x.sku === troca.padrao) ? troca.padrao : '');
  const [quantas, setQuantas] = useState(String(qty));
  return { sku, setSku, quantas, setQuantas, valor: { sku, qty: quantas.trim() === '' ? NaN : Number(quantas) } };
}

function CamposDaSaida({ id, opcoes, qty, saida, erros }: { id: string; opcoes: OpcaoDaPeca[]; qty: number; saida: ReturnType<typeof useSaida>; erros: Record<string, string> }) {
  return (
    <>
      <SelectField
        id={`saida-${id}`}
        label="Opção que vai para o cliente"
        hint="Ela sai do estoque ao registrar."
        value={saida.sku}
        error={erros.saida}
        onChange={(e) => saida.setSku(e.target.value)}
      >
        <option value="">Escolha a cor e o tamanho</option>
        {opcoes.map((x) => (
          <option key={x.sku} value={x.sku}>
            {x.rotulo}, {x.disponivel === 0 ? 'esgotada' : x.disponivel === 1 ? '1 disponível' : `${x.disponivel} disponíveis`}
          </option>
        ))}
      </SelectField>
      <TextField
        id={`saida-qtd-${id}`}
        label="Unidades que vão para o cliente"
        hint={qty === 1 ? 'A troca é de 1 unidade.' : `De 1 a ${qty}.`}
        type="number"
        inputMode="numeric"
        min={1}
        max={qty}
        step={1}
        value={saida.quantas}
        error={erros.saidaQty}
        onChange={(e) => saida.setQuantas(e.target.value)}
      />
    </>
  );
}

/** Troca concluída sem dizer qual peça foi: registra a saída agora. */
export function SaidaForm({ id, qty, troca }: { id: string; qty: number; troca: TrocaDaTela }) {
  const { pendente, aviso, executar } = useAcao({ atualizarNaRecusa: true });
  const saida = useSaida(troca, qty);
  const [erros, setErros] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      style={{ maxWidth: 720, marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        executar(() => registrarSaidaDaTrocaAction(id, saida.valor), undefined, (r) => setErros(r?.erros ?? {}));
      }}
    >
      <StatusMsg aviso={aviso} />
      <CamposDaSaida id={id} opcoes={troca.opcoes} qty={qty} saida={saida} erros={erros} />
      <button type="submit" className="btn" disabled={pendente}>{pendente ? 'Registrando…' : 'Registrar a saída'}</button>
    </form>
  );
}

export function ProtocoloForm({ id, status, qty, troca }: { id: string; status: Exchange['status']; qty: number; troca?: TrocaDaTela }) {
  // Outra aba pode ter encerrado o protocolo antes: a recusa busca a situação nova.
  const { pendente, aviso, executar } = useAcao({ atualizarNaRecusa: true });
  const [nova, setNova] = useState<string>(status);
  const [texto, setTexto] = useState('');
  const [voltaram, setVoltaram] = useState('');
  const saida = useSaida(troca, qty);
  const [erros, setErros] = useState<Record<string, string>>({});
  const semPeca = troca && !troca.opcoes.some((x) => x.sku === saida.sku && x.disponivel > 0);
  return (
    <form
      noValidate
      style={{ maxWidth: 720, marginTop: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        const unidades = voltaram.trim() === '' ? undefined : Number(voltaram);
        executar(
          () => atualizarProtocoloAction(id, nova, texto, unidades, troca && nova === 'concluida' ? saida.valor : undefined),
          () => setTexto(''),
          (r) => setErros(r?.erros ?? {}),
        );
      }}
    >
      <StatusMsg aviso={aviso} />
      <SelectField id={`situacao-${id}`} label="Situação" value={nova} onChange={(e) => setNova(e.target.value)}>
        {[status, ...PROXIMAS_SITUACOES[status]].map((s) => (
          <option key={s} value={s}>{SITUACAO_PROTOCOLO[s]}</option>
        ))}
      </SelectField>
      {nova === 'concluida' ? (
        <TextField
          id={`voltaram-${id}`}
          label="Unidades que voltaram em condição de venda"
          hint={`De 0 a ${qty}. Elas entram no estoque ao concluir. Informe 0 se a peça voltou com defeito ou não voltou.`}
          type="number"
          inputMode="numeric"
          min={0}
          max={qty}
          step={1}
          value={voltaram}
          error={erros.voltaram}
          onChange={(e) => setVoltaram(e.target.value)}
        />
      ) : null}
      {troca && nova === 'concluida' ? (
        <>
          <CamposDaSaida id={id} opcoes={troca.opcoes} qty={qty} saida={saida} erros={erros} />
          {semPeca || erros.saida ? (
            <p style={{ margin: '0 0 14px' }}>
              Sem a peça para enviar, devolva o valor ao cliente.{' '}
              <button type="button" className={styles.linkAcao} disabled={pendente} onClick={() => executar(() => virarDevolucaoAction(id))}>
                Concluir como devolução do valor
              </button>
            </p>
          ) : null}
        </>
      ) : null}
      <AreaField
        id={`resposta-${id}`}
        label={nova === 'recusada' ? 'Resposta ao cliente' : 'Resposta ao cliente (opcional)'}
        hint={nova === 'recusada' ? 'O cliente lê este texto na conta. Explique o motivo da recusa.' : 'O cliente lê este texto na conta.'}
        maxLength={1000}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      <button type="submit" className="btn" disabled={pendente || (nova === status && texto.trim().length < 3)}>
        {pendente ? 'Registrando…' : 'Atualizar protocolo'}
      </button>
    </form>
  );
}
