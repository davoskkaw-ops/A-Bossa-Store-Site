import Link from 'next/link';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { CHANNEL_LABEL } from '@/lib/domain/content';
import { CONTENT_CHANNELS, FORMAT_LABEL, type ContentFormat } from '@/lib/services/content';
import styles from '../estudio.module.css';
import { requireRole } from '@/lib/auth/session';

const MODELOS: { formato: ContentFormat; proporcao: string; uso: string; foto: string; foco?: string }[] = [
  {
    formato: 'video_vertical',
    proporcao: '9 / 16',
    uso: 'Sequência de fotos para Instagram e TikTok, com capa, legenda e duração. Quadro de 9:16.',
    foto: '/fotos/vestido-midi/corpo',
  },
  { formato: 'post', proporcao: '4 / 5', uso: 'Uma foto com legenda curta, para o feed. Quadro de 4:5.', foto: '/fotos/camisa-de-linho/corpo', foco: '50% 20%' },
  {
    formato: 'anuncio',
    proporcao: '1 / 1',
    uso: 'Foto, título, descrição e página de destino, para Google Ads e Meta Ads. Quadro de 1:1.',
    foto: '/fotos/bolsa-de-couro/frente',
  },
];

export default async function ModelosPage() {
  await requireRole(['estudio'], '/estudio');
  return (
    <>
      <header className={styles.topo}>
        <h1 className={styles.titulo}>Modelos</h1>
      </header>
      <p className={styles.apoio}>Os textos saem do nome, da categoria e do preço da peça, sem inventar atributos ou ofertas.</p>

      <ul className={styles.modelos}>
        {MODELOS.map((m) => (
          <li key={m.formato}>
            <div className={styles.modeloQuadro}>
              <FotoPeca src={m.foto} alt={`Exemplo de ${FORMAT_LABEL[m.formato].toLowerCase()}`} proporcao={m.proporcao} foco={m.foco} sizes="(min-width: 900px) 26vw, 80vw" />
            </div>
            <h2>{FORMAT_LABEL[m.formato]}</h2>
            <p>{m.uso}</p>
            <Link href={`/estudio/criar?formato=${m.formato}#criar-titulo`} className={styles.link} aria-label={`Usar o modelo ${FORMAT_LABEL[m.formato].toLowerCase()}`}>
              Usar este modelo
            </Link>
          </li>
        ))}
      </ul>

      <section className={styles.secao} aria-labelledby="canais-modelo-titulo">
        <h2 id="canais-modelo-titulo">Canais</h2>
        <p>{CONTENT_CHANNELS.map((c) => CHANNEL_LABEL[c]).join(', ')}.</p>
        <p className={styles.miudo}>Os modelos de legenda ainda esperam a aprovação da equipe.</p>
      </section>
    </>
  );
}
