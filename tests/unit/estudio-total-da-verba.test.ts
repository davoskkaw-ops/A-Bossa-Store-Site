import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { canActivateCampaign, canRequestCampaignApproval, diasDaCampanha } from '@/lib/domain/content';
import { authorizeCampaignBudget, createCampaign, editCampaign, listCampaigns, requestCampaignApproval, verbasParaDecidir, withdrawCampaignRequest, type CampaignInput } from '@/lib/services/campaigns';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const GESTAO = { name: 'Marina Responsável', roles: ['gestao' as const] };
const base: CampaignInput = { name: 'Camisa · pesquisa', channel: 'google_ads', objective: 'Vendas', audience: 'Recife', startAt: '2027-01-10', endAt: '2027-01-31', dailyBudgetCents: 3000 };
const LIGADO = { adsEnabled: true, connected: true };

beforeEach(() => resetState());

async function rascunho(dados: Partial<CampaignInput> = {}) {
  const c = await createCampaign({ ...base, ...dados }, 'Ana', NOW);
  if (!c.ok) throw new Error(c.error);
  return c.campaignId;
}
const doId = (id: string) => getState().campaigns.find((c) => c.id === id)!;
const autorizar = (id: string, mais: { limitCents?: number; totalPedidoCents?: number } = {}) =>
  authorizeCampaignBudget(id, { by: 'Marina Responsável', dailyBudgetCents: 3000, limitCents: 4000, accountConfirmed: true, ...mais }, GESTAO, NOW);

describe('período e total máximo da verba', () => {
  it('conta o primeiro e o último dia, também na virada de mês e de ano', () => {
    expect(diasDaCampanha({ startAt: '2027-01-10', endAt: '2027-01-31' })).toBe(22);
    expect(diasDaCampanha({ startAt: '2027-01-10', endAt: '2027-01-10' })).toBe(1);
    expect(diasDaCampanha({ startAt: '2027-12-31', endAt: '2028-03-01' })).toBe(62);
    expect(diasDaCampanha({ startAt: '2027-01-10' })).toBeUndefined();
    expect(diasDaCampanha({})).toBeUndefined();
  });

  it('data que não existe no calendário é recusada', async () => {
    expect(await createCampaign({ ...base, endAt: '2027-02-31' }, 'Ana', NOW)).toMatchObject({ ok: false, field: 'termino' });
    expect(await createCampaign({ ...base, startAt: '2027-13-01' }, 'Ana', NOW)).toMatchObject({ ok: false, field: 'inicio' });
  });

  it('sem início e término não há total, e a verba não pode ser pedida', async () => {
    const id = await rascunho({ endAt: undefined });
    expect(canRequestCampaignApproval(doId(id))).toEqual({ ok: false, reason: 'Defina o início e o término antes de pedir aprovação. Sem eles, não há total máximo.' });
    expect((await requestCampaignApproval(id, 'Ana', NOW)).ok).toBe(false);
    expect(doId(id).status).toBe('rascunho');
    // Pedido antigo, de antes desta regra: a gestão também não autoriza sem total.
    doId(id).status = 'aguardando_aprovacao';
    expect((await autorizar(id)).ok).toBe(false);
    expect(doId(id).budgetAuthorization).toBeUndefined();
  });

  it('a fila da gestão e a lista do estúdio recebem dias e total; a autorização guarda o total máximo', async () => {
    const id = await rascunho();
    await requestCampaignApproval(id, 'Ana', NOW);
    expect((await verbasParaDecidir({ NODE_ENV: 'test' })).aguardando[0]).toMatchObject({ valorCents: 3000, dias: 22, totalCents: 66000 });
    expect((await listCampaigns()).find((c) => c.id === id)).toMatchObject({ totalCents: 66000 });
    expect((await autorizar(id)).ok).toBe(true);
    expect(doId(id).budgetAuthorization).toMatchObject({ limitCents: 4000, totalCents: 88000 });
    expect(getState().audit.at(-1)!.text.replace(/\s/g, ' ')).toContain('limite de R$ 40,00 por dia. Total máximo de R$ 880,00 em 22 dias.');
    expect((await verbasParaDecidir({ NODE_ENV: 'test' })).decididas[0]).toMatchObject({ limiteCents: 4000, totalCents: 88000 });
  });

  it('tela antiga da gestão: o total conferido precisa ser o do pedido atual', async () => {
    const id = await rascunho();
    await requestCampaignApproval(id, 'Ana', NOW);
    await withdrawCampaignRequest(id, 'Ana', NOW);
    await editCampaign(id, { ...base, endAt: '2027-03-31' }, 'Ana', NOW);
    await requestCampaignApproval(id, 'Ana', NOW);
    expect(await autorizar(id, { totalPedidoCents: 66000 })).toEqual({ ok: false, error: 'O período ou o valor do pedido mudou. Confira o novo total antes de autorizar.' });
    expect((await autorizar(id, { totalPedidoCents: 243000 })).ok).toBe(true);
  });

  it('período maior do que o autorizado não ativa', async () => {
    const id = await rascunho();
    await requestCampaignApproval(id, 'Ana', NOW);
    await autorizar(id);
    expect(canActivateCampaign(doId(id), LIGADO).ok).toBe(true);
    doId(id).endAt = '2027-02-28';
    expect(canActivateCampaign(doId(id), LIGADO)).toEqual({ ok: false, reason: 'O total máximo do período passa do que o responsável autorizou. Peça nova autorização da verba.' });
    doId(id).endAt = '2027-01-20';
    expect(canActivateCampaign(doId(id), LIGADO).ok).toBe(true);
    doId(id).budgetAuthorization!.totalCents = undefined;
    expect(canActivateCampaign(doId(id), LIGADO).ok).toBe(false);
  });

  it('pausada: aumentar o período derruba a autorização; encurtar, não', async () => {
    const id = await rascunho();
    await requestCampaignApproval(id, 'Ana', NOW);
    await autorizar(id);
    doId(id).status = 'pausada';
    expect(await editCampaign(id, { ...base, endAt: '2027-01-20' }, 'Ana', NOW)).toMatchObject({ ok: true, pedeNovaAutorizacao: false });
    expect(doId(id).budgetAuthorization).toBeDefined();
    expect(await editCampaign(id, { ...base, endAt: '2027-02-10' }, 'Ana', NOW)).toMatchObject({ ok: true, mudou: ['período'], pedeNovaAutorizacao: true });
    expect(doId(id).budgetAuthorization).toBeUndefined();
  });
});
