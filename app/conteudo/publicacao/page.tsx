import { read } from '@/lib/data/repository';
import { PublicacaoForm } from '@/components/conteudo/PublicacaoForm';

export const metadata = { title: 'Publicação' };

export default async function PublicacaoPage() {
  const dados = await read((s) => ({
    history: (s.contentHistory ?? []).map((h) => ({ id: h.id, at: h.at, actor: h.actor, summary: h.summary })),
    draft: s.contentDraft ? `${s.contentDraft.updatedBy} · ${s.contentDraft.updatedAt}` : null,
  }));
  return (
    <>
      <h1 className="h1">Publicação</h1>
      <p>Rascunho, prévia privada, publicação e restauração. A edição em rascunho não muda a vitrine até publicar.</p>
      {dados.draft ? <p className="notice">Rascunho atual: {dados.draft}</p> : <p>Nenhum rascunho aberto.</p>}
      <PublicacaoForm />
      <h2 className="h3">Histórico</h2>
      <ul>
        {dados.history.length === 0 ? <li>Ainda não há versões registradas.</li> : null}
        {dados.history.map((h) => (
          <li key={h.id}>
            {h.at} · {h.actor} · {h.summary}
          </li>
        ))}
      </ul>
    </>
  );
}
