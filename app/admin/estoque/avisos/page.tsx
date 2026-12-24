import Link from 'next/link';
import { exigirGestao } from '@/components/admin/access';
import { dataHora } from '@/components/admin/format';
import { Badge, PageHead, Paginacao, Peca, Vazio, Voltar } from '@/components/admin/ui';
import { TextField } from '@/components/store/Field';
import { read } from '@/lib/data/repository';
import { listarAvisos, pedidosDoAviso, type SituacaoDoAviso } from '@/lib/services/reposicao';
import styles from '@/app/admin/admin.module.css';

export const metadata = { title: 'Avisos de reposição' };

type SP = { q?: string; situacao?: string; pagina?: string; abrir?: string };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

const SITUACOES: [SituacaoDoAviso | 'todas', string][] = [['todas', 'Todos'], ['aguardando', 'Aguardando estoque'], ['preparado', 'E-mail preparado']];

export default async function AvisosDeReposicao({ searchParams }: { searchParams: Promise<SP> }) {
  await exigirGestao();
  const sp = await searchParams;
  const q = um(sp.q).slice(0, 80);
  const abrir = um(sp.abrir);
  const situacao = SITUACOES.find(([chave]) => chave === um(sp.situacao))?.[0] ?? 'todas';
  const { lista, pessoas } = await read((s) => ({
    lista: listarAvisos(s, { q, situacao, pagina: Number(um(sp.pagina)) }),
    // Os e-mails só saem do servidor para a linha aberta.
    pessoas: abrir ? pedidosDoAviso(s, abrir) : [],
  }));
  const { itens, total, pagina, paginas, contagens } = lista;
  const query = (f: string): Record<string, string> => ({ ...(q ? { q } : {}), ...(f !== 'todas' ? { situacao: f } : {}) });
  const href = (params: Record<string, string>, ancora = '') => {
    const texto = new URLSearchParams(params).toString();
    return `/admin/estoque/avisos${texto ? `?${texto}` : ''}${ancora}`;
  };
  const daPagina = { ...query(situacao), ...(pagina > 1 ? { pagina: String(pagina) } : {}) };

  return (
    <>
      <Voltar href="/admin/estoque">Estoque</Voltar>
      <PageHead titulo="Avisos de reposição" texto="Quem pediu para saber quando uma opção esgotada voltar. Quando ela volta, o e-mail fica preparado em Configurações, E-mails. Nenhum e-mail é enviado enquanto o serviço de e-mail não estiver configurado." />

      <form method="get" role="search" className={styles.toolbar} aria-label="Filtrar avisos">
        <TextField id="q" name="q" type="search" label="Peça ou opção" defaultValue={q} />
        {situacao !== 'todas' ? <input type="hidden" name="situacao" value={situacao} /> : null}
        <button type="submit" className="btn">Filtrar</button>
      </form>

      <nav className={styles.navRow} aria-label="Situação dos avisos">
        {SITUACOES.map(([chave, rotulo]) => (
          <Link key={chave} href={href(query(chave))} aria-current={situacao === chave ? 'true' : undefined}>{rotulo} ({contagens[chave]})</Link>
        ))}
      </nav>

      <p className={styles.contagem} aria-live="polite">{total} {total === 1 ? 'opção' : 'opções'}</p>

      {itens.length === 0 ? (
        q || situacao !== 'todas' ? (
          <Vazio>Nenhum aviso com estes filtros. <Link href="/admin/estoque/avisos">Ver todos os avisos</Link></Vazio>
        ) : (
          <Vazio>Ninguém pediu aviso de reposição ainda. Os pedidos chegam pela página da peça, quando a opção escolhida está esgotada.</Vazio>
        )
      ) : (
        <table className={styles.tabela}>
          <caption className="sr-only">Avisos de reposição por peça e opção</caption>
          <thead>
            <tr>
              <th scope="col">Peça</th>
              <th scope="col" className="num">Pedidos</th>
              <th scope="col">Primeiro</th>
              <th scope="col">Último</th>
              <th scope="col">Situação</th>
              <th scope="col">Quem pediu</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((l, i) => {
              const aberta = l.chave === abrir;
              return (
                <tr key={l.chave} id={`aviso-${i + 1}`}>
                  <td><Peca src={l.src} nome={l.peca}>{l.opcao}</Peca></td>
                  <td className="num" data-rotulo="Pedidos">{l.pedidos}</td>
                  <td data-rotulo="Primeiro">{dataHora(l.primeiro)}</td>
                  <td data-rotulo="Último">{dataHora(l.ultimo)}</td>
                  <td data-rotulo="Situação"><span>{l.situacao === 'aguardando' ? <Badge tom="alerta">Aguardando estoque</Badge> : <Badge tom="ok">E-mail preparado</Badge>}</span></td>
                  <td data-rotulo="Quem pediu">
                    <div>
                      <Link className={styles.linkAcao} style={{ minWidth: 44 }} href={href(aberta ? daPagina : { ...daPagina, abrir: l.chave }, `#aviso-${i + 1}`)} scroll={false} aria-expanded={aberta}>
                        {aberta ? 'Fechar' : 'Ver e-mails'}<span className="sr-only"> de {l.peca}{l.opcao ? `, ${l.opcao}` : ''}</span>
                      </Link>
                      {aberta ? (
                        <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                          {pessoas.map((p) => (
                            <li key={p.id} style={{ overflowWrap: 'anywhere' }}>
                              {p.email}, em {dataHora(p.createdAt)}
                              {p.emailPreparedAt ? <>. <Link className={styles.link} href={`/admin/configuracoes/emails?mensagem=${p.id}#previa`}>Ver a mensagem</Link></> : null}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <Paginacao base="/admin/estoque/avisos" pagina={pagina} paginas={paginas} query={query(situacao)} />
    </>
  );
}
