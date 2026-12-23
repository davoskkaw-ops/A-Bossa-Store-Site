// Meta Ads: somente rascunho local. Publicar ou ativar lança erro até a integração ser ligada e testada.
// Nenhuma chamada à API da Meta é feita nesta versão.

export interface AdsDraftInput {
  name: string;
  objective: string;
  audience: string;
  dailyBudgetCents: number;
}

export interface AdsDraft extends AdsDraftInput {
  channel: 'meta_ads';
  /** Rascunho nunca sai do servidor da Bossa. */
  remote: false;
}

export function isMetaAdsConnected(env: NodeJS.ProcessEnv): boolean {
  return !!env.META_ADS_ACCESS_TOKEN && !!env.META_ADS_ACCOUNT_ID;
}

export function createMetaAdsDraft(input: AdsDraftInput): AdsDraft {
  return { channel: 'meta_ads', remote: false, ...input };
}

/** Ativar campanha no Meta Ads. Sempre recusa nesta versão. */
export async function activateMetaAdsCampaign(_campaignId: string): Promise<never> {
  throw new Error('Integração desligada');
}
