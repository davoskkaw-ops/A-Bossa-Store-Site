import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { Badge, Historico, PageHead, Voltar } from '@/components/admin/ui';
import { srcPrincipal } from '@/lib/domain/fotos';
import styles from '../../../admin.module.css';
import { LookEditor } from '@/components/admin/LookEditor';
import { OutraVersao } from '@/components/admin/OutraVersao';
import type { LookVersao } from '@/lib/data/types';
import { read } from '@/lib/data/repository';
import { coresDaPeca, historicoDe, publicacaoRecusada, temVersaoAnterior, ultimaReposicao, versaoGravadaDoLook } from '@/lib/services/admin-catalog';

export const metadata = { title: 'Editor de look' };

const versao = ({ title, alt, hotspots, frame, frameMobile }: LookVersao): LookVersao =>
  structuredClone({ title, alt, hotspots, frame, frameMobile });

export default async function EditorLook({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await exigirGestao();
  const v = await read((s) => {
    const look = s.looks.find((l) => l.id === id);
    if (!look) return null;
    return {
      look: {
        id: look.id,
        src: look.src,
        published: look.published,
        edicao: versao(look.draft ?? look),
        gravada: versao(look),
        temRascunho: !!look.draft,
      },
      produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status, src: srcPrincipal(p.images), cores: coresDaPeca(p) })),
      historico: historicoDe(s, `Look ${look.id}:`),
      temVersao: temVersaoAnterior(s, `Look ${look.id}:`),
      reposicao: ultimaReposicao(s, `Look ${look.id}:`),
      versao: versaoGravadaDoLook(look),
      recusa: publicacaoRecusada(s, `Look ${look.id}:`),
    };
  });
  if (!v) notFound();

  return (
    <>
      <Voltar href="/admin/vitrine">Vitrine</Voltar>
      <PageHead titulo={v.look.edicao.title} texto="Toque na foto para marcar uma peça. As posições também podem ser ajustadas pelos campos.">
        <Badge tom={v.look.published ? 'ok' : 'neutro'}>{v.look.published ? 'Publicado' : 'Rascunho'}</Badge>
        {v.look.temRascunho ? <Badge tom="alerta">Rascunho pendente</Badge> : null}
      </PageHead>
      {v.recusa && v.look.temRascunho ? <OutraVersao mudanca={v.recusa} oque="este look" /> : null}
      <LookEditor look={v.look} produtos={v.produtos} temVersao={v.temVersao} reposicao={v.reposicao} versao={v.versao} recusa={v.recusa} />
      <section className={styles.secao} aria-labelledby="historico-look">
        <h2 id="historico-look">Histórico</h2>
        <Historico itens={v.historico} />
      </section>
    </>
  );
}
