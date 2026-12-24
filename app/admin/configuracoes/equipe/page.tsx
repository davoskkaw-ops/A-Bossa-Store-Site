import { exigirGestao } from '@/components/admin/access';
import { TabelaEquipe } from '@/components/admin/TabelaEquipe';
import { PageHead, Vazio, Voltar } from '@/components/admin/ui';
import { read } from '@/lib/data/repository';
import { equipe } from '@/lib/services/acesso';

export const metadata = { title: 'Equipe e acesso' };

// Quem entra nas áreas internas, com o que a gestão faz quando alguém perde o aparelho ou deixa um acesso aberto.
export default async function EquipeEAcesso() {
  const usuario = await exigirGestao();
  const contas = await read((s) => equipe(s, new Date()));
  return (
    <>
      <Voltar href="/admin/configuracoes">Configurações</Voltar>
      <PageHead titulo="Equipe e acesso" texto="Contas que entram na gestão, na expedição e no estúdio." />
      {contas.length === 0 ? <Vazio>Nenhuma conta da equipe.</Vazio> : <TabelaEquipe contas={contas} euId={usuario.id} />}
    </>
  );
}
