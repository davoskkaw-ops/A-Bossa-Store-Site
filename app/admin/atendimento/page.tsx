import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Vazio } from '@/components/admin/ui';
import { ReplyForm } from '@/components/admin/ReplyForm';
import { dataHora } from '@/components/admin/format';
import { read } from '@/lib/data/repository';
import { TEMAS_ATENDIMENTO } from '@/lib/domain/atendimento';
import styles from '../admin.module.css';

export const metadata = { title: 'Atendimento' };

// Fila de mensagens de clientes. Sem resposta primeiro. Cada resposta vai para o histórico do cliente e do pedido.
export default async function AtendimentoPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await exigirGestao();
  const sp = await searchParams;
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
      <PageHead
        titulo="Atendimento"
        texto="Mensagens dos clientes. Responda pelo painel; a resposta fica no histórico do cliente e do pedido."
      >
        <nav aria-label="Filtro de status" className={styles.navRow}>
          <Link href="/admin/atendimento?status=aberta" className="btn btn--small" aria-current={soAbertas ? 'true' : undefined}>
            Sem resposta ({abertas})
          </Link>
          <Link href="/admin/atendimento?status=todas" className="btn btn--small" aria-current={soAbertas ? undefined : 'true'}>
            Todas
          </Link>
        </nav>
      </PageHead>

      {mensagens.length === 0 ? (
        <Vazio>{soAbertas ? 'Nenhuma mensagem sem resposta.' : 'Nenhuma mensagem registrada.'}</Vazio>
      ) : (
        <ul className={styles.stack} aria-label="Mensagens">
          {mensagens.map((m) => (
            <li key={m.id} className="panel">
              <p>
                <strong>{m.customerName}</strong> · {TEMAS_ATENDIMENTO[m.tema]}
                {m.orderId && numeroPedido[m.orderId] ? (
                  <>
                    {' '}· <Link href={`/admin/pedidos/${m.orderId}`}>Pedido #{numeroPedido[m.orderId]}</Link>
                  </>
                ) : null}{' '}
                <Badge tom={m.status === 'aberta' ? 'alerta' : 'ok'}>{m.status === 'aberta' ? 'Sem resposta' : 'Respondida'}</Badge>
              </p>
              <p className="muted" style={{ fontSize: 13 }}>Recebida em {dataHora(m.createdAt)}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>{m.body}</p>
              {m.attachment ? (
                <p className="muted" style={{ fontSize: 13 }}>
                  Anexo registrado: {m.attachment.name} ({Math.round(m.attachment.sizeBytes / 1024)} KB)
                </p>
              ) : null}
              {m.reply ? (
                <p className="muted" style={{ fontSize: 13 }}>
                  Respondida por {m.reply.by} em {dataHora(m.reply.at)}: {m.reply.text}
                </p>
              ) : (
                <ReplyForm id={m.id} />
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>Atualizado em {dataHora(agora)}. Horário de Recife.</p>
    </>
  );
}
