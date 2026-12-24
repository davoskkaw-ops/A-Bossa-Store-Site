// Fila de verbas da gestão: a mesma server action que a tela usa, com cada papel de conta.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@/lib/data/types';
import { getState, resetState } from '@/lib/data/store';

const sessao = vi.hoisted(() => ({ atual: { id: 'u', name: 'Marina Responsável', roles: ['gestao'] as string[] } }));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  // Mesma regra de lib/auth/session.ts: sem um dos papéis pedidos, a pessoa é mandada para fora.
  requireRole: async (permitidos: Role[]) => {
    if (!sessao.atual.roles.some((r) => permitidos.includes(r as Role))) throw new Error('REDIRECT /');
    return sessao.atual;
  },
}));

import { autorizarVerbaAction, recusarVerbaAction } from '@/app/actions/admin';
import { autorizarVerba } from '@/app/actions/estudio';
import { authorizeCampaignBudget, createCampaign, refuseCampaignBudget, requestCampaignApproval, verbasAguardando, verbasParaDecidir } from '@/lib/services/campaigns';

const NOW = new Date('2026-12-23T12:00:00.000Z');
const env = { NODE_ENV: 'test' } as NodeJS.ProcessEnv;
const entrar = (...roles: Role[]) => {
  sessao.atual = { id: 'u', name: 'Marina Responsável', roles };
};
const campanha = (id: string) => getState().campaigns.find((c) => c.id === id)!;

async function pedida(): Promise<string> {
  const c = await createCampaign(
    { name: 'Camisa · pesquisa', channel: 'google_ads', productId: 'p-camisa-linho', objective: 'Vendas', audience: 'Recife', startAt: '2027-01-10', endAt: '2027-01-31', dailyBudgetCents: 3000 },
    'Ana Editora',
    NOW,
  );
  if (!c.ok) throw new Error(c.error);
  await requestCampaignApproval(c.campaignId, 'Ana Editora', NOW);
  return c.campaignId;
}

beforeEach(() => {
  resetState();
  entrar('gestao');
});

describe('quem decide a verba', () => {
  it('gestão autoriza conta, valor e limite, e o registro leva o nome da sessão', async () => {
    const id = await pedida();
    const r = await autorizarVerbaAction({ campanha: id, contaConfirmada: true, valor: '30,00', limite: '40,00' });
    expect(r.ok).toBe(true);
    expect(campanha(id).status).toBe('aprovada');
    expect(campanha(id).budgetAuthorization).toMatchObject({ by: 'Marina Responsável', dailyBudgetCents: 3000, limitCents: 4000 });
  });

  it.each([['estudio'], ['expedicao'], ['cliente']] as [Role][])('%s não autoriza nem recusa, e nada muda', async (papel) => {
    const id = await pedida();
    entrar(papel);
    await expect(autorizarVerbaAction({ campanha: id, contaConfirmada: true, valor: '30,00', limite: '40,00' })).rejects.toThrow('REDIRECT');
    await expect(recusarVerbaAction(id, 'Valor alto para o mês')).rejects.toThrow('REDIRECT');
    const ator = { name: 'Outra pessoa', roles: [papel] };
    expect((await authorizeCampaignBudget(id, { by: 'x', dailyBudgetCents: 3000, limitCents: 3000, accountConfirmed: true }, ator, NOW)).ok).toBe(false);
    expect((await refuseCampaignBudget(id, 'Valor alto para o mês', ator, NOW)).ok).toBe(false);
    expect(campanha(id).status).toBe('aguardando_aprovacao');
    expect(campanha(id).budgetAuthorization).toBeUndefined();
  });

  it('no estúdio, só quem também é da gestão autoriza', async () => {
    const id = await pedida();
    const fd = new FormData();
    fd.set('campanha', id);
    fd.set('conta', '1');
    fd.set('valor', '30,00');
    fd.set('limite', '30,00');
    entrar('estudio');
    expect((await autorizarVerba({}, fd)).error).toContain('não autorizam gasto');
    entrar('estudio', 'gestao');
    expect((await autorizarVerba({}, fd)).message).toContain('Verba autorizada');
    expect(campanha(id).budgetAuthorization?.by).toBe('Marina Responsável');
  });
});

describe('o que o responsável precisa confirmar', () => {
  it('sem confirmar a conta, com valor diferente ou limite menor, não autoriza', async () => {
    const id = await pedida();
    const pedir = (p: Partial<{ contaConfirmada: boolean; valor: string; limite: string }>) =>
      autorizarVerbaAction({ campanha: id, contaConfirmada: true, valor: '30,00', limite: '40,00', ...p });
    expect(await pedir({ contaConfirmada: false })).toMatchObject({ ok: false, erros: { conta: expect.any(String) } });
    expect(await pedir({ valor: '' })).toMatchObject({ ok: false, erros: { valor: expect.any(String) } });
    expect(await pedir({ limite: 'abc' })).toMatchObject({ ok: false, erros: { limite: expect.any(String) } });
    expect((await pedir({ valor: '35,00' })).ok).toBe(false);
    expect((await pedir({ limite: '20,00' })).ok).toBe(false);
    expect(campanha(id).status).toBe('aguardando_aprovacao');
  });

  it('recusar pede o motivo, volta a campanha para rascunho e some da fila', async () => {
    const id = await pedida();
    expect(verbasAguardando(getState())).toBe(1);
    expect((await recusarVerbaAction(id, ' ')).ok).toBe(false);
    expect((await recusarVerbaAction(id, 'Valor alto para o mês')).ok).toBe(true);
    expect(campanha(id).status).toBe('rascunho');
    expect(campanha(id).budgetRefusal).toMatchObject({ by: 'Marina Responsável', reason: 'Valor alto para o mês' });
    expect(verbasAguardando(getState())).toBe(0);
    // Pedir de novo abre outra decisão, sem carregar a recusa anterior.
    await requestCampaignApproval(id, 'Ana Editora', NOW);
    expect(campanha(id).budgetRefusal).toBeUndefined();
  });
});

describe('o que a fila mostra', () => {
  it('traz peça, criativo aprovado, conta com o estado real, valor e período', async () => {
    const id = await pedida();
    const antes = (await verbasParaDecidir(env)).aguardando.find((v) => v.id === id)!;
    expect(antes).toMatchObject({ peca: 'Camisa de linho', valorCents: 3000, periodo: '10/01/2027 a 31/01/2027', conta: 'Google Ads', contaConectada: false });
    expect(antes.criativo).toBeUndefined();

    getState().contentJobs.push({
      id: 'job-anuncio', productId: 'p-camisa-linho', channels: ['google_ads'], format: 'anuncio', status: 'aprovado', approvedBy: 'Ana Editora', approvedVersionId: 'v1', regenerationsUsed: 0,
      versions: [{ id: 'v1', caption: 'Camisa em linho.', assetAlt: 'Anúncio', art: 'camisa', createdAt: NOW.toISOString(), titulo: 'Camisa de linho' }], createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
    });
    const depois = (await verbasParaDecidir(env)).aguardando.find((v) => v.id === id)!;
    expect(depois.criativo).toMatchObject({ versao: 1, aprovadoPor: 'Ana Editora' });
  });

  it('guarda a decisão com quem e quando', async () => {
    const id = await pedida();
    await autorizarVerbaAction({ campanha: id, contaConfirmada: true, valor: '30,00', limite: '40,00' });
    const { aguardando, decididas } = await verbasParaDecidir(env);
    expect(aguardando).toHaveLength(0);
    expect(decididas[0]).toMatchObject({ id, decisao: 'autorizada', por: 'Marina Responsável', limiteCents: 4000 });
  });
});
