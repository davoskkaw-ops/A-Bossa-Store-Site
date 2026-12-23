'use server';

import { getSessionUser } from '@/lib/auth/session';
import { newId, read, write } from '@/lib/data/repository';
import { replyAdminBento, type BentoAdminReply } from '@/lib/domain/bento-admin';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';

export async function bentoAdminAction(input: {
  message: string;
  panel: 'loja' | 'conteudo';
  path: string;
}): Promise<BentoAdminReply> {
  const user = await getSessionUser();
  if (!user) {
    return { kind: 'consulta', text: 'Entre no painel para falar com o Bento.', needsConfirm: false, links: [] };
  }
  const reply = replyAdminBento({ message: input.message, roles: user.roles, panel: input.panel, path: input.path });
  await write((s) => {
    s.bentoHistory = s.bentoHistory ?? [];
    s.bentoHistory.push({
      id: newId('bento'),
      at: new Date().toISOString(),
      actor: user.email,
      panel: input.panel,
      kind: reply.kind,
      message: input.message.slice(0, 500),
      result: reply.text,
      undoable: reply.kind !== 'consulta',
    });
  });
  return reply;
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { stdio: 'ignore' });
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))));
  });
}

export async function bentoAdminConfirm(input: { action: string; panel: 'loja' | 'conteudo' }): Promise<{ text: string }> {
  const user = await getSessionUser();
  if (!user) return { text: 'Sessão encerrada.' };

  if (input.action === 'draft-hero') {
    await write((s) => {
      const camisa = s.products.find((p) => p.slug === 'camisa-de-linho' || p.name.toLowerCase().includes('camisa'));
      if (!camisa) return;
      const hero = [...s.hero].sort((a, b) => a.order - b.order);
      if (hero[1]) hero[1] = { ...hero[1], productId: camisa.id, alt: camisa.name };
      s.contentDraft = {
        hero,
        looks: s.looks,
        aboutTitle: 'Sobre a Bossa',
        aboutText: 'Rascunho criado pelo Bento.',
        updatedAt: new Date().toISOString(),
        updatedBy: user.email,
      };
    });
    return { text: 'Rascunho criado. A vitrine pública não mudou. Abra o Admin de Conteúdo para revisar as duas telas.' };
  }

  if (input.action === 'queue-video') {
    const outDir = path.join(process.cwd(), 'public', 'media', 'export');
    await mkdir(outDir, { recursive: true });
    const out = path.join(outDir, 'look-9x16.mp4');
    const src = path.join(process.cwd(), 'public', 'media', 'demo', 'look-linho.png');
    try {
      await runFfmpeg(['-y', '-loop', '1', '-i', src, '-t', '4', '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0xF8F4EB', '-pix_fmt', 'yuv420p', out]);
      await write((s) => {
        s.socialJobs = s.socialJobs ?? [];
        s.socialJobs.push({
          id: newId('job'),
          source: 'look',
          sourceId: 'look-linho',
          format: '9:16',
          status: 'pronto',
          caption: 'Look de demonstração',
          videoSrc: '/media/export/look-9x16.mp4',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      });
      return { text: 'Vídeo pronto: /media/export/look-9x16.mp4. Arquivo de demonstração, reproduzível.' };
    } catch {
      return { text: 'A geração falhou na etapa do ffmpeg. O trabalho anterior foi conservado.' };
    }
  }

  if (input.action === 'restore-home') {
    if (!user.roles.includes('gestao') && !user.roles.includes('estudio')) {
      return { text: 'Sem permissão para restaurar a home.' };
    }
    await write((s) => {
      const prev = s.contentHistory?.at(-1);
      if (!prev) return;
      s.hero = prev.snapshot.hero;
      s.looks = prev.snapshot.looks;
    });
    return { text: 'Versão anterior restaurada, se havia histórico. Confira a vitrine.' };
  }

  return { text: 'Ação registrada. Nada foi publicado em rede nem cobrado.' };
}

export async function listarPendenciasMidia() {
  return read((s) =>
    s.products.flatMap((p) => {
      const faltas: string[] = [];
      if (p.images.some((i) => i.placeholder || !i.src)) faltas.push('sem foto comercial');
      if (p.department !== 'complementos' && !p.fit) faltas.push('sem medidas/caimento');
      return faltas.length ? [{ id: p.id, name: p.name, faltas }] : [];
    }),
  );
}
