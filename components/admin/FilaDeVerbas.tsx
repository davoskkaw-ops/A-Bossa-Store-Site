'use client';

// Decisão de verba de campanha: o responsável confirma conta, valor e limite, ou recusa com o motivo.
// Autorizar não ativa a campanha nem gasta. O servidor confere de novo o papel e os valores.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { autorizarVerbaAction, recusarVerbaAction } from '@/app/actions/admin';
import styles from '@/app/admin/admin.module.css';
import { TextField } from '@/components/store/Field';
import type { VerbaPedida } from '@/lib/services/campaigns';
import cls from './admin.module.css';
import { AreaField, Marcar } from './campos';
import { reais } from './format';
import { StatusMsg } from './StatusMsg';
import { Badge, Miniatura, Vazio } from './ui';
import { useAcao } from './useAcao';

export type VerbaNaTela = VerbaPedida & { foto?: string; fotoCriativo?: string };

export function FilaDeVerbas({ verbas }: { verbas: VerbaNaTela[] }) {
  const [decidida, setDecidida] = useState('');
  const retorno = useRef<HTMLDivElement>(null);
  // O pedido decidido sai da lista: a mensagem fica aqui em cima e recebe o foco.
  useEffect(() => {
    if (decidida) retorno.current?.focus();
  }, [decidida]);
  return (
    <>
      <div ref={retorno} tabIndex={-1} className={cls.verbaRetorno}>
        {decidida ? <StatusMsg aviso={{ tipo: 'ok', texto: decidida }} /> : null}
      </div>
      {verbas.length === 0 ? (
        <Vazio>Nenhuma verba à espera. Quando o estúdio pedir aprovação de uma campanha, ela aparece aqui.</Vazio>
      ) : (
        <ul className={`${styles.lista} ${styles.stack}`} aria-label="Verbas à espera da sua decisão">
          {verbas.map((v) => (
            <Pedido key={`${v.id}-${v.valorCents}`} v={v} aoDecidir={setDecidida} />
          ))}
        </ul>
      )}
    </>
  );
}

function Pedido({ v, aoDecidir }: { v: VerbaNaTela; aoDecidir: (mensagem: string) => void }) {
  const id = useId();
  const autorizar = useAcao();
  const recusar = useAcao();
  const [form, setForm] = useState({ contaConfirmada: false, valor: '', limite: '' });
  const [motivo, setMotivo] = useState('');
  const [erros, setErros] = useState<Record<string, string>>({});
  const pedido = reais(v.valorCents);
  const ocupado = autorizar.pendente || recusar.pendente;

  function enviar(e: FormEvent) {
    e.preventDefault();
    setErros({});
    autorizar.executar(
      () => autorizarVerbaAction({ campanha: v.id, ...form }),
      (r) => aoDecidir(`${v.nome}: ${r.mensagem}`),
      (r) => setErros(r?.erros ?? {}),
    );
  }
  function enviarRecusa(e: FormEvent) {
    e.preventDefault();
    setErros({});
    recusar.executar(
      () => recusarVerbaAction(v.id, motivo),
      (r) => aoDecidir(`${v.nome}: ${r.mensagem}`),
      (r) => setErros(r?.erros ?? {}),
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
                <Miniatura src={v.fotoCriativo} alt="Foto do criativo aprovado" />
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
            <dd>{v.periodo}</dd>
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
            <StatusMsg aviso={autorizar.aviso?.tipo === 'erro' && Object.keys(erros).length === 0 ? autorizar.aviso : null} />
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
                hint="O máximo que pode ser gasto por dia. Não pode ser menor que o valor."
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
              <StatusMsg aviso={recusar.aviso?.tipo === 'erro' && !erros.motivo ? recusar.aviso : null} />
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
