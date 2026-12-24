import { describe, expect, it, vi } from 'vitest';
import { reposicaoDosLooks } from '@/components/store/look-reposicao';
import { getState, resetState } from '@/lib/data/store';

vi.mock('server-only', () => ({}));

// O aviso de reposição dentro do look diz a mesma coisa que o da página da peça sobre o envio do e-mail.
describe('aviso de reposição no look e o envio de e-mail', () => {
  it('sem serviço de e-mail configurado, a confirmação avisa que nada é enviado', () => {
    resetState();
    expect(reposicaoDosLooks(getState(), [], '', { NODE_ENV: 'test' } as NodeJS.ProcessEnv).envioConfigurado).toBe(false);
  });

  it('com o serviço configurado, a frase da prévia some', () => {
    resetState();
    const env = { NODE_ENV: 'test', EMAIL_PROVIDER_API_KEY: 'chave-de-teste' } as NodeJS.ProcessEnv;
    expect(reposicaoDosLooks(getState(), [], '', env).envioConfigurado).toBe(true);
  });
});
