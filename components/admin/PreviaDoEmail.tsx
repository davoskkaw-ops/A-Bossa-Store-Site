import Link from 'next/link';
import type { ReactNode } from 'react';
import cls from '@/app/admin/configuracoes/emails/emails.module.css';
import styles from '@/app/admin/admin.module.css';
import type { ModeloEmail } from '@/lib/services/email-moldura';

/** A mensagem como o cliente recebe, no celular ou no computador, ao lado da versão em texto simples. */
export function PreviaDoEmail({ email, computador, href, children }: {
  email: ModeloEmail;
  computador: boolean;
  /** Endereço da mesma prévia em cada tamanho. */
  href: (tela: 'celular' | 'computador') => string;
  children: ReactNode;
}) {
  return (
    <section id="previa" aria-labelledby="previa-titulo" className={cls.previa}>
      <div>
        <h3 id="previa-titulo">{email.assunto}</h3>
        {children}
      </div>
      <div className={cls.versoes}>
        <div>
          <nav aria-label="Tamanho da prévia" className={styles.navRow}>
            <Link href={href('celular')} aria-current={computador ? undefined : 'true'}>No celular</Link>
            <Link href={href('computador')} aria-current={computador ? 'true' : undefined}>No computador</Link>
          </nav>
          {/* Sem permissões: a prévia não executa nada e os links dela não saem do quadro. */}
          <iframe title={`Prévia do e-mail: ${email.assunto}`} srcDoc={email.html} sandbox="" className={cls.quadro} data-tela={computador ? 'computador' : 'celular'} />
        </div>
        <div>
          <h4 className={cls.rotulo}>Versão em texto simples</h4>
          <pre className={cls.texto} tabIndex={0} aria-label="Versão em texto simples">{email.texto}</pre>
        </div>
      </div>
    </section>
  );
}
