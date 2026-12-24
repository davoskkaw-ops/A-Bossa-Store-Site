'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { encerrarSessoesDaContaAction, redefinirVerificacaoAction } from '@/app/actions/acesso';
import type { Role } from '@/lib/data/types';
import type { ContaDaEquipe } from '@/lib/services/acesso';
import cls from './equipe.module.css';
import { dataHora } from './format';
import { StatusMsg } from './StatusMsg';
import { Badge } from './ui';
import { useAcao } from './useAcao';

const PAPEL: Partial<Record<Role, string>> = { gestao: 'Gestão', expedicao: 'Expedição', estudio: 'Estúdio' };

type Pedido = { tipo: 'encerrar' | 'redefinir'; conta: ContaDaEquipe };

function textoDoPedido({ tipo, conta }: Pedido, propria: boolean) {
  if (tipo === 'encerrar') {
    return {
      titulo: `Encerrar as sessões de ${conta.nome}?`,
      texto: propria
        ? 'Você sai de todos os navegadores agora, inclusive deste, e precisa entrar de novo.'
        : 'A pessoa sai de todos os navegadores agora e precisa entrar de novo. O que ela não salvou se perde.',
      botao: 'Encerrar sessões',
    };
  }
  return {
    titulo: `Redefinir a verificação de ${conta.nome}?`,
    texto:
      'O aplicativo e os códigos de recuperação atuais deixam de valer, e a pessoa sai de todos os navegadores. Confirme antes que o pedido veio mesmo dela.',
    botao: 'Redefinir',
  };
}

export function TabelaEquipe({ contas, euId }: { contas: ContaDaEquipe[]; euId: string }) {
  const acao = useAcao();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const resultado = useRef<HTMLDivElement>(null);
  const textos = pedido ? textoDoPedido(pedido, pedido.conta.id === euId) : null;

  useEffect(() => {
    if (pedido) janela.current?.showModal();
  }, [pedido]);
  // O botão que abriu a janela pode sumir da linha: o foco vai para o resultado.
  useEffect(() => {
    if (acao.aviso) resultado.current?.focus();
  }, [acao.aviso]);

  function confirmar() {
    if (!pedido) return;
    const { tipo, conta } = pedido;
    janela.current?.close();
    acao.executar(() => (tipo === 'encerrar' ? encerrarSessoesDaContaAction(conta.id) : redefinirVerificacaoAction(conta.id)));
  }

  return (
    <>
      <div ref={resultado} tabIndex={-1} className={cls.resultado}><StatusMsg aviso={acao.aviso} /></div>
      <table className={styles.tabela}>
        <caption className="sr-only">Contas da equipe</caption>
        <thead>
          <tr>
            <th scope="col">Pessoa</th>
            <th scope="col">Função</th>
            <th scope="col">Verificação em duas etapas</th>
            <th scope="col" className="num">Sessões abertas</th>
            <th scope="col">Último acesso</th>
            <th scope="col">Ações</th>
          </tr>
        </thead>
        <tbody>
          {contas.map((c) => {
            const eu = c.id === euId;
            return (
              <tr key={c.id}>
                <td>
                  {c.nome}{eu ? ' (você)' : ''}
                  <span className={styles.sub}>{c.email}</span>
                  {c.ativa ? null : <Badge tom="erro">Conta desativada</Badge>}
                </td>
                <td data-rotulo="Função">{c.papeis.map((p) => PAPEL[p]).join(', ')}</td>
                <td data-rotulo="Verificação">
                  <span>
                    <Badge tom={c.verificacao ? 'ok' : 'alerta'}>{c.verificacao ? 'Ligada' : 'Desligada'}</Badge>
                    {c.verificacao ? null : (
                      <span className={styles.sub}>{c.soSenha ? 'Conta de demonstração: entra só com a senha.' : 'A pessoa liga na próxima entrada.'}</span>
                    )}
                  </span>
                </td>
                <td className="num" data-rotulo="Sessões abertas">{c.sessoesAbertas}</td>
                <td data-rotulo="Último acesso">{c.ultimoAcesso ? dataHora(c.ultimoAcesso) : 'Nenhum'}</td>
                <td>
                  <span className={cls.acoes}>
                    {c.sessoesAbertas > 0 ? (
                      <button type="button" className={styles.linkAcao} disabled={acao.pendente} aria-label={`Encerrar sessões de ${c.nome}`} onClick={() => setPedido({ tipo: 'encerrar', conta: c })}>
                        Encerrar sessões
                      </button>
                    ) : null}
                    {c.verificacao && !eu ? (
                      <button type="button" className={styles.linkAcao} disabled={acao.pendente} aria-label={`Redefinir verificação em duas etapas de ${c.nome}`} onClick={() => setPedido({ tipo: 'redefinir', conta: c })}>
                        Redefinir verificação em duas etapas
                      </button>
                    ) : null}
                    {eu ? (
                      <Link href="/verificacao?next=/admin/configuracoes/equipe" className={styles.linkAcao}>
                        {c.verificacao ? 'Trocar o aplicativo' : 'Ligar a verificação'}
                      </Link>
                    ) : null}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <dialog ref={janela} className={cls.janela} aria-labelledby="equipe-pergunta" aria-describedby="equipe-explica" onClose={() => setPedido(null)}>
        {textos ? (
          <>
            <h2 id="equipe-pergunta" className="h3">{textos.titulo}</h2>
            <p id="equipe-explica">{textos.texto}</p>
            <div className={cls.botoes}>
              <button type="button" className="btn" onClick={() => janela.current?.close()}>Voltar</button>
              <button type="button" className="btn btn--primary" onClick={confirmar}>{textos.botao}</button>
            </div>
          </>
        ) : null}
      </dialog>
    </>
  );
}
