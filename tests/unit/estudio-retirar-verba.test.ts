import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import {
  activateCampaign,
  authorizeCampaignBudget,
  createCampaign,
  refuseCampaignBudget,
  requestCampaignApproval,
  verbasAguardando,
  verbasParaDecidir,
  withdrawCampaignRequest,
} from '@/lib/services/campaigns';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const DEPOIS = new Date('2026-12-23T15:00:00.000Z');
const GESTAO = { name: 'Marina Responsável', roles: ['cliente' as const, 'gestao' as const] };

beforeEach(() => resetState());

async function pedida() {
  const c = await createCampaign(
    { name: 'Camisa · pesquisa', channel: 'google_ads', objective: 'Vendas', audience: 'Recife', startAt: '2027-01-10', endAt: '2027-01-31', dailyBudgetCents: 3000 },
    'Ana Editora',
    NOW,
  );
  if (!c.ok) throw new Error(c.error);
  await requestCampaignApproval(c.campaignId, 'Ana Editora', NOW);
  return c.campaignId;
}
const campanha = (id: string) => getState().campaigns.find((c) => c.id === id)!;

describe('retirar o pedido de verba', () => {
  it('volta para rascunho, some da fila da gestão e registra quem retirou e quando', async () => {
    const id = await pedida();
    expect((await verbasParaDecidir({ NODE_ENV: 'test' })).aguardando.map((v) => v.id)).toEqual([id]);
    expect(await withdrawCampaignRequest(id, 'Ana Editora', DEPOIS)).toEqual({ ok: true });
    expect(campanha(id)).toMatchObject({ status: 'rascunho', updatedAt: DEPOIS.toISOString() });
    expect(campanha(id).budgetAuthorization).toBeUndefined();
    const fila = await verbasParaDecidir({ NODE_ENV: 'test' });
    expect(fila.aguardando).toEqual([]);
    expect(fila.decididas).toEqual([]);
    expect(verbasAguardando(getState())).toBe(0);
    expect(getState().audit.at(-1)).toMatchObject({ actor: 'Ana Editora', at: DEPOIS.toISOString(), area: 'campanhas', text: `Campanha ${id}: pedido de verba retirado por Ana Editora.` });
  });

  it('pedido retirado não pode mais ser autorizado nem recusado; dá para pedir de novo', async () => {
    const id = await pedida();
    await withdrawCampaignRequest(id, 'Ana Editora', DEPOIS);
    expect((await authorizeCampaignBudget(id, { by: 'Marina Responsável', dailyBudgetCents: 3000, limitCents: 3000, accountConfirmed: true }, GESTAO, DEPOIS)).ok).toBe(false);
    expect((await refuseCampaignBudget(id, 'Valor alto', GESTAO, DEPOIS)).ok).toBe(false);
    expect((await activateCampaign(id, 'Ana Editora', DEPOIS, { NODE_ENV: 'test' })).ok).toBe(false);
    expect((await requestCampaignApproval(id, 'Ana Editora', DEPOIS)).ok).toBe(true);
  });

  it('depois da decisão da gestão, não há pedido para retirar', async () => {
    const id = await pedida();
    await authorizeCampaignBudget(id, { by: 'Marina Responsável', dailyBudgetCents: 3000, limitCents: 3000, accountConfirmed: true }, GESTAO, NOW);
    const antes = getState().audit.length;
    expect(await withdrawCampaignRequest(id, 'Ana Editora', DEPOIS)).toEqual({ ok: false, error: 'Este pedido já foi decidido ou retirado.' });
    expect(campanha(id).status).toBe('aprovada');
    expect(campanha(id).budgetAuthorization).toBeDefined();
    expect(getState().audit).toHaveLength(antes);
    expect((await withdrawCampaignRequest('nao-existe', 'Ana Editora', DEPOIS)).ok).toBe(false);
  });
});
