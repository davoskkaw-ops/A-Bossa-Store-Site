// O que acontece depois de a senha conferir: conta com a verificação ligada passa pelo segundo passo, sem sessão até lá.
import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { read, write } from '@/lib/data/repository';
import type { SegundoFator } from '@/lib/domain/segundo-fator';
import { abrirSegundoPasso, concluirSegundoPasso, emailDoSegundoPasso, pendenciaDeAcesso, segundoPassoAberto, type FimDoSegundoPasso } from '@/lib/services/acesso';
import { comLimiteDeEntrada, type ContaDoLimite } from '@/lib/services/limite-de-acesso';
import { criarBilhete, lerBilhete } from './bilhete';
import { ipDoPedido } from './limite';
import { writeSessionCookie } from './session';
import { resolveAuthSecret } from './session-token';

const COOKIE = 'bossa_segundo_passo';
const CAMINHO = '/entrar';

const segundos = () => Math.floor(Date.now() / 1000);

export async function seguirDepoisDaSenha(userId: string, next: string): Promise<never> {
  const user = await read((s) => s.users.find((u) => u.id === userId));
  if (!user) redirect('/entrar');
  const pendencia = pendenciaDeAcesso(user, {});
  if (pendencia === 'entrar') {
    const id = await write((s) => abrirSegundoPasso(s, user.id, new Date()));
    (await cookies()).set(COOKIE, criarBilhete(id, resolveAuthSecret(process.env), segundos()), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: CAMINHO,
      // Dura mais que o bilhete, para a tela saber dizer que o tempo acabou.
      maxAge: 60 * 60,
    });
    redirect(`/entrar/verificacao?next=${encodeURIComponent(next)}`);
  }
  await writeSessionCookie(user.id, user.roles);
  // Conta da equipe ainda sem a verificação: a sessão só serve para ligá-la, porque as áreas internas a recusam.
  redirect(pendencia ? `/verificacao?next=${encodeURIComponent(next)}` : next);
}

async function idPendente(): Promise<string | null> {
  const bilhete = (await cookies()).get(COOKIE)?.value;
  return bilhete ? lerBilhete(bilhete, resolveAuthSecret(process.env), segundos()) : null;
}

/** 'ausente' = ninguém passou pela senha neste navegador; 'vencida' = passou, mas a tentativa já acabou. */
export async function situacaoDoSegundoPasso(): Promise<'aberta' | 'vencida' | 'ausente'> {
  if (!(await cookies()).has(COOKIE)) return 'ausente';
  const id = await idPendente();
  return id && (await read((s) => segundoPassoAberto(s, id, new Date()))) ? 'aberta' : 'vencida';
}

/** Confere o código da entrada pendente. Acerto abre a sessão, marcada como verificada. */
export async function concluirEntradaPendente(fator: SegundoFator): Promise<FimDoSegundoPasso> {
  const id = await idPendente();
  const ip = await ipDoPedido();
  const agora = new Date();
  const r = await write((s): FimDoSegundoPasso => {
    const email = emailDoSegundoPasso(s, id ?? '', agora);
    const conta: ContaDoLimite | null = email ? { email, fatores: ['codigo'] } : null;
    return comLimiteDeEntrada(s, ip, conta, agora, () => concluirSegundoPasso(s, id ?? '', fator, agora));
  });
  if (r.ok || r.encerrada) (await cookies()).delete({ name: COOKIE, path: CAMINHO });
  if (r.ok) await writeSessionCookie(r.user.id, r.user.roles, true);
  return r;
}
