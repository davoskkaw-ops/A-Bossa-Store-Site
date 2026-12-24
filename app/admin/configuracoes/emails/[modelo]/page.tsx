import { notFound } from 'next/navigation';
import { exigirGestao } from '@/components/admin/access';
import { EmailEditor } from '@/components/admin/EmailEditor';
import { MODELOS_DE_EMAIL } from '@/components/admin/emails-exemplo';
import { NavConfiguracoes } from '@/components/admin/NavConfiguracoes';
import { PreviaDoEmail } from '@/components/admin/PreviaDoEmail';
import { Historico, PageHead, Voltar } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { ehModeloDeEmail } from '@/lib/domain/textos-email';
import { grupoDoEmail, situacaoDe } from '@/lib/services/textos';
import styles from '../../../admin.module.css';

export const metadata = { title: 'Editar e-mail' };

export default async function EditarEmail({ params, searchParams }: { params: Promise<{ modelo: string }>; searchParams: Promise<{ tela?: string }> }) {
  await exigirGestao();
  const { modelo: chave } = await params;
  if (!ehModeloDeEmail(chave)) notFound();
  const { tela } = await searchParams;
  const modelo = MODELOS_DE_EMAIL.find((m) => m.chave === chave)!;
  const situacao = await read((s) => situacaoDe(s, grupoDoEmail(chave)));

  return (
    <>
      <Voltar href={`/admin/configuracoes/emails?modelo=${chave}`}>E-mails da loja</Voltar>
      <PageHead titulo={modelo.rotulo} texto="Texto deste e-mail. O que você publicar vale para as próximas mensagens; as já preparadas não mudam." />
      <NavConfiguracoes atual="/admin/configuracoes/emails" />
      <EmailEditor modelo={chave} inicial={situacao.edicao} reposicao={situacao.reposicao} temRascunho={situacao.temRascunho} temVersao={situacao.temVersao} />

      <section aria-labelledby="previa-do-modelo" className={styles.secao}>
        <h2 id="previa-do-modelo">Prévia</h2>
        <PreviaDoEmail
          email={modelo.gerar(situacao.edicao)}
          computador={tela === 'computador'}
          href={(t) => `/admin/configuracoes/emails/${chave}${t === 'computador' ? '?tela=computador' : ''}#previa`}
        >
          <p className={styles.nota}>
            {situacao.temRascunho ? 'Mostra o rascunho salvo.' : 'Mostra o texto que está em uso.'} Os dados do cliente e do pedido são de exemplo. Salve o rascunho para ver aqui o que você mudou.
          </p>
        </PreviaDoEmail>
      </section>

      <section aria-labelledby="historico" className={styles.secao}>
        <h2 id="historico">Histórico</h2>
        <Historico itens={situacao.historico} />
      </section>
    </>
  );
}
