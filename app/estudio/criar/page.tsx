import { CriarConteudoForm } from '@/components/studio/StudioForms';
import { listStudioProducts } from '@/lib/services/content';
import styles from '../estudio.module.css';

export default async function CriarConteudoPage() {
  const { publicados, arquivados } = await listStudioProducts();
  const comAviso = publicados.filter((p) => p.warnings.length > 0);

  return (
    <>
      <header className={styles.pageHead}>
        <h1>Criar conteúdo</h1>
        <p className="lead">
          Escolha o produto, os canais e o formato. A tarefa passa pela fila e pela geração e fica pronta para revisão. Nada é publicado
          nem anunciado daqui.
        </p>
      </header>

      {arquivados > 0 && (
        <p className="notice notice--alerta">
          {arquivados} produto(s) arquivado(s) não aparecem na lista e não geram conteúdo.
        </p>
      )}

      {comAviso.length > 0 && (
        <section className={styles.section} aria-labelledby="midia-titulo">
          <h2 id="midia-titulo">Avisos de mídia</h2>
          <ul className={styles.checkList}>
            {comAviso.map((p) => (
              <li key={p.id}>
                <strong>{p.name}:</strong> {p.warnings.join(' ')}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={styles.section} aria-labelledby="criar-titulo">
        <h2 id="criar-titulo">Nova tarefa</h2>
        {publicados.length === 0 ? (
          <p className={styles.empty}>Nenhum produto publicado. Publique um produto no painel de gestão para gerar conteúdo.</p>
        ) : (
          <CriarConteudoForm produtos={publicados.map((p) => ({ id: p.id, name: p.name }))} />
        )}
      </section>
    </>
  );
}
