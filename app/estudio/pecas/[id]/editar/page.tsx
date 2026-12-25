import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EditorDaPeca } from '@/components/studio/EditorDaPeca';
import { canEditVersion } from '@/lib/domain/content';
import { enderecoDaLista } from '@/lib/domain/listas';
import { findJob, JOB_STATUS_LABEL, toJobRow } from '@/lib/services/content';
import { baseDoEditor, cenasSugeridas, fotoDaVersao, imagensDoEditor } from '../../../dados';
import styles from '../../../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

// Editor da peça (EST-13/EST-14). Só edita peças prontas para revisão; cada salvamento cria nova versão.
export default async function EditarPecaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ versao?: string; de?: string; volta?: string }>;
}) {
  await requireRole(['estudio'], '/estudio');
  const [{ id }, { versao, de, volta }] = await Promise.all([params, searchParams]);
  const found = await findJob(id);
  if (!found) notFound();
  const { job, product } = found;
  const row = toJobRow(job, product?.name ?? 'Produto removido');
  const gate = canEditVersion(job.status);
  const base = job.versions.find((v) => v.id === versao) ?? job.versions[job.versions.length - 1];
  // A ficha continua sabendo de que lista a peça foi aberta.
  const voltar = enderecoDaLista(`/estudio/aprovacoes/${encodeURIComponent(job.id)}`, { de, volta });
  const editar = enderecoDaLista(`/estudio/pecas/${encodeURIComponent(job.id)}/editar`, { de, volta });

  if (!gate.ok || !base || !product) {
    return (
      <>
        <header className={styles.topo}>
          <h1 className={styles.titulo}>Editar peça</h1>
        </header>
        <div className={styles.vazio}>
          <h2>{row.productName}</h2>
          <p>
            {!product
              ? 'O produto desta peça não existe mais. Não é possível editar.'
              : !base
                ? 'Esta tarefa ainda não tem versão para editar.'
                : `${gate.reason} Situação atual: ${JOB_STATUS_LABEL[job.status].toLowerCase()}.`}
          </p>
          <p>
            <Link href={voltar} className="btn">
              Voltar à revisão
            </Link>
          </p>
        </div>
      </>
    );
  }

  const src = fotoDaVersao(job, base, product);
  const imagens = imagensDoEditor(product, src);
  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Editar peça</h1>
      </header>
      <EditorDaPeca
        modo="edicao"
        jobId={job.id}
        nome={product.name}
        situacao={row.statusLabel}
        pronta
        base={baseDoEditor(job, base, imagens, src)}
        imagens={imagens}
        cenasSugeridas={cenasSugeridas(imagens)}
        podeEditar
        podeAprovar={false}
        editarHref={editar}
        voltarHref={voltar}
        notaPrevia="A prévia mostra o resultado antes de salvar. Salvar cria uma nova versão e guarda as anteriores. O arquivo final ainda não é gerado aqui."
      />
    </>
  );
}
