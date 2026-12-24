import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Vazio, Voltar } from '@/components/admin/ui';
import { ReplyForm } from '@/components/admin/ReplyForm';
import { dataHora } from '@/components/admin/format';
import { lerPeriodo } from '@/components/admin/periodo';
import { read } from '@/lib/data/repository';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import styles from '../admin.module.css';

export const metadata = { title: 'Atendimento' };

// Fila de mensagens de clientes. Sem resposta primeiro. Cada resposta vai para o histórico do cliente e do pedido.
export default async function AtendimentoPage({ searchParams }: { searchParams: Promise<{ status?: string; periodo?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
  const periodo = lerPeriodo(sp.periodo);
  const soAbertas = sp.status !== 'todas';
  const { mensagens, abertas, agora } = await read((s) => ({
    mensagens: s.messages
      .filter((m) => (soAbertas ? m.status === 'aberta' : true))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    abertas: s.messages.filter((m) => m.status === 'aberta').length,
    agora: new Date().toISOString(),
  }));
  const numeroPedido = await read((s) => Object.fromEntries(s.orders.map((o) => [o.id, o.number])));

  return (
    <>
      {periodo ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : null}
      <PageHead titulo="Atendimento" />
      <nav aria-label="Filtro de mensagens" className={styles.navRow}>
        <Link href="/admin/atendimento?status=aberta" aria-current={soAbertas ? 'true' : undefined}>Sem resposta ({abertas})</Link>
        <Link href="/admin/atendimento?status=todas" aria-current={soAbertas ? undefined : 'true'}>Todas</Link>
      </nav>

      {mensagens.length === 0 ? (
        <Vazio>{soAbertas ? 'Nenhuma mensagem sem resposta.' : 'Nenhuma mensagem registrada.'}</Vazio>
      ) : (
        <ul className={styles.lista} aria-label="Mensagens">
          {mensagens.map((m) => (
            <li key={m.id} className={styles.mensagem}>
              <div className={styles.quadroTopo} style={{ marginBottom: 0 }}>
                <h2 className="h3">{m.customerName}</h2>
                <Badge tom={m.status === 'aberta' ? 'alerta' : 'ok'}>{m.status === 'aberta' ? 'Sem resposta' : 'Respondida'}</Badge>
              </div>
              <span className={styles.sub}>
                {m.protocolo ? `${m.protocolo}. ` : ''}
                {TEMAS_ATENDIMENTO[m.tema]}, {dataHora(m.createdAt)}
                {m.orderId && numeroPedido[m.orderId] ? <>. <Link href={`/admin/pedidos/${m.orderId}`} className={styles.link}>Pedido #{numeroPedido[m.orderId]}</Link></> : null}
              </span>
              <p className={styles.mensagemCorpo}>{m.body}</p>
              {m.attachment ? (
                <p className={styles.nota}>Anexo citado pelo cliente: {m.attachment.name} ({Math.round(m.attachment.sizeBytes / 1024)} KB). O arquivo não fica guardado.</p>
              ) : null}
              {m.reply ? (
                <p style={{ margin: 0 }}>
                  {m.reply.text}
                  <span className={styles.sub}>Resposta de {m.reply.by} em {dataHora(m.reply.at)}</span>
                </p>
              ) : (
                <ReplyForm id={m.id} />
              )}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.nota}>A resposta fica no histórico do cliente e do pedido. Atualizado em {dataHora(agora)}, horário de Recife.</p>
    </>
  );
}
