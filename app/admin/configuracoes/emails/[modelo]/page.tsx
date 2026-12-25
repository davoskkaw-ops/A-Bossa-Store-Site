import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { EmailEditor } from '@/components/admin/EmailEditor';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { HistoricoEmPaginas } from '@/components/admin/HistoricoEmPaginas';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { PreviaDoEmail } from '@/components/admin/PreviaDoEmail';
import { PageHead, Voltar } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { ehModeloDeEmail } from '@/lib/domain/textos-email';
import { doEditor, grupoDoEmail, situacaoDe } from '@/lib/services/textos';
import styles from '../../../admin.module.css';

export const metadata = { title: 'Editar e-mail' };

export default async function EditarEmail({ params, searchParams }: { params: Promise<{ modelo: string }>; searchParams: Promise<{ tela?: string; pagina?: string }> }) {
  await exigirGestao();
  const { modelo: chave } = await params;
  if (!ehModeloDeEmail(chave)) notFound();
  const { tela, pagina } = await searchParams;
  const modelo = MODELOS_DE_EMAIL.find((m) => m.chave === chave)!;
  const situacao = await read((s) => situacaoDe(s, grupoDoEmail(chave)));

  const base = `/admin/configuracoes/emails/${chave}`;

  return (
    <>
      <Voltar href={`/admin/configuracoes/emails?modelo=${chave}`}>E-mails da loja</Voltar>
      <PageHead titulo={modelo.rotulo} texto="Texto deste e-mail. O que você publicar vale para as próximas mensagens; as já preparadas não mudam." />
      <NavConfiguracoes atual="/admin/configuracoes/emails" />
      <EmailEditor modelo={chave} inicial={situacao.edicao} situacao={doEditor(situacao)} />

      <section aria-labelledby="previa-do-modelo" className={styles.secao}>
        <h2 id="previa-do-modelo">Prévia</h2>
        <PreviaDoEmail
          email={modelo.gerar(situacao.edicao)}
          computador={tela === 'computador'}
          href={(t) => {
            const q = new URLSearchParams({ ...(t === 'computador' ? { tela: t } : {}), ...(pagina ? { pagina } : {}) }).toString();
            return `${base}${q ? `?${q}` : ''}#previa`;
          }}
        >
          <p className={styles.nota}>
            {situacao.temRascunho ? 'Mostra o rascunho salvo.' : 'Mostra o texto que está em uso.'} Os dados do cliente e do pedido são de exemplo. Salve o rascunho para ver aqui o que você mudou.
          </p>
        </PreviaDoEmail>
      </section>

      <section aria-labelledby="historico" className={styles.secao}>
        <h2 id="historico">Histórico</h2>
        <HistoricoEmPaginas historico={situacao.historico} titulo="historico" base={base} query={tela === 'computador' ? { tela } : {}} pagina={pagina} />
      </section>
    </>
  );
}
