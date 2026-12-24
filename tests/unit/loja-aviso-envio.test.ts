import { describe, expect, it } from 'vitest';
import { canSimulateEmail, envioDeEmailConfigurado } from '@/lib/integrations/email-preview';

const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;

// A confirmação do "Avisar quando voltar" só diz que nenhum e-mail é enviado quando esta resposta é não.
describe('envio de e-mail configurado no servidor', () => {
  it('sem serviço de e-mail, a resposta é não em qualquer ambiente', () => {
    expect(envioDeEmailConfigurado(env({ NODE_ENV: 'development' }))).toBe(false);
    expect(envioDeEmailConfigurado(env({ NODE_ENV: 'production' }))).toBe(false);
    expect(envioDeEmailConfigurado(env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1' }))).toBe(false);
    expect(envioDeEmailConfigurado(env({ NODE_ENV: 'production', EMAIL_PROVIDER_API_KEY: '' }))).toBe(false);
  });

  it('com serviço de e-mail, a resposta é sim e o cadastro deixa de simular', () => {
    const e = env({ NODE_ENV: 'production', BOSSA_PREVIEW: '1', EMAIL_PROVIDER_API_KEY: 'chave' });
    expect(envioDeEmailConfigurado(e)).toBe(true);
    expect(canSimulateEmail(e)).toBe(false);
  });
});
