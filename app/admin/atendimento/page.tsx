import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, PageHead, Voltar } from '@/components/admin/ui';
import { ReplyForm } from '@/components/admin/ReplyForm';
import { ProtocoloTroca } from '@/components/admin/ProtocoloTroca';
import { LinkDoAnexo } from '@/components/ui/LinkDoAnexo';
import { dataHora } from '@/components/admin/format';
import { ListaComFiltros } from '@/components/admin/Lista';
import { diasDoPeriodo, lerPeriodo, PERIODO_LABEL, PERIODOS } from '@/components/admin/periodo';
import { SelectField, TextField } from '@/components/store/Field';
import type { SupportMessage } from '@/lib/data/types';
import { read } from '@/lib/data/repository';
import { faltaDevolver, opcoesDaPeca, protocoloAberto, TEMAS_ATENDIMENTO, TIPO_PROTOCOLO } from '@/lib/domain/atendimento';
import { enderecoDaLista, naPagina, opcaoDoFiltro, textoDoFiltro, type Escolhas, type Parametro } from '@/lib/domain/listas';
import { filtrarMensagens, filtrarProtocolos } from '@/lib/services/listas-da-gestao';
import styles from '../admin.module.css';

export const metadata = { title: 'Atendimento' };

const BASE = '/admin/atendimento';
const TEMAS = Object.keys(TEMAS_ATENDIMENTO) as SupportMessage['tema'][];

// Fila de mensagens de clientes e, abaixo, dos protocolos de troca e devolução. Sem resposta primeiro. Cada resposta vai para o histórico do cliente e do pedido.
export default async function AtendimentoPage({ searchParams }: { searchParams: Promise<Record<string, Parametro>> }) {
  await exigirGestao();
  const sp = await searchParams;
  const periodo = lerPeriodo(textoDoFiltro(sp.periodo));
  // "periodo" é o da Visão geral, só para voltar a ela. O período de cada lista tem nome próprio.
  const agoraMesmo = new Date();
  const mensagem = textoDoFiltro(sp.mensagem);
  const tema = opcaoDoFiltro(sp.tema, TEMAS);
  const recebidas = lerPeriodo(textoDoFiltro(sp.recebidas));
  const protocolo = textoDoFiltro(sp.protocolo);
  const tipo = opcaoDoFiltro(sp.tipo, ['troca', 'devolucao'] as const);
  const pedidos = lerPeriodo(textoDoFiltro(sp.pedidos));
  const soAbertas = sp.status !== 'todas';
  const { todasMensagens, abertas, todosProtocolos, agora } = await read((s) => ({
    todasMensagens: s.messages,
    abertas: s.messages.filter((m) => m.status === 'aberta').length,
    todosProtocolos: s.exchanges
      .filter((t) => !soAbertas || protocoloAberto(t))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((t) => {
        const pedido = s.orders.find((o) => o.id === t.orderId);
        return {
          t,
          opcoes: opcoesDaPeca(s.products, pedido?.items.find((i) => i.sku === t.sku)?.productId),
          cliente: pedido?.customerName,
          numero: pedido?.number,
          item: pedido?.items.find((i) => i.sku === t.sku),
          falta: pedido && faltaDevolver(pedido, t, s.exchanges.filter((x) => x.orderId === t.orderId)),
        };
      }),
    agora: agoraMesmo.toISOString(),
  }));
  const numeroPedido = await read((s) => Object.fromEntries(s.orders.map((o) => [o.id, o.number])));
  const mensagens = filtrarMensagens(todasMensagens, numeroPedido, { soAbertas, q: mensagem, tema, dias: recebidas && diasDoPeriodo(recebidas), agora: agoraMesmo, pagina: Number(sp.paginaMensagens) });
  const protocolos = filtrarProtocolos(todosProtocolos, { q: protocolo, tipo, dias: pedidos && diasDoPeriodo(pedidos), agora: agoraMesmo, pagina: Number(sp.paginaProtocolos) });
  const escolhas: Escolhas = {
    status: soAbertas ? 'aberta' : 'todas', periodo,
    mensagem, tema, recebidas, paginaMensagens: naPagina(mensagens),
    protocolo, tipo, pedidos, paginaProtocolos: naPagina(protocolos),
  };
  const comStatus = (status: string) => enderecoDaLista(BASE, { ...escolhas, status, paginaMensagens: '', paginaProtocolos: '' });
  const opcoesDePeriodo = [<option key="" value="">Todo o período</option>, ...PERIODOS.map((p) => <option key={p} value={p}>{PERIODO_LABEL[p]}</option>)];

  return (
    <>
      {periodo ? <Voltar href={`/admin?periodo=${periodo}`}>Visão geral</Voltar> : null}
      <PageHead titulo="Atendimento" />
      <nav aria-label="Filtro de mensagens" className={styles.navRow}>
        <Link href={comStatus('aberta')} aria-current={soAbertas ? 'true' : undefined}>Sem resposta ({abertas})</Link>
        <Link href={comStatus('todas')} aria-current={soAbertas ? undefined : 'true'}>Todas</Link>
      </nav>

      <ListaComFiltros
        base={BASE}
        lista={mensagens}
        escolhas={escolhas}
        filtros={['mensagem', 'tema', 'recebidas']}
        nomePagina="paginaMensagens"
        unidade={['mensagem', 'mensagens']}
        campos={
          <>
            <TextField id="msg-busca" name="mensagem" type="search" label="Cliente, protocolo, pedido ou texto" defaultValue={mensagem} />
            <SelectField id="msg-tema" name="tema" label="Assunto" defaultValue={tema}>
              <option value="">Todos</option>
              {TEMAS.map((t) => <option key={t} value={t}>{TEMAS_ATENDIMENTO[t]}</option>)}
            </SelectField>
            <SelectField id="msg-periodo" name="recebidas" label="Período" defaultValue={recebidas ?? ''}>{opcoesDePeriodo}</SelectField>
          </>
        }
        semDados={soAbertas ? 'Nenhuma mensagem sem resposta.' : 'Nenhuma mensagem registrada.'}
        semResultado="Nenhuma mensagem com estes filtros."
        verTodos={soAbertas ? 'Ver todas as mensagens sem resposta' : 'Ver todas as mensagens'}
      >
        <ul className={styles.lista} aria-label="Mensagens">
          {mensagens.itens.map((m) => (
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
                <p style={{ margin: '0 0 14px' }}>Anexo: <LinkDoAnexo anexo={m.attachment} className={styles.linkAcao} /></p>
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
      </ListaComFiltros>
      <section className={styles.secao} aria-labelledby="protocolos">
        <h2 id="protocolos">Trocas e devoluções</h2>
        <ListaComFiltros
          base={BASE}
          ancora="protocolos"
          lista={protocolos}
          escolhas={escolhas}
          filtros={['protocolo', 'tipo', 'pedidos']}
          nomePagina="paginaProtocolos"
          unidade={['protocolo', 'protocolos']}
          campos={
            <>
              <TextField id="pro-busca" name="protocolo" type="search" label="Cliente, protocolo, pedido ou peça" defaultValue={protocolo} />
              <SelectField id="pro-tipo" name="tipo" label="Tipo" defaultValue={tipo}>
                <option value="">Todos</option>
                {Object.entries(TIPO_PROTOCOLO).map(([k, rotulo]) => <option key={k} value={k}>{rotulo}</option>)}
              </SelectField>
              <SelectField id="pro-periodo" name="pedidos" label="Período" defaultValue={pedidos ?? ''}>{opcoesDePeriodo}</SelectField>
            </>
          }
          semDados={soAbertas ? 'Nenhuma troca ou devolução em andamento.' : 'Nenhuma troca ou devolução registrada.'}
          semResultado="Nenhum protocolo com estes filtros."
          verTodos={soAbertas ? 'Ver todos os protocolos em andamento' : 'Ver todos os protocolos'}
        >
          <ul className={styles.lista} aria-label="Protocolos de troca e devolução">
            {protocolos.itens.map(({ t, cliente, numero, item, falta, opcoes }) => (
              <li key={t.id} className={styles.mensagem}>
                <ProtocoloTroca protocolo={t} item={item} faltaCents={falta} opcoes={opcoes} podeGestao>
                  {', '}{cliente}. <Link href={`/admin/pedidos/${t.orderId}`} className={styles.link}>Pedido #{numero}</Link>
                </ProtocoloTroca>
              </li>
            ))}
          </ul>
        </ListaComFiltros>
      </section>
      <p className={styles.nota}>A resposta fica no histórico do cliente e do pedido. Atualizado em {dataHora(agora)}, horário de Recife.</p>
    </>
  );
}
