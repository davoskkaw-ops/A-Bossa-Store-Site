'use client';

import type { TextosDoAviso } from '@/lib/data/types';
import { LIMITES } from '@/lib/domain/textos';
import { AreaField } from './campos';
import { BotoesDoTexto, SituacaoDoTexto, useTexto, type SituacaoDoEditor } from './PublicarTexto';

export function AvisosEditor({ inicial, situacao }: {
  inicial: TextosDoAviso;
  situacao: SituacaoDoEditor;
}) {
  const { valor: v, editar, erros, acao, antiga, operar, quadro } = useTexto('avisos', inicial, situacao);
  return (
    <div ref={quadro}>
      <SituacaoDoTexto situacao={situacao} />
      <AreaField id="autorizacao" label="Frase de autorização *" rows={2} value={v.autorizacao} error={erros.autorizacao} maxLength={LIMITES.autorizacao} onChange={(e) => editar({ autorizacao: e.target.value }, 'autorizacao')} hint="Aparece ao lado da caixa de marcar em Avisar quando voltar. Cada pedido guarda a frase que a pessoa aceitou." />
      <AreaField id="confirmacao" label="Mensagem de confirmação *" rows={2} value={v.confirmacao} error={erros.confirmacao} maxLength={LIMITES.confirmacao} onChange={(e) => editar({ confirmacao: e.target.value }, 'confirmacao')} hint="Aparece depois do pedido, antes da opção e do e-mail informados." />
      <BotoesDoTexto
        nome="avisos"
        situacao={situacao}
        previa="/admin/configuracoes/previa/avisos"
        atual="/admin/configuracoes/textos?grupo=avisos"
        antiga={antiga}
        pendente={acao.pendente}
        aviso={acao.aviso}
        operar={(o) => operar(o, v)}
      />
    </div>
  );
}
