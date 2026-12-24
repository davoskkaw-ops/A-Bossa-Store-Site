import Link from 'next/link';
import { criarConteudo } from '@/app/actions/estudio';
import { Icone, MarcaCanal, type NomeIcone } from '@/components/studio/Icones';
import { cenasDaPrevia, PreviaDoCanal, tipoDePrevia } from '@/components/studio/PreviaDoCanal';
import { ActionForm, CriarConteudoForm, OrigemDaPeca } from '@/components/studio/StudioForms';
import type { ContentChannel, ContentJob, ContentVersion, Product } from '@/lib/data/types';
import { canEditCampaign } from '@/lib/domain/content';
import { formatBRL } from '@/lib/domain/money';
import { fotoPrincipal } from '@/lib/domain/fotos';
import { periodoDaCampanha } from '@/lib/services/campaigns';
import { isContentFormat, JOB_STATUS_LABEL, listCampaignOrigins, mediaWarnings } from '@/lib/services/content';
import { baseDoEditor, dadosDaCriacao, DURACAO_SUGERIDA, fotoDaVersao, fotoDeConteudo, fotoDeDetalhe, imagensDoEditor } from '../dados';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

interface Grupo {
  id: string;
  nome: string;
  detalhe: string;
  canais: ContentChannel[];
  formato: ContentJob['format'];
}

const GRUPOS: Grupo[] = [
  { id: 'social', nome: 'Instagram e TikTok', detalhe: 'Vídeo vertical (Reels)', canais: ['instagram', 'tiktok'], formato: 'video_vertical' },
  { id: 'google', nome: 'Google Ads', detalhe: 'Anúncio de pesquisa', canais: ['google_ads'], formato: 'anuncio' },
  { id: 'meta', nome: 'Meta Ads', detalhe: 'Instagram e Facebook', canais: ['meta_ads'], formato: 'anuncio' },
];

/** Foto do cartão: a mesma que a revisão mostra. No vídeo, a da primeira cena. */
function fotoDoCartao(job: ContentJob, versao: ContentVersion, peca: Product): string | undefined {
  const src = fotoDaVersao(job, versao, peca);
  if (job.format !== 'video_vertical') return src;
  const imagens = imagensDoEditor(peca, src);
  const base = baseDoEditor(job, versao, imagens, src);
  return cenasDaPrevia(base.cenas, imagens, base.imagem)[0]?.src ?? src;
}

function Cartao({ grupo, job, peca }: { grupo: Grupo; job?: ContentJob; peca: Product }) {
  const versao = job ? (job.versions.find((v) => v.id === job.approvedVersionId) ?? job.versions[job.versions.length - 1]) : undefined;
  const sugerida = grupo.id === 'meta' ? fotoDeDetalhe(peca)?.src : fotoDeConteudo(peca)?.src;
  const formato = job?.format ?? grupo.formato;
  const tipo = tipoDePrevia(grupo.canais[0], formato);
  const video = tipo === 'video';
  const href = job ? `/estudio/aprovacoes/${encodeURIComponent(job.id)}` : undefined;
  const segundos = versao?.duracaoSeg ?? DURACAO_SUGERIDA;
  const previa = (
    <PreviaDoCanal
      tipo={tipo}
      src={(job && versao ? fotoDoCartao(job, versao, peca) : undefined) ?? sugerida}
      alt={`${grupo.nome}: prévia com ${peca.name}`}
      titulo={versao?.titulo ?? peca.name}
      descricao={versao?.descricao}
      texto={video ? versao?.capa || versao?.texto : versao?.texto || versao?.capa}
      sizes="(min-width: 1000px) 30vw, 90vw"
      priority={video}
      className={tipo === 'pesquisa' ? styles.anuncioNoCartao : ''}
    />
  );

  const midia =
    tipo === 'pesquisa' ? (
      previa
    ) : (
      <div className={styles.midia}>
        {previa}
        {video && (
          <>
            {href && (
              <Link href={href} className={styles.tocar} aria-label={`Abrir a prévia do vídeo de ${peca.name}`}>
                <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
                  <path d="M7 4v16l13-8z" />
                </svg>
              </Link>
            )}
            <span className={styles.duracao}>0:{String(segundos % 60).padStart(2, '0')}</span>
          </>
        )}
      </div>
    );

  return (
    <article className={styles.cartao} aria-labelledby={`grupo-${grupo.id}`}>
      <header>
        <span className={styles.marcas}>
          {grupo.canais.map((c) => (
            <MarcaCanal key={c} canal={c} />
          ))}
        </span>
        <div>
          <h3 id={`grupo-${grupo.id}`}>{grupo.nome}</h3>
          <p>{grupo.detalhe}</p>
        </div>
      </header>
      {midia}
      <footer>
        {job && href ? (
          <>
            <span>
              {JOB_STATUS_LABEL[job.status]}
              {job.versions.length > 0 && ` · versão ${job.versions.length}`}
            </span>
            <Link href={href} className={styles.link} aria-label={`Revisar ${grupo.nome}`}>
              {job.status === 'pronto_para_revisao' ? 'Revisar' : 'Abrir'}
            </Link>
          </>
        ) : (
          <>
            <span>Ainda não gerado</span>
            <ActionForm
              action={criarConteudo}
              hidden={{ origem: 'produto', produto: peca.id, formato: grupo.formato, canais: grupo.canais }}
              label="Gerar"
              variant="link"
              pendingText="Gerando…"
            />
          </>
        )}
      </footer>
    </article>
  );
}

export default async function CriarConteudoPage({ searchParams }: { searchParams: Promise<{ peca?: string; formato?: string }> }) {
  await requireRole(['estudio'], '/estudio');
  const [{ peca: pedida, formato }, { pecas, jobs, campanhas }, origens] = await Promise.all([searchParams, dadosDaCriacao(), listCampaignOrigins()]);
  const peca = pecas.find((p) => p.id === pedida) ?? pecas.find((p) => p.id === jobs[0]?.productId) ?? pecas[0];

  if (!peca) {
    return (
      <>
        <header className={styles.topo}>
          <h1 className={styles.titulo}>Criação automática</h1>
        </header>
        <p className={styles.nada}>Nenhuma peça publicada. Publique uma peça no painel de gestão para gerar conteúdo.</p>
      </>
    );
  }

  const daPeca = jobs.filter((j) => j.productId === peca.id && j.versions.length > 0);
  const campanha = campanhas.find((c) => c.productId === peca.id);
  const ativas = campanhas.filter((c) => c.status === 'ativa').length;
  const novaCampanha = `/estudio/campanhas?peca=${encodeURIComponent(peca.id)}#nova-campanha`;
  const daCampanha = campanha ? `/estudio/campanhas/${encodeURIComponent(campanha.id)}` : novaCampanha;
  const editavel = campanha !== undefined && canEditCampaign(campanha.status).ok;
  // "Definir" abre o campo na campanha que já existe. Sem campanha, abre o formulário de uma nova.
  const ajuste = (icone: NomeIcone, rotulo: string, valor: string | undefined, campo: string, parte = '') => ({
    icone,
    rotulo,
    valor: valor ?? (campanha && !editavel ? 'Não definido' : undefined),
    href: !campanha ? novaCampanha : !valor && editavel ? `${daCampanha}?editar=${campo}#editar` : `${daCampanha}${parte}`,
  });
  const ajustes = [
    ajuste('publico', 'Público', campanha?.audience || undefined, 'publico'),
    ajuste('moedas', 'Orçamento', campanha && campanha.dailyBudgetCents > 0 ? `${formatBRL(campanha.dailyBudgetCents)} por dia` : undefined, 'orcamento', '#verba'),
    ajuste('calendario', 'Período', campanha?.startAt || campanha?.endAt ? periodoDaCampanha(campanha) : undefined, 'inicio'),
  ];
  const avisos = mediaWarnings(peca);

  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Criação automática</h1>
      </header>

      <OrigemDaPeca
        peca={{ id: peca.id, name: peca.name }}
        foto={fotoPrincipal(peca.images)?.src}
        pecas={pecas.map((p) => ({ id: p.id, name: p.name, src: fotoPrincipal(p.images)?.src }))}
      />

      <section className={styles.pronto} aria-labelledby="pronto-titulo">
        <h2 id="pronto-titulo">Pronto para revisão</h2>
        <div className={styles.cartoes}>
          {GRUPOS.map((g) => (
            <Cartao key={g.id} grupo={g} peca={peca} job={daPeca.find((j) => j.channels.some((c) => g.canais.includes(c)))} />
          ))}
        </div>
      </section>

      <ul className={styles.ajustes} aria-label="Dados da campanha">
        {ajustes.map((a) => (
          <li key={a.rotulo}>
            <Icone nome={a.icone} />
            <span>
              <strong>{a.rotulo}</strong>
              {a.valor && <span>{a.valor}</span>}
            </span>
            <Link href={a.href} aria-label={`${a.valor ? 'Ver' : 'Definir'} ${a.rotulo.toLowerCase()}`}>
              {a.valor ? 'Ver' : 'Definir'}
              <Icone nome="baixo" />
            </Link>
          </li>
        ))}
      </ul>

      <div className={styles.fecho}>
        <p>
          <strong>Rascunhos</strong> · {ativas === 0 ? 'Nenhuma campanha ativa' : ativas === 1 ? '1 campanha ativa' : `${ativas} campanhas ativas`}
        </p>
        <Link href="/estudio/campanhas" className="btn btn--primary">
          Revisar campanhas
          <Icone nome="seta" />
        </Link>
      </div>

      <section className={styles.secao} aria-labelledby="criar-titulo">
        <h2 id="criar-titulo">Escolher canais e formato</h2>
        <p className={styles.apoio}>
          Gere uma peça só, ou parta de uma campanha. A geração é simulada: monta a legenda e a prévia com os dados e as fotos da loja. Nada
          é publicado nem anunciado daqui.
        </p>
        {avisos.length > 0 && (
          <details className={styles.abre}>
            <summary>
              Avisos sobre as fotos de {peca.name}
              <Icone nome="baixo" />
            </summary>
            <ul className={styles.textos}>
              {avisos.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </details>
        )}
        <CriarConteudoForm
          produtos={pecas.map((p) => ({ id: p.id, name: p.name }))}
          campanhas={origens}
          produtoInicial={peca.id}
          formatoInicial={formato && isContentFormat(formato) ? formato : ''}
        />
      </section>
    </>
  );
}
