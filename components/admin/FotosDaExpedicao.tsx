// Fotos da expedição na página do pedido, só para a gestão: cada original e as versões anteriores se abrem daqui,
// e abaixo fica quem abriu o quê.
import Link from 'next/link';
import styles from '@/app/admin/admin.module.css';
import type { FotoVista } from '@/lib/domain/fotos-expedicao';
import { dataHora } from './format';

const ACESSOS_NA_TELA = 5;

function AbrirFoto({ orderId, foto, nome }: { orderId: string; foto: FotoVista['atual']; nome: string }) {
  return (
    <>
      <a href={`/admin/expedicao/${orderId}/foto/${foto.id}?de=pedido`} target="_blank" rel="noopener" className={styles.linkAcao}>
        {nome}, de {dataHora(foto.takenAt)}
        <span className="sr-only">, abre em outra aba</span>
      </a>
      {foto.by ? <span className={styles.sub}>Enviada por {foto.by}</span> : null}
    </>
  );
}

function Acessos({ itens }: { itens: { at: string; actor: string; text: string }[] }) {
  return (
    <ol className={styles.history}>
      {itens.map((a, i) => <li key={`${a.at}-${i}`}><time dateTime={a.at}>{dataHora(a.at)}, {a.actor}</time>{a.text}</li>)}
    </ol>
  );
}

export function FotosDaExpedicao({ orderId, fotos, acessos }: { orderId: string; fotos: FotoVista[]; acessos: { at: string; actor: string; text: string }[] }) {
  const emVolumes = fotos.some((f) => f.volume > 1);
  return (
    <section className={styles.secao} aria-labelledby="fotos-titulo">
      <h2 id="fotos-titulo">Fotos da expedição</h2>
      {fotos.length === 0 ? <p style={{ margin: 0 }}>Nenhuma foto registrada.</p> : (
        <ul className={styles.history} aria-label="Fotos e versões anteriores">
          {fotos.map((f) => (
            <li key={f.atual.id}>
              {f.rotulo}
              <span className={styles.sub}>{f.etapa}{emVolumes ? `, volume ${f.volume}` : ''}</span>
              <AbrirFoto orderId={orderId} foto={f.atual} nome="Foto atual" />
              {f.anteriores.length > 0 ? (
                <details className={styles.dias}>
                  <summary>{f.anteriores.length === 1 ? '1 versão anterior' : `${f.anteriores.length} versões anteriores`}</summary>
                  <ul className={styles.lista}>
                    {f.anteriores.map((v) => <li key={v.id}><AbrirFoto orderId={orderId} foto={v} nome="Versão anterior" /></li>)}
                  </ul>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {/* Sem carregar antes do clique: abrir o relatório conta como acesso. */}
      <p style={{ margin: '14px 0 0' }}><Link href={`/admin/pedidos/${orderId}/relatorio`} prefetch={false} className={styles.linkAcao}>Abrir o relatório da expedição</Link></p>
      {acessos.length > 0 ? (
        <>
          <h3 style={{ marginTop: 22 }}>Quem abriu</h3>
          <Acessos itens={acessos.slice(0, ACESSOS_NA_TELA)} />
          {acessos.length > ACESSOS_NA_TELA ? (
            <details className={styles.dias}>
              <summary>Ver acessos anteriores</summary>
              <Acessos itens={acessos.slice(ACESSOS_NA_TELA)} />
            </details>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
