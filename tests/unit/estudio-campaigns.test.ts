import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { canActivateCampaign } from '@/lib/domain/content';
import {
  activateCampaign,
  authorizeCampaignBudget,
  campaignReport,
  changeCampaignBudget,
  createCampaign,
  editCampaign,
  pauseCampaign,
  requestCampaignApproval,
  canAuthorizeBudget,
  type CampaignInput,
} from '@/lib/services/campaigns';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const SEM_ADS = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const ADS_LIGADO_SEM_CREDENCIAL = { NODE_ENV: 'test', ADS_ENABLED: 'true' } as NodeJS.ProcessEnv;
const ADS_LIGADO_COM_CREDENCIAL = {
  NODE_ENV: 'test',
  ADS_ENABLED: 'true',
  GOOGLE_ADS_DEVELOPER_TOKEN: 'token-de-teste',
  GOOGLE_ADS_CUSTOMER_ID: '123',
} as NodeJS.ProcessEnv;

const GESTAO = { name: 'Marina Responsável', roles: ['gestao' as const] };
const EDITOR = { name: 'Ana Editora', roles: ['estudio' as const] };
const EDITOR_E_GESTAO = { name: 'Rui Dono', roles: ['estudio' as const, 'gestao' as const] };

const base: CampaignInput = {
  name: 'Camisa de linho · pesquisa',
  channel: 'google_ads',
  productId: 'p-camisa-linho',
  objective: 'Vendas de camisas de linho',
  audience: 'Recife e região metropolitana',
  startAt: '2027-01-10',
  endAt: '2027-01-31',
  dailyBudgetCents: 5000,
};

beforeEach(() => resetState());

async function campanhaAprovada(): Promise<string> {
  const c = await createCampaign(base, EDITOR.name, NOW);
  if (!c.ok) throw new Error(c.error);
  await requestCampaignApproval(c.campaignId, EDITOR.name, NOW);
  const auth = await authorizeCampaignBudget(c.campaignId, { by: 'Marina Responsável', dailyBudgetCents: 5000, limitCents: 6000, accountConfirmed: true }, GESTAO, NOW);
  if (!auth.ok) throw new Error(auth.error);
  return c.campaignId;
}

function statusOf(id: string) {
  return getState().campaigns.find((x) => x.id === id)!.status;
}

describe('criação de rascunho', () => {
  it('editor cria rascunho com orçamento diário em centavos', async () => {
    const r = await createCampaign(base, EDITOR.name, NOW);
    expect(r.ok).toBe(true);
    const c = getState().campaigns.find((x) => x.id === (r.ok ? r.campaignId : ''))!;
    expect(c.status).toBe('rascunho');
    expect(c.dailyBudgetCents).toBe(5000);
  });

  it('orçamento zero ou período invertido são recusados, com o campo indicado', async () => {
    const zero = await createCampaign({ ...base, dailyBudgetCents: 0 }, EDITOR.name, NOW);
    expect(zero.ok).toBe(false);
    if (!zero.ok) expect(zero.field).toBe('orcamento');
    const invertido = await createCampaign({ ...base, startAt: '2027-02-10', endAt: '2027-01-01' }, EDITOR.name, NOW);
    expect(invertido.ok).toBe(false);
    if (!invertido.ok) expect(invertido.field).toBe('termino');
  });

  it('canal fora de Google Ads e Meta Ads é recusado', async () => {
    const r = await createCampaign({ ...base, channel: 'tiktok' }, EDITOR.name, NOW);
    expect(r.ok).toBe(false);
  });
});

describe('autorização de verba', () => {
  it('só o papel de gestão pode autorizar: editor é recusado e nada muda', async () => {
    const c = await createCampaign(base, EDITOR.name, NOW);
    if (!c.ok) throw new Error(c.error);
    await requestCampaignApproval(c.campaignId, EDITOR.name, NOW);
    expect(canAuthorizeBudget(EDITOR.roles)).toBe(false);
    const r = await authorizeCampaignBudget(c.campaignId, { by: 'Ana', dailyBudgetCents: 5000, limitCents: 5000, accountConfirmed: true }, EDITOR, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('não autorizam gasto');
    expect(statusOf(c.campaignId)).toBe('aguardando_aprovacao');
  });

  it('quem tem os dois papéis pode autorizar, com valor igual ao pedido e limite não menor', async () => {
    const c = await createCampaign(base, EDITOR.name, NOW);
    if (!c.ok) throw new Error(c.error);
    await requestCampaignApproval(c.campaignId, EDITOR.name, NOW);
    const valorErrado = await authorizeCampaignBudget(c.campaignId, { by: 'Rui', dailyBudgetCents: 4000, limitCents: 5000, accountConfirmed: true }, EDITOR_E_GESTAO, NOW);
    expect(valorErrado.ok).toBe(false);
    const limiteMenor = await authorizeCampaignBudget(c.campaignId, { by: 'Rui', dailyBudgetCents: 5000, limitCents: 4000, accountConfirmed: true }, EDITOR_E_GESTAO, NOW);
    expect(limiteMenor.ok).toBe(false);
    const semNome = await authorizeCampaignBudget(c.campaignId, { by: ' ', dailyBudgetCents: 5000, limitCents: 5000, accountConfirmed: true }, EDITOR_E_GESTAO, NOW);
    expect(semNome.ok).toBe(false);
    const ok = await authorizeCampaignBudget(c.campaignId, { by: 'Rui Dono', dailyBudgetCents: 5000, limitCents: 6000, accountConfirmed: true }, EDITOR_E_GESTAO, NOW);
    expect(ok.ok).toBe(true);
    const camp = getState().campaigns.find((x) => x.id === c.campaignId)!;
    expect(camp.status).toBe('aprovada');
    expect(camp.budgetAuthorization?.by).toBe('Rui Dono');
  });
});

describe('ativação bloqueada', () => {
  it('sem ADS_ENABLED a campanha fica bloqueada com a mensagem de integração', async () => {
    const id = await campanhaAprovada();
    const r = await activateCampaign(id, 'Ana', NOW, SEM_ADS);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Integração de anúncios não conectada');
    expect(statusOf(id)).toBe('aprovada');
    expect(getState().audit.some((a) => a.area === 'campanhas' && a.text.includes('ativação bloqueada'))).toBe(true);
  });

  it('com a chave ligada mas sem conexão, continua bloqueada', async () => {
    const id = await campanhaAprovada();
    const r = await activateCampaign(id, 'Ana', NOW, ADS_LIGADO_SEM_CREDENCIAL);
    expect(r.ok).toBe(false);
    expect(statusOf(id)).toBe('aprovada');
  });

  it('com credencial presente, o adaptador ainda recusa com "Integração desligada"', async () => {
    const id = await campanhaAprovada();
    const r = await activateCampaign(id, 'Ana', NOW, ADS_LIGADO_COM_CREDENCIAL);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe('Integração desligada');
    expect(statusOf(id)).toBe('aprovada');
  });

  it('regra de ativação exige verba autorizada', () => {
    expect(canActivateCampaign({ status: 'aprovada', dailyBudgetCents: 5000, budgetAuthorization: undefined }, { adsEnabled: true, connected: true }).ok).toBe(false);
  });
});

describe('alteração de verba', () => {
  it('alterar a verba de uma campanha aprovada exige nova autorização', async () => {
    const id = await campanhaAprovada();
    const r = await changeCampaignBudget(id, 7000, 'Ana', NOW);
    expect(r.ok).toBe(true);
    const camp = getState().campaigns.find((x) => x.id === id)!;
    expect(camp.budgetAuthorization).toBeUndefined();
    expect(camp.status).toBe('aguardando_aprovacao');
    const ativar = await activateCampaign(id, 'Ana', NOW, ADS_LIGADO_COM_CREDENCIAL);
    expect(ativar.ok).toBe(false);
  });

  it('campanha ativa precisa ser pausada antes de mudar a verba', async () => {
    const id = await campanhaAprovada();
    const camp = getState().campaigns.find((x) => x.id === id)!;
    camp.status = 'ativa';
    const r = await changeCampaignBudget(id, 7000, 'Ana', NOW);
    expect(r.ok).toBe(false);
    const pausa = await pauseCampaign(id, 'Ana', NOW);
    expect(pausa.ok).toBe(true);
    expect(statusOf(id)).toBe('pausada');
  });
});

describe('relatório honesto', () => {
  it('sem medição mostra "Sem medição disponível", a fonte e o período', () => {
    const rep = campaignReport({ channel: 'meta_ads', startAt: '2027-01-10', endAt: '2027-01-31' }, SEM_ADS);
    expect(rep.metrics).toBeNull();
    expect(rep.message).toBe('Sem medição disponível');
    expect(rep.source).toContain('Meta Ads');
    expect(rep.period).toBe('10/01/2027 a 31/01/2027');
  });
});

describe('edição da campanha', () => {
  async function rascunho() {
    const c = await createCampaign({ ...base, startAt: undefined, endAt: undefined }, EDITOR.name, NOW);
    if (!c.ok) throw new Error(c.error);
    return c.campaignId;
  }
  const doId = (id: string) => getState().campaigns.find((x) => x.id === id)!;

  it('rascunho muda na mesma campanha, com o que mudou no histórico', async () => {
    const id = await rascunho();
    const total = getState().campaigns.length;
    const r = await editCampaign(id, { ...base, audience: 'Olinda', textos: 'Linho para o verão' }, EDITOR.name, NOW);
    expect(r).toMatchObject({ ok: true, mudou: ['público', 'período', 'textos'], pedeNovaAutorizacao: false });
    expect(getState().campaigns).toHaveLength(total);
    expect(doId(id)).toMatchObject({ startAt: '2027-01-10', endAt: '2027-01-31', audience: 'Olinda', status: 'rascunho' });
    expect(getState().audit.at(-1)!.text).toContain('Mudou: público, período, textos');
  });

  it('sem mudança, não grava histórico', async () => {
    const id = await rascunho();
    const antes = getState().audit.length;
    expect(await editCampaign(id, { ...base, startAt: undefined, endAt: undefined }, EDITOR.name, NOW)).toMatchObject({ ok: true, mudou: [] });
    expect(getState().audit).toHaveLength(antes);
  });

  it('o orçamento ainda não definido pode continuar assim no rascunho, mas não pode ser apagado', async () => {
    expect((await editCampaign('camp-linho-google', { ...base, dailyBudgetCents: 0 }, EDITOR.name, NOW)).ok).toBe(true);
    const id = await rascunho();
    const r = await editCampaign(id, { ...base, dailyBudgetCents: 0 }, EDITOR.name, NOW);
    expect(r).toMatchObject({ ok: false, field: 'orcamento' });
  });

  it('pausada: mudar orçamento ou conta derruba a autorização; mudar o texto, não', async () => {
    const id = await campanhaAprovada();
    doId(id).status = 'pausada';
    await editCampaign(id, { ...base, textos: 'Novo texto' }, EDITOR.name, NOW);
    expect(doId(id).budgetAuthorization).toBeDefined();
    const r = await editCampaign(id, { ...base, textos: 'Novo texto', dailyBudgetCents: 7000 }, EDITOR.name, NOW);
    expect(r).toMatchObject({ ok: true, mudou: ['orçamento'], pedeNovaAutorizacao: true });
    expect(doId(id)).toMatchObject({ status: 'pausada', dailyBudgetCents: 7000 });
    expect(doId(id).budgetAuthorization).toBeUndefined();
    expect((await activateCampaign(id, 'Ana', NOW, ADS_LIGADO_COM_CREDENCIAL)).ok).toBe(false);
  });

  it('à espera da verba, aprovada ou ativa não edita; dados inválidos são recusados', async () => {
    const id = await rascunho();
    expect(await editCampaign(id, { ...base, objective: '' }, EDITOR.name, NOW)).toMatchObject({ ok: false, field: 'objetivo' });
    for (const status of ['aguardando_aprovacao', 'aprovada', 'ativa'] as const) {
      doId(id).status = status;
      expect((await editCampaign(id, base, EDITOR.name, NOW)).ok).toBe(false);
    }
    expect(doId(id).startAt).toBeUndefined();
  });
});
