'use server';

import { requireRole } from '@/lib/auth/session';
import { newId, write } from '@/lib/data/repository';

export async function publicarHomeAction(): Promise<string> {
  const user = await requireRole(['estudio', 'gestao'], '/conteudo/publicacao');
  await write((s) => {
    const snapshot = {
      hero: s.hero.map((h) => ({ ...h })),
      looks: s.looks.map((l) => ({ ...l, hotspots: l.hotspots.map((h) => ({ ...h })) })),
      aboutTitle: 'Sobre a Bossa',
      aboutText: '',
      updatedAt: new Date().toISOString(),
      updatedBy: user.email,
    };
    s.contentHistory = s.contentHistory ?? [];
    s.contentHistory.push({
      id: newId('ver'),
      at: snapshot.updatedAt,
      actor: user.email,
      summary: 'Publicação da home',
      snapshot,
    });
    s.contentPublished = snapshot;
    s.contentDraft = undefined;
  });
  return 'Versão publicada. O histórico guardou o estado atual.';
}

export async function restaurarHomeAction(): Promise<string> {
  const user = await requireRole(['estudio', 'gestao'], '/conteudo/publicacao');
  let ok = false;
  await write((s) => {
    const prev = s.contentHistory && s.contentHistory.length > 1 ? s.contentHistory[s.contentHistory.length - 2] : s.contentHistory?.[0];
    if (!prev) return;
    s.hero = prev.snapshot.hero;
    s.looks = prev.snapshot.looks;
    s.contentHistory = s.contentHistory ?? [];
    s.contentHistory.push({
      id: newId('ver'),
      at: new Date().toISOString(),
      actor: user.email,
      summary: `Restauração de ${prev.id}`,
      snapshot: prev.snapshot,
    });
    ok = true;
  });
  return ok ? 'Versão anterior restaurada.' : 'Não há versão anterior para restaurar.';
}
