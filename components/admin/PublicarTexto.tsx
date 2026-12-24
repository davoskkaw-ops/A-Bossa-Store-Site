'use client';

// Edição de um grupo de textos da loja: campos, erros do servidor e a mesma fileira de botões da vitrine
// (publicar, salvar rascunho, ver a prévia, descartar e restaurar).
import { useEffect, useRef, useState } from 'react';
import cls from './admin.module.css';
import styles from '@/app/admin/admin.module.css';
import { StatusMsg } from './StatusMsg';
import { useAcao } from './useAcao';
import { operarTextoAction } from '@/app/actions/textos';
import type { Operacao, SituacaoDoGrupo } from '@/lib/services/textos';

/**
 * Valor em edição. Quando o conteúdo do servidor muda (gravação, descarte ou restauração), os campos passam a mostrar
 * o que ficou guardado, já com os endereços e números no formato final.
 */
export function useTexto<T>(chave: string, inicial: T, reposicao: string) {
  const acao = useAcao();
  const [valor, setValor] = useState(inicial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [falhas, setFalhas] = useState(0);
  const quadro = useRef<HTMLDivElement>(null);
  const guardado = `${reposicao}|${JSON.stringify(inicial)}`;
  const [visto, setVisto] = useState(guardado);
  if (visto !== guardado) {
    setVisto(guardado);
    setValor(inicial);
    setErros({});
  }

  useEffect(() => {
    if (falhas > 0) quadro.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-erro]')?.focus();
  }, [falhas]);

  /** Muda um campo e tira o erro dele. */
  const editar = (patch: Partial<T>, ...campos: string[]) => {
    setValor((v) => ({ ...v, ...patch }));
    if (campos.some((c) => erros[c])) setErros((e) => Object.fromEntries(Object.entries(e).filter(([c]) => !campos.includes(c))));
  };
  const operar = (operacao: Operacao, envio: unknown, aoErrar?: (erros: Record<string, string>) => void) => {
    setErros({});
    acao.executar(() => operarTextoAction(chave, operacao, envio), undefined, (r) => {
      setErros(r?.erros ?? {});
      if (r?.erros) aoErrar?.(r.erros);
      setFalhas((n) => n + 1);
    });
  };
  return { valor, editar, erros, acao, operar, quadro };
}

export function SituacaoDoTexto({ temRascunho }: { temRascunho: boolean }) {
  return (
    <div className={cls.situacao}>
      <p>{temRascunho ? 'Você está editando um rascunho. A loja continua com o que está publicado.' : 'Este é o conteúdo que está na loja.'}</p>
    </div>
  );
}

export function BotoesDoTexto({ nome, situacao, previa, pendente, aviso, operar }: {
  /** Completa "Publicar …". */
  nome: string;
  situacao: Pick<SituacaoDoGrupo<unknown>, 'temRascunho' | 'temVersao'>;
  previa: string;
  pendente: boolean;
  aviso: Parameters<typeof StatusMsg>[0]['aviso'];
  operar: (operacao: Operacao) => void;
}) {
  return (
    <>
      <StatusMsg aviso={aviso} />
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
