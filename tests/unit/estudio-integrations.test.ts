import { describe, expect, it } from 'vitest';
import { activateGoogleAdsCampaign, createGoogleAdsDraft, isGoogleAdsConnected } from '@/lib/integrations/google-ads';
import { activateMetaAdsCampaign, createMetaAdsDraft, isMetaAdsConnected } from '@/lib/integrations/meta-ads';
import { melhorEnvio, isMelhorEnvioConnected } from '@/lib/integrations/melhor-envio';
import { canSimulatePayment } from '@/lib/integrations/payment-preview';
import { integrationStatuses, isChannelConnected } from '@/lib/integrations/status';
import { isSupabaseConfigured, supabaseStatus } from '@/lib/integrations/supabase';
import { mapMercadoPagoStatus, parseNotification, toCents } from '@/lib/integrations/mercado-pago-webhook';

const vazio = {} as NodeJS.ProcessEnv;

describe('integrações sem credencial', () => {
  it('nenhum adaptador se diz conectado sem a chave', () => {
    expect(isMelhorEnvioConnected(vazio)).toBe(false);
    expect(isGoogleAdsConnected(vazio)).toBe(false);
    expect(isMetaAdsConnected(vazio)).toBe(false);
    expect(isSupabaseConfigured(vazio)).toBe(false);
    expect(isChannelConnected('instagram', vazio)).toBe(false);
    expect(isChannelConnected('tiktok', vazio)).toBe(false);
  });

  it('cotação de transportadoras fica indisponível, nunca vira zero', async () => {
    const r = await melhorEnvio.quote({ cep: '01310100', subtotalCents: 18900 }, vazio);
    expect(r.status).toBe('indisponivel');
    expect(r.message).toContain('indisponível');
  });

  it('Google Ads e Meta Ads criam só rascunho local e a ativação recusa', async () => {
    const g = createGoogleAdsDraft({ name: 'Teste', objective: 'Vendas', audience: 'Recife', dailyBudgetCents: 5000 });
    expect(g.remote).toBe(false);
    const m = createMetaAdsDraft({ name: 'Teste', objective: 'Vendas', audience: 'Recife', dailyBudgetCents: 5000 });
    expect(m.remote).toBe(false);
    await expect(activateGoogleAdsCampaign('camp-1')).rejects.toThrow('Integração desligada');
    await expect(activateMetaAdsCampaign('camp-1')).rejects.toThrow('Integração desligada');
  });

  it('Supabase informa a situação sem expor valores', () => {
    const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'segredo-muito-longo' } as unknown as NodeJS.ProcessEnv;
    const s = supabaseStatus(env);
    expect(s.configured).toBe(true);
    expect(JSON.stringify(s)).not.toContain('segredo-muito-longo');
    expect(supabaseStatus(vazio).configured).toBe(false);
  });

  it('a lista de integrações não traz nenhum valor secreto', () => {
    const env = {
      MERCADO_PAGO_ACCESS_TOKEN: 'APP_USR-segredo-abc',
      MELHOR_ENVIO_TOKEN: 'me-segredo-xyz',
      GOOGLE_ADS_DEVELOPER_TOKEN: 'gads-segredo-123',
      GOOGLE_ADS_CUSTOMER_ID: '999',
      PUBLISH_ENABLED: 'false',
      ADS_ENABLED: 'false',
    } as unknown as NodeJS.ProcessEnv;
    const json = JSON.stringify(integrationStatuses(env));
    expect(json).not.toContain('segredo');
    expect(json).not.toContain('APP_USR');
    expect(json).not.toContain('999');
    const pub = integrationStatuses(env).find((i) => i.id === 'publicacao')!;
    expect(pub.state).toBe('desligado');
  });
});

describe('simulação de pagamento (somente prévia)', () => {
  it('funciona em modo simulado fora de produção', () => {
    expect(canSimulatePayment({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toBe(true);
  });
  it('não funciona em produção sem BOSSA_PREVIEW=1', () => {
    expect(canSimulatePayment({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).toBe(false);
    expect(canSimulatePayment({ NODE_ENV: 'production', BOSSA_PREVIEW: '1' } as NodeJS.ProcessEnv)).toBe(true);
  });
  it('não funciona com token do Mercado Pago presente', () => {
    expect(canSimulatePayment({ NODE_ENV: 'development', MERCADO_PAGO_ACCESS_TOKEN: 'APP_USR-x' } as NodeJS.ProcessEnv)).toBe(false);
  });
});

describe('aviso do Mercado Pago', () => {
  it('mapeia só os quatro status do guia', () => {
    expect(mapMercadoPagoStatus('approved')).toBe('aprovado');
    expect(mapMercadoPagoStatus('rejected')).toBe('recusado');
    expect(mapMercadoPagoStatus('expired')).toBe('expirado');
    expect(mapMercadoPagoStatus('refunded')).toBe('estornado');
    expect(mapMercadoPagoStatus('in_process')).toBeNull();
    expect(mapMercadoPagoStatus('charged_back')).toBe('contestado');
    expect(mapMercadoPagoStatus('cancelled')).toBe('cancelado');
    expect(mapMercadoPagoStatus(undefined)).toBe('desconhecido');
  });

  it('lê o id do evento e o data.id; recusa corpo sem eles', () => {
    const ok = parseNotification(JSON.stringify({ id: 55, type: 'payment', data: { id: '123' } }));
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.value.eventId).toBe('55');
      expect(ok.value.paymentId).toBe('123');
    }
    expect(parseNotification('não é json').ok).toBe(false);
    expect(parseNotification(JSON.stringify({ type: 'payment', data: { id: '1' } })).ok).toBe(false);
    expect(parseNotification(JSON.stringify({ id: 1, type: 'payment' })).ok).toBe(false);
  });

  it('converte valor decimal da API em centavos inteiros', () => {
    expect(toCents(201)).toBe(20100);
    expect(toCents(189.9)).toBe(18990);
  });
});
