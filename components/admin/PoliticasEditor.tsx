'use client';

import { useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { SelectField, TextField } from '@/components/store/Field';
import { LIMITES, PAGINAS_DE_POLITICA, type PoliticasInput } from '@/lib/domain/textos';
import { PERGUNTA_DE_PAGAMENTO, POLITICAS_PADRAO, type PolicySlug } from '@/lib/domain/textos-padrao';
import type { PerguntaFrequente } from '@/lib/data/types';
import { AreaField } from './campos';
import { BotoesDoTexto, SituacaoDoTexto, useTexto, type SituacaoDoEditor } from './PublicarTexto';

const AJUDA = 'ajuda';

export function PoliticasEditor({ inicial, situacao, respostaDePagamento }: {
  inicial: PoliticasInput;
  situacao: SituacaoDoEditor;
  /** Montada com a lista de meios que está na loja. */
  respostaDePagamento: string;
}) {
  const { valor: v, editar, erros, acao, antiga, operar, quadro } = useTexto('politicas', inicial, situacao);
  const [pagina, setPagina] = useState<PolicySlug | typeof AJUDA>(PAGINAS_DE_POLITICA[0]);

  const politica = (slug: PolicySlug, patch: Partial<{ title: string; texto: string }>, campo: string) =>
    editar({ politicas: { ...v.politicas, [slug]: { ...v.politicas[slug], ...patch } } }, campo);
  const perguntas = (lista: PerguntaFrequente[], campo = 'perguntas') => editar({ perguntas: lista }, campo);
  const alterar = (i: number, patch: Partial<PerguntaFrequente>, campo: string) => perguntas(v.perguntas.map((p, j) => (j === i ? { ...p, ...patch } : p)), campo);
  const mover = (i: number, d: -1 | 1) => {
    const lista = [...v.perguntas];
    [lista[i], lista[i + d]] = [lista[i + d], lista[i]];
    perguntas(lista);
  };
  const incluir = () => {
    const id = `p${Date.now().toString(36)}`;
    perguntas([...v.perguntas, { id, question: '', answer: '' }]);
    requestAnimationFrame(() => document.getElementById(`pergunta-${id}-pergunta`)?.focus());
  };
  /** O erro pode estar numa página que não está aberta: ela abre antes de o foco ir para o campo. */
  const abrirOErro = (e: Record<string, string>) => {
    const chaves = Object.keys(e);
    const donas = [...PAGINAS_DE_POLITICA.filter((s) => chaves.some((c) => c.startsWith(`${s}-`))), ...(chaves.some((c) => c.startsWith('pergunta')) ? [AJUDA as typeof AJUDA] : [])];
    if (!donas.includes(pagina as never) && donas[0]) setPagina(donas[0]);
  };

  return (
    <div ref={quadro}>
      <SituacaoDoTexto situacao={situacao} />
      <div className={styles.formGrid} data-duas="">
        <SelectField id="pagina-em-edicao" label="Página em edição" value={pagina} onChange={(e) => setPagina(e.target.value as typeof pagina)} hint="O que você escrever em uma página continua aqui ao trocar para outra.">
          {PAGINAS_DE_POLITICA.map((s) => <option key={s} value={s}>{POLITICAS_PADRAO[s].title}</option>)}
          <option value={AJUDA}>Perguntas frequentes</option>
        </SelectField>
      </div>

      {pagina === AJUDA ? (
        <>
          <ol className={cls.itens} aria-label="Perguntas frequentes, na ordem de exibição">
            {v.perguntas.map((p, i) => {
              const id = `pergunta-${p.id}`;
              const nome = p.question.trim() || `pergunta ${i + 1}`;
              const dePagamento = p.id === PERGUNTA_DE_PAGAMENTO;
              return (
                <li key={p.id} className={cls.item}>
                  <TextField id={`${id}-pergunta`} label={`Pergunta ${i + 1} *`} value={p.question} error={erros[`${id}-pergunta`]} maxLength={LIMITES.pergunta} onChange={(e) => alterar(i, { question: e.target.value }, `${id}-pergunta`)} />
                  {dePagamento ? (
                    <p className={cls.aviso}>
                      {respostaDePagamento}
                      <span className="hint" style={{ display: 'block' }}>Esta resposta vem da lista de meios de pagamento e do parcelamento de Configurações. Ela muda sozinha quando eles mudam.</span>
                    </p>
                  ) : (
                    <AreaField id={`${id}-resposta`} label="Resposta *" rows={3} value={p.answer} error={erros[`${id}-resposta`]} maxLength={LIMITES.resposta} onChange={(e) => alterar(i, { answer: e.target.value }, `${id}-resposta`)} />
                  )}
                  <div className={cls.actions} data-curtos="">
                    <button type="button" className={cls.botaoFoto} disabled={i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${nome}`}>Subir</button>
                    <button type="button" className={cls.botaoFoto} disabled={i === v.perguntas.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${nome}`}>Descer</button>
                    {dePagamento ? null : <button type="button" className={cls.botaoFoto} onClick={() => perguntas(v.perguntas.filter((x) => x.id !== p.id))} aria-label={`Retirar ${nome}`}>Retirar</button>}
                  </div>
                </li>
              );
            })}
          </ol>
          {erros.perguntas ? <p className={cls.erro} role="alert" tabIndex={-1} data-erro="">{erros.perguntas}</p> : null}
          <button type="button" className="btn btn--small" style={{ marginBottom: 16 }} disabled={v.perguntas.length >= LIMITES.perguntas} onClick={incluir}>Incluir pergunta</button>
        </>
      ) : (
        <>
          <div className={styles.formGrid} data-duas="">
            <TextField key={pagina} id={`${pagina}-titulo`} label="Título *" value={v.politicas[pagina].title} error={erros[`${pagina}-titulo`]} maxLength={LIMITES.titulo} onChange={(e) => politica(pagina, { title: e.target.value }, `${pagina}-titulo`)} />
          </div>
          <AreaField key={`${pagina}-texto`} id={`${pagina}-texto`} label="Texto *" rows={8} value={v.politicas[pagina].texto} error={erros[`${pagina}-texto`]} onChange={(e) => politica(pagina, { texto: e.target.value }, `${pagina}-texto`)} hint={`Texto simples. Cada linha vira um parágrafo, de até ${LIMITES.paragrafo.toLocaleString('pt-BR')} caracteres.`} />
        </>
      )}

      <BotoesDoTexto
        nome="políticas e ajuda"
        situacao={situacao}
        previa={`/admin/configuracoes/previa/${pagina}`}
        atual="/admin/configuracoes/textos?grupo=politicas"
        antiga={antiga}
        pendente={acao.pendente}
        aviso={acao.aviso}
        operar={(o) => operar(o, v, abrirOErro)}
      />
    </div>
  );
}
