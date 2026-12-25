'use client';

// Edição de um grupo de textos da loja: campos, erros do servidor e a mesma fileira de botões da vitrine
// (publicar, salvar rascunho, ver a prévia, descartar e restaurar).
import { useEffect, useRef, useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { OutraVersao } from './OutraVersao';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { operarTextoAction } from '@/app/actions/textos';
import type { Operacao, SituacaoDoGrupo } from '@/lib/services/textos';

/** Situação do grupo que o editor recebe da página, além do conteúdo. */
export type SituacaoDoEditor = Pick<SituacaoDoGrupo<unknown>, 'temRascunho' | 'temVersao' | 'reposicao' | 'versao' | 'recusa'>;

/** Recusa por a tela ser antiga. `guardada`: o que foi preenchido virou rascunho, e recarregar não perde nada. */
type TelaAntiga = 'guardada' | 'so-na-tela' | null;

/**
 * Valor em edição. Quando o conteúdo do servidor muda (gravação, descarte ou restauração), os campos passam a mostrar
 * o que ficou guardado, já com os endereços e números no formato final. O que ainda não foi enviado nunca é trocado: se a
 * página se atualizar por outro motivo, o texto fica, e a marca antiga faz o servidor conferir antes de gravar.
 */
export function useTexto<T>(chave: string, inicial: T, { reposicao, versao }: Pick<SituacaoDoEditor, 'reposicao' | 'versao'>) {
  const acao = useAcao();
  const [valor, setValor] = useState(inicial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [falhas, setFalhas] = useState(0);
  const quadro = useRef<HTMLDivElement>(null);
  /** Marca do texto que estes campos tinham como base. */
  const [vista, setVista] = useState(versao);
  const [antiga, setAntiga] = useState<TelaAntiga>(null);
  /** Nada foi digitado desde a última carga ou o último envio. */
  const [entregue, setEntregue] = useState(true);
  const guardado = `${reposicao}|${versao}`;
  const [visto, setVisto] = useState(guardado);
  if (visto !== guardado) {
    setVisto(guardado);
    if (entregue) {
      setValor(inicial);
      setErros({});
      setVista(versao);
      setAntiga(null);
    }
  }

  useEffect(() => {
    if (falhas > 0) quadro.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-erro]')?.focus();
  }, [falhas]);

  /** Muda um campo e tira o erro dele. */
  const editar = (patch: Partial<T>, ...campos: string[]) => {
    setEntregue(false);
    setValor((v) => ({ ...v, ...patch }));
    if (campos.some((c) => erros[c])) setErros((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !campos.includes(c))));
  };
  const operar = (operacao: Operacao, envio: unknown, aoErrar?: (erros: Record<string, string>) => void) => {
    const antes = entregue;
    setErros({});
    setAntiga(null);
    setEntregue(true);
    acao.executar(
      () => operarTextoAction(chave, operacao, envio, vista),
      (r) => r.id && setVista(r.id),
      (r) => {
        setEntregue((e) => e && antes);
        setErros(r?.erros ?? {});
        if (r?.erros?.versao) setAntiga(r.erros.guardado ? 'guardada' : 'so-na-tela');
        else if (r?.erros) aoErrar?.(r.erros);
        setFalhas((n) => n + 1);
      },
    );
  };
  return { valor, editar, erros, acao, antiga, operar, quadro };
}

export function SituacaoDoTexto({ situacao: { temRascunho, recusa } }: { situacao: Pick<SituacaoDoEditor, 'temRascunho' | 'recusa'> }) {
  return (
    <>
      {recusa ? <OutraVersao mudanca={recusa} oque="este texto" /> : null}
      <div className={cls.situacao}>
        <p>{temRascunho ? 'Você está editando um rascunho. A loja continua com o que está publicado.' : 'Este é o conteúdo que está na loja.'}</p>
      </div>
    </>
  );
}

export function BotoesDoTexto({ nome, situacao, previa, atual, antiga, pendente, aviso, operar }: {
  /** Completa "Publicar …". */
  nome: string;
  situacao: Pick<SituacaoDoEditor, 'temRascunho' | 'temVersao'>;
  previa: string;
  /** Endereço desta edição, com a versão atual. */
  atual: string;
  antiga: TelaAntiga;
  pendente: boolean;
  aviso: Parameters<typeof StatusMsg>[0]['aviso'];
  operar: (operacao: Operacao) => void;
}) {
  return (
    <>
      <StatusMsg aviso={aviso} />
      {antiga === 'guardada' ? <a className={styles.linkAcao} href={atual}>Recarregar a página</a> : null}
      {antiga === 'so-na-tela' ? (
        <a className={styles.linkAcao} href={atual} target="_blank" rel="noreferrer">
          Ver a versão atual<span className="sr-only"> (abre em outra aba)</span>
        </a>
      ) : null}
      <div className={cls.publicar}>
        <button type="button" className="btn btn--primary" disabled={pendente} onClick={() => operar('publicar')}>Publicar {nome}</button>
        <button type="button" className="btn" disabled={pendente} onClick={() => operar('salvar')}>Salvar rascunho</button>
        {situacao.temRascunho ? (
          previa.startsWith('#') ? (
            <a className={styles.linkAcao} href={previa}>Ver a prévia do rascunho salvo</a>
          ) : (
            <a className={styles.linkAcao} href={previa} target="_blank" rel="noreferrer">
              Ver a prévia do rascunho salvo<span className="sr-only"> (abre em outra aba)</span>
            </a>
          )
        ) : null}
        {situacao.temRascunho ? (
          <button type="button" className={cls.botaoFoto} disabled={pendente} onClick={() => operar('descartar')}>Descartar rascunho</button>
        ) : null}
        {situacao.temVersao ? (
          <button type="button" className={cls.botaoFoto} disabled={pendente} onClick={() => operar('restaurar')}>Restaurar versão anterior</button>
        ) : null}
      </div>
      {situacao.temVersao ? <p className="hint">Restaurar devolve à loja a versão publicada antes da atual{situacao.temRascunho ? ' e descarta o rascunho' : ''}.</p> : null}
    </>
  );
}
