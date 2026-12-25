import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PaginasDaLista } from '@/components/admin/Lista';
import { EditorDaPeca } from '@/components/studio/EditorDaPeca';
import { Icone } from '@/components/studio/Icones';
import { ActionForm, AgendarForm, RejeitarForm } from '@/components/studio/StudioForms';
import { refazerPeca } from '@/app/actions/estudio';
import { canEditVersion, canRegenerate } from '@/lib/domain/content';
import { medidaDaFoto, QUADROS, quadrosDaPeca, textoDoEnquadramento } from '@/lib/domain/enquadramento';
import { enderecoDaLista } from '@/lib/domain/listas';
import { formatBRL } from '@/lib/domain/money';
import { paginar } from '@/lib/domain/paginacao';
import { channelSituations, draftText, findJob, formatDateTime, toJobRow } from '@/lib/services/content';
import { listaDeOrigem } from '@/lib/services/listas-do-estudio';
import { baseDoEditor, cenasSugeridas, fotoDaVersao, imagensDoEditor, miniaturaDaVersao, mudancasDaVersao } from '../../dados';
import { Envios } from '../../Envios';
import { MiniaturaDaPeca } from '../../MiniaturaDaPeca';
import styles from '../../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

const NOTA_PREVIA = 'Prévia montada com as fotos da loja. O arquivo final ainda não é gerado aqui.';

export default async function RevisaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ versao?: string; de?: string; volta?: string; pagina?: string }>;
}) {
  const usuario = await requireRole(['estudio'], '/estudio');
  const [{ id }, { versao, de, volta, pagina }] = await Promise.all([params, searchParams]);
  const found = await findJob(id);
  if (!found) notFound();
  const origem = listaDeOrigem(de, volta, 'aprovacoes');
  const { job, product } = found;
  const env = process.env;
  const row = toJobRow(job, product?.name ?? 'Produto removido');
  const versions = job.versions;
  const latest = versions[versions.length - 1];
  const approved = versions.find((v) => v.id === job.approvedVersionId);
  const atual = versions.find((v) => v.id === versao) ?? approved ?? latest;
  const numeroAtual = atual ? versions.indexOf(atual) + 1 : 0;
  // Exportar leva a versão aprovada quando existir; senão, a que está na tela.
  const exportVersion = approved ?? atual;
  const situations = channelSituations(job.channels, env);
  const allConnected = situations.every((s) => s.connected);
  const regen = canRegenerate(job);
  const emRevisao = job.status === 'pronto_para_revisao';
  const canRedo = emRevisao || job.status === 'rejeitado' || job.status === 'falhou';
  const canEdit = canEditVersion(job.status).ok && product !== null;
  const exportar = Boolean(exportVersion) && (!allConnected || job.status === 'aprovado');
  // Trocar de versão ou abrir o editor não perde a lista de onde a peça foi aberta.
  const ficha = `/estudio/aprovacoes/${encodeURIComponent(job.id)}`;
  const aqui = enderecoDaLista(ficha, { de, volta });
  const editar = `/estudio/pecas/${encodeURIComponent(job.id)}/editar`;
  // Sem página no endereço, abre na que tem a versão que está na tela.
  const lista = paginar(versions, Number(pagina) || Math.ceil(numeroAtual / 10), 10);
  const src = fotoDaVersao(job, atual, product);
  // Vale o que a ficha diz agora: a autorização pode ter sido registrada depois de a peça ser gerada.
  const semAutorizacao = latest?.fotosAutorizadas !== undefined && !(product ? product.images.some((i) => i.autorizada) : latest.fotosAutorizadas);
  const imagens = product ? imagensDoEditor(product, src) : src ? [{ id: 'versao', src, label: atual?.assetAlt ?? row.productName, recorte: false, medida: medidaDaFoto({ src }) }] : [];

  return (
    <>
      <p className={styles.volta}>
        <Link href={origem.href} className={styles.link}>
          {origem.nome}
        </Link>
      </p>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Estúdio de conteúdo</h1>
        <Link href="/estudio/criar" className={`btn btn--primary ${styles.nova}`}>
          <Icone nome="mais" />
          Nova criação
        </Link>
      </header>

      {atual ? (
        <EditorDaPeca
          modo="revisao"
          jobId={job.id}
          nome={row.productName}
          situacao={row.statusLabel}
          pronta={['pronto_para_revisao', 'aprovado', 'agendado', 'publicado'].includes(job.status)}
          base={baseDoEditor(job, atual, imagens, src)}
          imagens={imagens}
          cenasSugeridas={cenasSugeridas(imagens)}
          podeEditar={canEdit}
          podeAprovar={emRevisao}
          editarHref={enderecoDaLista(editar, { versao: atual.id === latest?.id ? undefined : atual.id, de, volta })}
          voltarHref={aqui}
          notaPrevia={NOTA_PREVIA}
        >
          {job.status === 'aprovado' && (
            <>
              <p className="notice notice--ok">
                {row.approvedVersionNumber ? `Versão ${row.approvedVersionNumber} aprovada` : 'Peça aprovada'}
                {job.approvedBy ? ` por ${job.approvedBy}` : ''}. Falta escolher o horário.
              </p>
              <AgendarForm jobId={job.id} label="Agendar" />
            </>
          )}
          {(job.status === 'agendado' || job.status === 'pausado') && (
            <p className="notice notice--ok">
              {job.status === 'pausado' ? 'Agendamento pausado' : 'Agendada'} para {row.scheduledLabel}.{' '}
              <Link href="/estudio/calendario">Abrir no calendário</Link>
            </p>
          )}
          <Envios publicacoes={row.publicacoes} />
          {atual.rejeicao && (
            <p role="status" className="notice notice--alerta">
              Versão {numeroAtual} rejeitada por {atual.rejeicao.por}.{emRevisao && ` A versão ${versions.length} continua em revisão.`} Motivo:{' '}
              {atual.rejeicao.motivo}
            </p>
          )}
          {row.rejeicao && atual.id !== latest?.id && (
            <p className="notice notice--alerta">
              Versão {versions.length} rejeitada por {row.rejeicao.por}. Motivo: {row.rejeicao.motivo}
            </p>
          )}
        </EditorDaPeca>
      ) : (
        <div className={styles.vazio}>
          <h2>{row.productName}</h2>
          <p>
            <span className={`badge ${job.status === 'falhou' ? 'badge--erro' : ''}`}>{row.statusLabel}</span>
          </p>
          <p>Esta tarefa ainda não tem versão gerada.</p>
        </div>
      )}
      {job.failureReason && <p className="notice notice--erro">{job.failureReason}</p>}

      {versions.length > 0 && (
        <section className={styles.secao} aria-labelledby="versoes-titulo">
          <h2 id="versoes-titulo">Versões</h2>
          <ul className={styles.versoes}>
            {lista.itens.map((v) => {
              const i = versions.indexOf(v);
              const mudou = mudancasDaVersao(job, v, product);
              const naTela = v.id === atual?.id;
              return (
                <li key={v.id} aria-current={naTela ? 'true' : undefined}>
                  <MiniaturaDaPeca foto={miniaturaDaVersao(job, v, product)} alt={`Versão ${i + 1} de ${row.productName}`} sizes="(min-width: 900px) 140px, 34vw" />
                  <div>
                    <h3>Versão {i + 1}</h3>
                    {v.id === job.approvedVersionId && <p className="badge badge--ok">Versão aprovada</p>}
                    <p>{v.caption}</p>
                    {v.rejeicao && (
                      <p>
                        <strong>Rejeitada</strong> por {v.rejeicao.por} em {formatDateTime(v.rejeicao.em)}. Motivo: {v.rejeicao.motivo}
                      </p>
                    )}
                    {v.texto && <p>Texto na peça: {v.texto}</p>}
                    {v.capa && <p>Capa: {v.capa}</p>}
                    {quadrosDaPeca(job.format, job.channels).map(
                      (q) =>
                        v.enquadramentos?.[q] && (
                          <p key={q}>
                            {QUADROS[q].rotulo}: {textoDoEnquadramento(v.enquadramentos[q])}
                          </p>
                        ),
                    )}
                    {v.duracaoSeg !== undefined && (
                      <p>
                        {v.duracaoSeg} segundos{v.ordemCenas?.length ? `, ${v.ordemCenas.length === 1 ? '1 cena' : `${v.ordemCenas.length} cenas`}` : ''}
                      </p>
                    )}
                    {v.titulo && (
                      <p>
                        Anúncio: {v.titulo}. {v.descricao} {v.chamada}: {v.paginaDestino}
                      </p>
                    )}
                    {mudou.length > 0 && <p>Mudou: {mudou.join(', ')}.</p>}
                    <p className={styles.miudo}>
                      {formatDateTime(v.createdAt)}
                      {v.editadaPor ? ` · Editada por ${v.editadaPor}` : ''}
                    </p>
                    {versions.length > 1 &&
                      (naTela ? (
                        <p className={styles.miudo}>Na tela agora</p>
                      ) : (
                        <Link href={enderecoDaLista(ficha, { versao: v.id, de, volta })} className={styles.link} aria-label={`Ver a versão ${i + 1}`}>
                          Ver esta versão
                        </Link>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <PaginasDaLista base={ficha} ancora="versoes-titulo" rotulo="Páginas de versões" escolhas={{ versao: atual?.id, de, volta }} pagina={lista.pagina} paginas={lista.paginas} />
        </section>
      )}

      {canRedo && (
        <section className={styles.secao} aria-labelledby="decisao-titulo">
          <h2 id="decisao-titulo">Refazer ou rejeitar</h2>
          <div className={styles.colunas}>
            <ActionForm
              action={refazerPeca}
              hidden={{ job: job.id }}
              label="Refazer"
              disabled={!regen.ok}
              pendingText="Gerando…"
              reason={regen.ok ? 'Gera outra versão e guarda a atual.' : regen.reason}
            />
            {emRevisao && atual && !atual.rejeicao && (
              <RejeitarForm key={atual.id} jobId={job.id} versaoId={atual.id} numero={numeroAtual} total={versions.length} />
            )}
          </div>
        </section>
      )}

      <section className={styles.secao} aria-labelledby="canais-titulo">
        <h2 id="canais-titulo">Para publicar</h2>
        <dl className={styles.dados}>
          {situations.map((s) => (
            <div key={s.channel}>
              <dt>{s.label}</dt>
              <dd>
                {s.connected ? 'Conectado.' : 'Não conectado.'}
                {s.pendencias.length > 0 && ` Falta: ${s.pendencias.join('; ')}.`}
              </dd>
            </div>
          ))}
          <div>
            <dt>Origem</dt>
            <dd>
              {row.origemLabel}
              {product && `, ${formatBRL(product.priceCents)}`}
              {latest?.disponibilidade !== undefined && `, ${latest.disponibilidade === 1 ? '1 unidade' : `${latest.disponibilidade} unidades`} ao gerar`}
              {latest?.link && `. Página: ${latest.link}`}
            </dd>
          </div>
          {semAutorizacao && (
            <div>
              <dt>Uso das fotos</dt>
              <dd>
                Nenhuma foto desta peça tem autorização registrada.{' '}
                {product && usuario.roles.includes('gestao') ? (
                  <>Antes de publicar, <Link href={`/admin/produtos/${product.id}#fotos`}>marque Uso autorizado em conteúdo nas fotos da peça</Link>.</>
                ) : 'Antes de publicar, peça à gestão para marcar Uso autorizado em conteúdo nas fotos da peça, em Produtos.'}
              </dd>
            </div>
          )}
        </dl>
        {exportar && exportVersion && (
          <p className={styles.acoes}>
            <a
              className="btn"
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(draftText(job, { name: row.productName, slug: product?.slug }, exportVersion, env))}`}
              download={`rascunho-${product?.slug ?? 'peca'}-versao-${versions.indexOf(exportVersion) + 1}.txt`}
            >
              Exportar rascunho
            </a>
            <span className={styles.miudo}>Baixa o texto da peça para levar ao canal. Exportar não publica.</span>
          </p>
        )}
      </section>
    </>
  );
}
