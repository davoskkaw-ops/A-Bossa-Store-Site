// Situação das integrações para a tela de configurações do estúdio. Mostra só estado, nunca valores secretos.
import type { ContentChannel } from '@/lib/data/types';
import { paymentsMode } from '@/lib/payments/provider';
import { isGoogleAdsConnected } from './google-ads';
import { isMelhorEnvioConnected } from './melhor-envio';
import { isMetaAdsConnected } from './meta-ads';
import { supabaseStatus } from './supabase';

export type IntegrationState = 'conectado' | 'simulado' | 'nao_conectado' | 'desligado';

export interface IntegrationStatus {
  id: string;
  name: string;
  state: IntegrationState;
  label: string;
  detail: string;
}

const STATE_LABEL: Record<IntegrationState, string> = {
  conectado: 'Conectado',
  simulado: 'Simulado',
  nao_conectado: 'Não conectado',
  desligado: 'Desligado',
};

export function stateLabel(state: IntegrationState): string {
  return STATE_LABEL[state];
}

/** Canal conectado de verdade. Instagram e TikTok não têm adaptador nesta versão. */
export function isChannelConnected(channel: ContentChannel, env: NodeJS.ProcessEnv): boolean {
  if (channel === 'google_ads') return isGoogleAdsConnected(env);
  if (channel === 'meta_ads') return isMetaAdsConnected(env);
  return false;
}

/** Ativação de anúncio exige integração conectada e a chave ADS_ENABLED ligada pelo responsável. */
export function adsGate(channel: 'google_ads' | 'meta_ads', env: NodeJS.ProcessEnv): { adsEnabled: boolean; connected: boolean } {
  return { adsEnabled: env.ADS_ENABLED === 'true', connected: isChannelConnected(channel, env) };
}

export function publishGate(channels: ContentChannel[], env: NodeJS.ProcessEnv): { publishEnabled: boolean; connected: boolean } {
  return {
    publishEnabled: env.PUBLISH_ENABLED === 'true',
    connected: channels.every((c) => isChannelConnected(c, env)),
  };
}

export function integrationStatuses(env: NodeJS.ProcessEnv): IntegrationStatus[] {
  const mp = paymentsMode(env);
  const sb = supabaseStatus(env);
  const igConnected = isChannelConnected('instagram', env);
  const ttConnected = isChannelConnected('tiktok', env);
  return [
    {
      id: 'mercado-pago',
      name: 'Mercado Pago (Pix e cartão)',
      state: mp === 'mercado_pago' ? 'conectado' : 'simulado',
      label: mp === 'mercado_pago' ? stateLabel('conectado') : stateLabel('simulado'),
      detail:
        mp === 'mercado_pago'
          ? 'Token presente. Validar o aviso e a consulta no sandbox antes de produção.'
          : 'Sem token: cobranças são simuladas e marcadas como tal.',
    },
    {
      id: 'supabase',
      name: 'Banco de dados (Supabase)',
      state: sb.configured ? 'conectado' : 'nao_conectado',
      label: sb.label,
      detail: sb.detail,
    },
    {
      id: 'melhor-envio',
      name: 'Melhor Envio (transportadoras)',
      state: isMelhorEnvioConnected(env) ? 'conectado' : 'nao_conectado',
      label: isMelhorEnvioConnected(env) ? stateLabel('conectado') : stateLabel('nao_conectado'),
      detail: 'Cotação indisponível até o adaptador ser testado. Entrega local em Recife segue pela configuração da loja.',
    },
    {
      id: 'instagram',
      name: 'Instagram',
      state: igConnected ? 'conectado' : 'nao_conectado',
      label: stateLabel(igConnected ? 'conectado' : 'nao_conectado'),
      detail: 'Falta a conta conectada e a autorização do responsável para publicar.',
    },
    {
      id: 'tiktok',
      name: 'TikTok',
      state: ttConnected ? 'conectado' : 'nao_conectado',
      label: stateLabel(ttConnected ? 'conectado' : 'nao_conectado'),
      detail: 'Falta a conta conectada e a autorização do responsável para publicar.',
    },
    {
      id: 'google-ads',
      name: 'Google Ads',
      state: isGoogleAdsConnected(env) ? 'conectado' : 'nao_conectado',
      label: stateLabel(isGoogleAdsConnected(env) ? 'conectado' : 'nao_conectado'),
      detail: 'Somente rascunho local. Ativação bloqueada até a integração ser ligada.',
    },
    {
      id: 'meta-ads',
      name: 'Meta Ads',
      state: isMetaAdsConnected(env) ? 'conectado' : 'nao_conectado',
      label: stateLabel(isMetaAdsConnected(env) ? 'conectado' : 'nao_conectado'),
      detail: 'Somente rascunho local. Ativação bloqueada até a integração ser ligada.',
    },
    {
      id: 'publicacao',
      name: 'Publicação automática',
      state: env.PUBLISH_ENABLED === 'true' ? 'conectado' : 'desligado',
      label: stateLabel(env.PUBLISH_ENABLED === 'true' ? 'conectado' : 'desligado'),
      detail: 'Chave PUBLISH_ENABLED. Desligada até autorização expressa do responsável.',
    },
    {
      id: 'anuncios',
      name: 'Ativação de anúncios',
      state: env.ADS_ENABLED === 'true' ? 'conectado' : 'desligado',
      label: stateLabel(env.ADS_ENABLED === 'true' ? 'conectado' : 'desligado'),
      detail: 'Chave ADS_ENABLED. Desligada até autorização expressa do responsável.',
    },
  ];
}
