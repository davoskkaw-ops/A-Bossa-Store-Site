// Google Ads: somente rascunho local. Publicar ou ativar lança erro até a integração ser ligada e testada.
// Nenhuma chamada à API do Google Ads é feita nesta versão.

export interface AdsDraftInput {
  name: string;
  objective: string;
  audience: string;
  dailyBudgetCents: number;
}

export interface AdsDraft extends AdsDraftInput {
  channel: 'google_ads';
  /** Rascunho nunca sai do servidor da Bossa. */
  remote: false;
}

export function isGoogleAdsConnected(env: NodeJS.ProcessEnv): boolean {
  return !!env.GOOGLE_ADS_DEVELOPER_TOKEN && !!env.GOOGLE_ADS_CUSTOMER_ID;
}

export function createGoogleAdsDraft(input: AdsDraftInput): AdsDraft {
  return { channel: 'google_ads', remote: false, ...input };
}

/** Ativar campanha no Google Ads. Sempre recusa nesta versão. */
export async function activateGoogleAdsCampaign(_campaignId: string): Promise<never> {
  throw new Error('Integração desligada');
}
