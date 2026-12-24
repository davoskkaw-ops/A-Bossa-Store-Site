import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { safeNext } from '@/lib/auth/safe-next';
import { requireUser } from '@/lib/auth/session';
import { enderecoOtpauth } from '@/lib/auth/totp';
import { write } from '@/lib/data/repository';
import { abrirVerificacao } from '@/lib/services/acesso';
import { VerificacaoPainel } from '@/components/store/Verificacao';

export const metadata: Metadata = {
  title: 'Verificação em duas etapas',
  robots: { index: false, follow: false },
};

// Só contas internas chegam aqui: ligar a verificação, trocar o aplicativo, gerar códigos e, na demonstração, desligar.
export default async function VerificacaoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNext((Array.isArray(params.next) ? params.next[0] : params.next) ?? null);
  const user = await requireUser(`/verificacao?next=${encodeURIComponent(next)}`);
  if (user.pendencia === 'entrar') redirect(`/entrar?next=${encodeURIComponent(next)}`);
  // A tela abre um segredo para esta sessão quando a verificação está desligada: por isso é uma escrita.
  const tela = await write((s) => abrirVerificacao(s, user.id, user.sessionId, new Date()));
  if (!tela) redirect('/conta');
  const cadastro = tela.cadastro && {
    chave: tela.cadastro.segredo,
    qr: await QRCode.toDataURL(enderecoOtpauth(tela.email, tela.cadastro.segredo), { errorCorrectionLevel: 'M', margin: 2, width: 240 }),
  };
  return (
    <VerificacaoPainel
      next={next}
      obrigatoria={user.pendencia === 'ligar'}
      cadastro={cadastro}
      ligadaEm={tela.ligadaEm}
      codigosRestantes={tela.codigosRestantes}
      podeDesligar={tela.podeDesligar}
    />
  );
}
