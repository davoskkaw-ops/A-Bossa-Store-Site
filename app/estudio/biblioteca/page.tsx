import { formatDateTime, libraryRows } from '@/lib/services/content';
import styles from '../estudio.module.css';

export default async function BibliotecaPage() {
  const rows = await libraryRows();

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Biblioteca</h1>
        <p className="lead">Peças e versões geradas, com produto, canal, data e número da versão.</p>
      </header>

      {rows.length === 0 ? (
        <p className={styles.empty}>Nenhuma peça ainda. Crie um conteúdo para começar.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Peças e versões da biblioteca</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Canal</th>
                <th scope="col" className="num">
                  Versão
                </th>
                <th scope="col">Criada em</th>
                <th scope="col">Situação da peça</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.versionId}>
                  <td className={styles.tableCell}>{r.productName}</td>
                  <td>{r.channelsLabel}</td>
                  <td className="num">v{r.versionNumber}</td>
                  <td>{formatDateTime(r.createdAt)}</td>
                  <td>{r.jobStatusLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
