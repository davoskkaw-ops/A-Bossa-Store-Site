import { read } from '@/lib/data/repository';
import { FilaVideo } from '@/components/conteudo/FilaVideo';

export const metadata = { title: 'Fila de vídeo' };

export default async function FilaPage() {
  const jobs = await read((s) => s.socialJobs ?? []);
  return (
    <>
      <h1 className="h1">Fila de vídeo</h1>
      <p>Acompanhe progresso, falha e nova tentativa. O aviso de pronto só aparece depois que o arquivo existe.</p>
      <FilaVideo jobs={jobs} />
    </>
  );
}
