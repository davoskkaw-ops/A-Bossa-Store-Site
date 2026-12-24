import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { Badge, Historico, Miniatura, PageHead } from '@/components/admin/ui';
import { HeroEditor } from '@/components/admin/HeroEditor';
import { avisosLook, historicoDe, publicacaoRecusada, temVersaoAnterior, ultimaReposicao, versaoDaAbertura } from '@/lib/services/admin-catalog';
import { read } from '@/lib/data/repository';
import { avisosDaAbertura, recorteDaPeca, textoDaPeca } from '@/lib/domain/abertura';
import { FotoPeca } from '@/components/ui/FotoPeca';
import { posicaoFotoDe } from '@/lib/domain/framing';
import type { HeroMoment } from '@/lib/data/types';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Vitrine' };

const editavel = (h: HeroMoment) => ({ id: h.id, productId: h.productId, alt: h.alt, enquadramento: posicaoFotoDe(h.objectPosition) });

export default async function Vitrine() {
  await exigirGestao();
  const dados = await read((s) => ({
    momentos: (s.heroDraft ?? s.hero).map(editavel),
    naLoja: s.hero.map(editavel),
    temRascunho: !!s.heroDraft,
    temVersao: temVersaoAnterior(s, 'Vitrine:'),
    reposicao: ultimaReposicao(s, 'Vitrine:'),
    versao: versaoDaAbertura(s),
    recusa: publicacaoRecusada(s, 'Vitrine:'),
    avisos: avisosDaAbertura(s),
    historico: historicoDe(s, 'Vitrine:'),
    produtos: s.products.map((p) => ({ id: p.id, name: p.name, status: p.status, recorte: recorteDaPeca(s, p), texto: textoDaPeca(s, p) })),
    looks: s.looks.map((l) => ({
      id: l.id,
      title: l.title,
      src: l.src,
      alt: l.alt,
      publicado: l.published,
      temRascunho: !!l.draft,
      numeros: l.hotspots.length,
      avisos: avisosLook(l.hotspots, s.products).length,
    })),
  }));

  return (
    <>
      <PageHead titulo="Vitrine" />

      <section aria-labelledby="abertura-titulo" className={styles.secao} style={{ marginTop: 0 }}>
        <h2 id="abertura-titulo">Abertura</h2>
        <HeroEditor
          momentos={dados.momentos}
          naLoja={dados.naLoja}
          produtos={dados.produtos}
          temRascunho={dados.temRascunho}
          temVersao={dados.temVersao}
          reposicao={dados.reposicao}
          versao={dados.versao}
          recusa={dados.recusa}
          avisos={dados.avisos}
        />
        <h3 style={{ marginTop: 32 }}>Histórico da abertura</h3>
        <Historico itens={dados.historico} />
      </section>

      <section aria-labelledby="looks-titulo" className={styles.secao}>
        <h2 id="looks-titulo">Looks</h2>
        <ul className={styles.looks}>
          {dados.looks.map((l) => (
            <li key={l.id}>
              <Link href={`/admin/vitrine/looks/${l.id}`} className={styles.look}>
                {l.src ? <FotoPeca src={l.src} alt={l.alt} proporcao="3 / 4" sizes="(min-width: 1180px) 22vw, 45vw" /> : <Miniatura />}
                <span>
                  <span className={styles.pecaNome}>{l.title}</span>
                  <span className={styles.sub}>{l.numeros} {l.numeros === 1 ? 'peça marcada' : 'peças marcadas'}</span>
                </span>
                <span className={styles.selos}>
                  <Badge tom={l.publicado ? 'ok' : 'neutro'}>{l.publicado ? 'Publicado' : 'Rascunho'}</Badge>
                  {l.temRascunho ? <Badge tom="alerta">Rascunho pendente</Badge> : null}
                  {l.avisos > 0 ? <Badge tom="alerta">{l.avisos} {l.avisos === 1 ? 'aviso' : 'avisos'}</Badge> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
