// Prévia dos textos da loja antes da publicação: a página real, com o cabeçalho e o rodapé, mostrando o rascunho.
// Fica fora do grupo (loja) porque o rodapé daqui também recebe o rascunho, e em /admin porque só a gestão pode ver.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import cls from '@/components/admin/admin.module.css';
import { CascaDaLoja } from '@/components/site/CascaDaLoja';
import { PaginaAjuda } from '@/components/store/PaginaAjuda';
import { PaginaPolitica } from '@/components/store/PaginaPolitica';
import { PreviaDoAviso } from '@/components/store/PreviaDoAviso';
import { read } from '@/lib/data/repository';
import { isPolicySlug } from '@/lib/domain/textos-padrao';
import { envioDeEmailConfigurado } from '@/lib/integrations/email-preview';
import { AVISOS, emEdicao, LINKS, POLITICAS, situacaoDe, textosDaAjuda } from '@/lib/services/textos';

export const metadata: Metadata = { title: 'Prévia dos textos', robots: { index: false, follow: false } };

const BASE = '/admin/configuracoes/previa';

function Faixa({ temRascunho, grupo }: { temRascunho: boolean; grupo: string }) {
  return (
    <p className={cls.faixaDaPrevia}>
      <span>{temRascunho ? 'Prévia do rascunho. Só a gestão vê esta página.' : 'Não há rascunho salvo: este é o conteúdo que está na loja.'}</span>
      <Link href={`/admin/configuracoes/textos?grupo=${grupo}`}>Voltar à edição</Link>
    </p>
  );
}

export default async function PreviaDosTextos({ params }: { params: Promise<{ pagina: string }> }) {
  await exigirGestao();
  const { pagina } = await params;
  if (pagina === 'links') {
    const { rascunho, temRascunho, textos } = await read((s) => ({
      rascunho: emEdicao(s, LINKS),
      temRascunho: situacaoDe(s, LINKS).temRascunho,
      textos: textosDaAjuda(s, 'links'),
    }));
    return (
      <CascaDaLoja rascunho={rascunho}>
        <Faixa temRascunho={temRascunho} grupo="links" />
        <PaginaAjuda {...textos} />
      </CascaDaLoja>
    );
  }
  if (pagina === 'avisos') {
    const { textos, temRascunho } = await read((s) => ({ textos: emEdicao(s, AVISOS), temRascunho: situacaoDe(s, AVISOS).temRascunho }));
    return (
      <CascaDaLoja>
        <Faixa temRascunho={temRascunho} grupo="avisos" />
        <PreviaDoAviso textos={textos} envioDeEmail={envioDeEmailConfigurado(process.env)} />
      </CascaDaLoja>
    );
  }
  if (pagina !== 'ajuda' && !isPolicySlug(pagina)) notFound();
  const { temRascunho, textos } = await read((s) => ({ temRascunho: situacaoDe(s, POLITICAS).temRascunho, textos: textosDaAjuda(s, 'politicas') }));
  return (
    <CascaDaLoja>
      <Faixa temRascunho={temRascunho} grupo="politicas" />
      {pagina === 'ajuda' ? <PaginaAjuda {...textos} /> : <PaginaPolitica slug={pagina} politicas={textos.politicas} base={BASE} ajuda={`${BASE}/ajuda`} />}
    </CascaDaLoja>
  );
}
