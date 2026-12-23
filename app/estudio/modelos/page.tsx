import { CONTENT_CHANNELS, CONTENT_FORMATS, FORMAT_LABEL, type ContentFormat } from '@/lib/services/content';
import { CHANNEL_LABEL } from '@/lib/domain/content';
import styles from '../estudio.module.css';

const USO: Record<ContentFormat, string> = {
  post: 'Imagem editorial com legenda curta, para feed.',
  video_vertical: 'Vídeo vertical para Instagram e TikTok, com capa e legenda.',
  anuncio: 'Criativo e texto para Google Ads e Meta Ads, com página de destino e público definidos.',
};

export default function ModelosPage() {
  return (
    <>
      <header className={styles.pageHead}>
        <h1>Modelos</h1>
        <p className="lead">Formatos e canais disponíveis. Os textos saem do nome, da categoria e do preço do produto, sem atributos ou ofertas inventados.</p>
      </header>

      <section aria-labelledby="formatos-titulo">
        <h2 id="formatos-titulo">Formatos</h2>
        <div className={styles.stack}>
          {CONTENT_FORMATS.map((f) => (
            <article key={f} className={styles.card} aria-labelledby={`fmt-${f}`}>
              <h3 id={`fmt-${f}`} className={styles.cardTitle}>
                {FORMAT_LABEL[f]}
              </h3>
              <p className={styles.caption}>{USO[f]}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="canais-modelo-titulo">
        <h2 id="canais-modelo-titulo">Canais</h2>
        <ul className={styles.checkList}>
          {CONTENT_CHANNELS.map((c) => (
            <li key={c}>{CHANNEL_LABEL[c]}</li>
          ))}
        </ul>
      </section>

      <section className={styles.section} aria-labelledby="pendencia-modelos-titulo">
        <h2 id="pendencia-modelos-titulo">Pendência</h2>
        <p className="notice notice--alerta">
          Modelos de legenda e de criativo ainda não foram aprovados pela equipe. Até lá, as legendas usam só nome, categoria e preço.
        </p>
      </section>
    </>
  );
}
