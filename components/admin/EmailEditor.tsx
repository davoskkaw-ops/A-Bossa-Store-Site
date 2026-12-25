'use client';

import styles from '@/app/admin/admin.module.css';
import type { ModeloDeEmail, TextoDeEmail } from '@/lib/data/types';
import { TextField } from '@/components/store/Field';
import { EMAILS_EDITAVEIS, entreChaves, LIMITES_DO_EMAIL, O_QUE_ENTRA } from '@/lib/domain/textos-email';
import { AreaField } from './campos';
import { BotoesDoTexto, SituacaoDoTexto, useTexto, type SituacaoDoEditor } from './PublicarTexto';

export function EmailEditor({ modelo, inicial, situacao }: {
  modelo: ModeloDeEmail;
  inicial: TextoDeEmail;
  situacao: SituacaoDoEditor;
}) {
  const { valor: v, editar, erros, acao, antiga, operar, quadro } = useTexto(`email:${modelo}`, inicial, situacao);
  const { marcadores, noAssunto, fixo, dicaDoFechamento } = EMAILS_EDITAVEIS[modelo];
  const campo = (c: keyof TextoDeEmail) => ({
    id: c,
    value: v[c],
    error: erros[c],
    maxLength: LIMITES_DO_EMAIL[c],
    onChange: (e: { target: { value: string } }) => editar({ [c]: e.target.value }, c),
  });
  return (
    <div ref={quadro}>
      <SituacaoDoTexto situacao={situacao} />
      <fieldset className={styles.fieldset} data-menor="true">
        <legend>Marcadores deste e-mail</legend>
        <p className="hint" style={{ margin: 0 }}>Escreva o marcador com as chaves; a loja troca pelo dado de cada cliente.</p>
        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
          {marcadores.map((m) => (
            <li key={m}>{entreChaves(m)}: {O_QUE_ENTRA[m]}{m === noAssunto ? ', obrigatório no assunto' : ''}.</li>
          ))}
        </ul>
      </fieldset>
      <div className={styles.formGrid} data-duas="">
        <TextField label="Assunto *" {...campo('assunto')} />
        <TextField label="Saudação *" {...campo('saudacao')} hint="Título grande no alto da mensagem." />
      </div>
      <AreaField label="Texto de abertura *" rows={3} {...campo('abertura')} />
      <AreaField label="Frase de fechamento" rows={2} {...campo('fechamento')} hint={dicaDoFechamento ?? 'Opcional. Aparece perto do fim, antes da ajuda.'} />
      <p className="hint">{fixo}</p>
      <BotoesDoTexto nome="modelo" situacao={situacao} previa="#previa" atual={`/admin/configuracoes/emails/${modelo}`} antiga={antiga} pendente={acao.pendente} aviso={acao.aviso} operar={(o) => operar(o, v)} />
    </div>
  );
}
