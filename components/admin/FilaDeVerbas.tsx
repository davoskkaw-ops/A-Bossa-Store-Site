'use client';

// Decisão de verba de campanha: o responsável confirma conta, valor e limite, ou recusa com o motivo.
// Autorizar não ativa a campanha nem gasta. O servidor confere de novo o papel e os valores.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { autorizarVerbaAction, recusarVerbaAction } from '@/app/actions/admin';
import styles from '@/app/admin/admin.module.css';
import type { FotoDaPeca } from '@/app/estudio/dados';
import { MiniaturaDaPeca } from '@/app/estudio/MiniaturaDaPeca';
import { SelectField, TextField } from '@/components/store/Field';
import type { Escolhas, ListaFiltrada } from '@/lib/domain/listas';
import { parseBRLToCents } from '@/lib/domain/money';
import type { VerbaPedida } from '@/lib/services/campaigns';
import cls from './admin.module.css';
import { AreaField, Marcar } from './campos';
import { reais } from './format';
import { ListaComFiltros } from './Lista';
import { StatusMsg } from './StatusMsg';
import { Badge, Miniatura } from './ui';
import { useAcao, type Aviso } from './useAcao';

export type VerbaNaTela = VerbaPedida & { foto?: string; fotoCriativo?: FotoDaPeca };

export interface FilaDeVerbasProps {
  /** Os pedidos da página, já filtrados pelo servidor. */
  verbas: VerbaNaTela[];
  lista: Pick<ListaFiltrada<VerbaNaTela>, 'total' | 'deTotal' | 'pagina' | 'paginas'>;
  escolhas: Escolhas;
  contas: string[];
}

/** Quem usa dá uma chave por filtro e página pedidos: trocar de página não pode parecer que o pedido saiu da lista. */
export function FilaDeVerbas({ verbas, lista, escolhas, contas }: FilaDeVerbasProps) {
  const [decidida, setDecidida] = useState('');
  const [semEfeito, setSemEfeito] = useState<{ id: string; texto: string } | null>(null);
  const retorno = useRef<HTMLDivElement>(null);
  // Outra pessoa decidiu ou o estúdio retirou o pedido: a recusa do servidor não pode sumir junto com ele.
  const saiu = semEfeito && !verbas.some((v) => v.id === semEfeito.id) ? `${semEfeito.texto} O pedido saiu desta lista.` : '';
  const aviso: Aviso = saiu ? { tipo: 'erro', texto: saiu } : decidida ? { tipo: 'ok', texto: decidida } : null;
  // O pedido decidido sai da lista: a mensagem fica aqui em cima e recebe o foco.
  useEffect(() => {
    if (saiu || decidida) retorno.current?.focus();
  }, [saiu, decidida]);
  return (
    <>
      <div ref={retorno} tabIndex={-1} className={cls.verbaRetorno}>
        <StatusMsg aviso={aviso} />
      </div>
      <ListaComFiltros
        base="/admin/financeiro/verbas"
        lista={lista}
        escolhas={escolhas}
        filtros={['campanha', 'conta']}
        unidade={['verba à espera', 'verbas à espera']}
        campos={
          <>
            <TextField id="fila-campanha" name="campanha" type="search" label="Campanha ou peça" defaultValue={escolhas.campanha} />
            <SelectField id="fila-conta" name="conta" label="Conta de anúncios" defaultValue={escolhas.conta}>
              <option value="">Todas</option>
              {contas.map((c) => <option key={c} value={c}>{c}</option>)}
            </SelectField>
          </>
        }
        semDados="Nenhuma verba à espera. Quando o estúdio pedir aprovação de uma campanha, ela aparece aqui."
        semResultado="Nenhuma verba à espera com estes filtros."
        verTodos="Ver todas as verbas à espera"
      >
        <ul className={`${styles.lista} ${styles.stack}`} aria-label="Verbas à espera da sua decisão">
          {verbas.map((v) => (
            <Pedido
              key={v.id}
              v={v}
              aoDecidir={(mensagem) => {
                setSemEfeito(null);
                setDecidida(mensagem);
              }}
              aoFalhar={(texto) => setSemEfeito({ id: v.id, texto: `${v.nome}: ${texto}` })}
            />
          ))}
        </ul>
      </ListaComFiltros>
    </>
  );
}

const FORM_VAZIO = { contaConfirmada: false, valor: '', limite: '' };

function Pedido({ v, aoDecidir, aoFalhar }: { v: VerbaNaTela; aoDecidir: (mensagem: string) => void; aoFalhar: (erro: string) => void }) {
  const id = useId();
  const autorizar = useAcao({ atualizarNaRecusa: true });
  const recusar = useAcao({ atualizarNaRecusa: true });
  const [form, setForm] = useState(FORM_VAZIO);
  const [motivo, setMotivo] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const pedido = reais(v.valorCents);
  const ocupado = autorizar.pendente || recusar.pendente;
  const dias = v.dias === undefined ? '' : v.dias === 1 ? '1 dia' : `${v.dias} dias`;
  const [valorVisto, setValorVisto] = useState(v.valorCents);
  const [totalVisto, setTotalVisto] = useState(v.totalCents);
  const [mudanca, setMudanca] = useState('');
  // O valor ou o período novo pede nova conferência: o que foi preenchido valia para o pedido antigo.
  if (valorVisto !== v.valorCents || totalVisto !== v.totalCents) {
    setValorVisto(v.valorCents);
    setTotalVisto(v.totalCents);
    setMudanca(
      valorVisto !== v.valorCents
        ? `O estúdio mudou o valor pedido de ${reais(valorVisto)} para ${pedido} por dia enquanto esta tela estava aberta. Nada foi decidido. Confira e decida de novo.`
        : `O estúdio mudou o período enquanto esta tela estava aberta: agora é ${v.periodo}${dias ? `, ${dias}` : ''}${v.totalCents === undefined ? '' : `, com total de ${reais(v.totalCents)}`}. Nada foi decidido. Confira e decida de novo.`,
    );
    setForm(FORM_VAZIO);
    setErros({});
  }
  // O máximo que a campanha pode gastar com o limite digitado: o servidor guarda esse mesmo número na autorização.
  const limiteDigitado = parseBRLToCents(form.limite);
  const maximo = v.dias !== undefined && limiteDigitado !== null && limiteDigitado > 0 ? `Com este limite, o máximo no período é ${reais(limiteDigitado * v.dias)} (${dias}).` : '';
  const avisoDaAutorizacao: Aviso = mudanca ? { tipo: 'erro', texto: mudanca } : autorizar.aviso?.tipo === 'erro' && Object.keys(erros).length === 0 ? autorizar.aviso : null;
  const falhou = (r: { erro: string; erros?: Record<string, string> } | null) => {
    setErros(r?.erros ?? {});
    if (r && !r.erros) aoFalhar(r.erro);
  };

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErros({});
    setMudanca('');
    autorizar.executar(
      () => autorizarVerbaAction({ campanha: v.id, ...form, totalPedidoCents: v.totalCents }),
      (r) => aoDecidir(`${v.nome}: ${r.mensagem}`),
      falhou,
    );
  }
  function enviarRecusa(e: FormEvent) {
    e.preventDefault();
    setErros({});
    setMudanca('');
    recusar.executar(
      () => recusarVerbaAction(v.id, motivo),
      (r) => aoDecidir(`${v.nome}: ${r.mensagem}`),
      falhou,
    );
  }

  return (
    <li className={styles.quadro} aria-labelledby={`${id}-nome`}>
      <div className={styles.quadroTopo}>
        <h2 id={`${id}-nome`}>{v.nome}</h2>
        <Badge tom="alerta">À espera da sua decisão</Badge>
      </div>
      <div className={cls.verba}>
        <dl className={cls.verbaDados}>
          <div>
            <dt>Peça</dt>
            <dd className={v.peca ? styles.peca : undefined}>
              {v.peca ? <Miniatura src={v.foto} /> : null}
              <span>{v.peca ?? 'Sem peça específica'}</span>
            </dd>
          </div>
          <div>
            <dt>Criativo aprovado</dt>
            {v.criativo ? (
              <dd className={styles.peca}>
                <span className={styles.mini}><MiniaturaDaPeca foto={v.fotoCriativo} alt="Foto do criativo aprovado" sizes="64px" /></span>
                <span>
                  {v.criativo.titulo ?? v.criativo.legenda}
                  <span className={styles.sub}>
                    Versão {v.criativo.versao}
                    {v.criativo.aprovadoPor ? `, aprovada por ${v.criativo.aprovadoPor}` : ''}
                  </span>
                  {v.criativo.titulo ? <span className={styles.sub}>{v.criativo.legenda}</span> : null}
                </span>
              </dd>
            ) : (
              <dd>Nenhum ainda. O estúdio não aprovou uma peça para {v.conta}.</dd>
            )}
          </div>
          <div>
            <dt>Conta de anúncios</dt>
            <dd>
              {v.conta} <Badge tom={v.contaConectada ? 'ok' : 'alerta'}>{v.contaConectada ? 'Conectada' : 'Não conectada'}</Badge>
              {v.contaConectada ? null : <span className={styles.sub}>Enquanto a conta não for conectada, a campanha não ativa e nada é gasto.</span>}
            </dd>
          </div>
          <div>
            <dt>Valor pedido</dt>
            <dd>{pedido} por dia</dd>
          </div>
          <div>
            <dt>Período</dt>
            <dd>
              {v.periodo}
              {dias ? `, ${dias}` : ''}
            </dd>
          </div>
          <div>
            <dt>Total máximo do pedido</dt>
            <dd>{v.totalCents === undefined ? 'Sem total: o estúdio ainda não informou início e término.' : reais(v.totalCents)}</dd>
          </div>
          <div>
            <dt>Objetivo</dt>
            <dd>{v.objetivo}</dd>
          </div>
          <div>
            <dt>Público</dt>
            <dd>{v.publico}</dd>
          </div>
          {v.paginaDestino ? (
            <div>
              <dt>Página de destino</dt>
              <dd>{v.paginaDestino}</dd>
            </div>
          ) : null}
          {v.textos ? (
            <div>
              <dt>Textos</dt>
              <dd>{v.textos}</dd>
            </div>
          ) : null}
        </dl>

        <div>
          <form onSubmit={enviar} noValidate aria-label={`Autorizar a verba de ${v.nome}`}>
            <StatusMsg aviso={avisoDaAutorizacao} />
            <Marcar
              checked={form.contaConfirmada}
              onChange={(e) => setForm((f) => ({ ...f, contaConfirmada: e.target.checked }))}
              aria-invalid={erros.conta ? true : undefined}
              aria-describedby={erros.conta ? `${id}-conta-erro` : undefined}
            >
              Confirmo a conta {v.conta}
              {v.contaConectada ? '' : ', ainda não conectada'}
            </Marcar>
            {erros.conta ? (
              <p id={`${id}-conta-erro`} className={cls.erro} role="alert">
                {erros.conta}
              </p>
            ) : null}
            <div className={cls.verbaCampos}>
              <TextField
                id={`${id}-valor`}
                label="Valor por dia (R$)"
                inputMode="decimal"
                autoComplete="off"
                hint={`Repita o valor pedido: ${pedido}.`}
                value={form.valor}
                onChange={(e) => setForm((f) => ({ ...f, valor: e.target.value }))}
                error={erros.valor}
              />
              <TextField
                id={`${id}-limite`}
                label="Limite por dia (R$)"
                inputMode="decimal"
                autoComplete="off"
                hint={`O máximo que pode ser gasto por dia. Não pode ser menor que o valor.${maximo ? ` ${maximo}` : ''}`}
                value={form.limite}
                onChange={(e) => setForm((f) => ({ ...f, limite: e.target.value }))}
                error={erros.limite}
              />
            </div>
            <button type="submit" className="btn btn--primary" disabled={ocupado}>
              {autorizar.pendente ? 'Autorizando…' : 'Autorizar verba'}
            </button>
          </form>
          <details className={styles.dias}>
            <summary>Recusar o pedido</summary>
            <form onSubmit={enviarRecusa} noValidate aria-label={`Recusar a verba de ${v.nome}`}>
              <StatusMsg aviso={recusar.aviso?.tipo === 'erro' && !erros.motivo && !mudanca ? recusar.aviso : null} />
              <AreaField
                id={`${id}-motivo`}
                label="Motivo da recusa"
                hint="A equipe do estúdio lê este motivo para corrigir a campanha."
                maxLength={300}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                error={erros.motivo}
              />
              <button type="submit" className="btn" disabled={ocupado}>
                {recusar.pendente ? 'Recusando…' : 'Recusar'}
              </button>
            </form>
          </details>
        </div>
      </div>
    </li>
  );
}
