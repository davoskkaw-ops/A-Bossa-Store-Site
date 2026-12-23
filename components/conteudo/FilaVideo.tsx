'use client';

import { useState, useTransition } from 'react';
import { bentoAdminConfirm } from '@/app/actions/bento-admin';
import type { SocialJob } from '@/lib/data/types';

export function FilaVideo({ jobs }: { jobs: SocialJob[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div>
      <button
        type="button"
        className="btn btn--primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await bentoAdminConfirm({ action: 'queue-video', panel: 'conteudo' });
            setMsg(r.text);
          })
        }
      >
        Gerar vídeo 9:16 de demonstração
      </button>
      {msg ? <p role="status">{msg}</p> : null}
      <ul>
        {jobs.map((j) => (
          <li key={j.id}>
            {j.format} · {j.status}
            {j.videoSrc ? (
              <>
                {' '}
                · <a href={j.videoSrc}>Abrir vídeo</a>
                <video src={j.videoSrc} controls width={180} />
              </>
            ) : null}
            {j.error ? ` · ${j.error}` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
