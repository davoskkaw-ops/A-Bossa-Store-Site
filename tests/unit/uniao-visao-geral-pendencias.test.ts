import { describe, expect, it } from 'vitest';
import { outrasPendencias } from '@/components/admin/outras-pendencias';

// A Visão geral mostra as três linhas do guia em "Para resolver hoje". O que mais pede ação
// (conciliação, contestação, verba de campanha e alerta de acesso) vira uma só linha de apoio, sem empurrar o quadro.
describe('Visão geral: pendências além das três linhas do guia', () => {
  const nada = { conciliacao: 0, contestacoes: 0, verbas: 0, acesso: 0 };

  it('sem nada além das três linhas, não mostra linha de apoio', () => {
    expect(outrasPendencias(nada, 'hoje')).toBeNull();
  });

  it('um só tipo de pendência diz o que é e leva à fila dele', () => {
    expect(outrasPendencias({ ...nada, conciliacao: 1 }, 'hoje')).toEqual({
      total: 1, texto: 'Mais 1 pagamento em conciliação', href: '/admin/pedidos?pagamento=conciliacao',
    });
    expect(outrasPendencias({ ...nada, conciliacao: 2 }, 'hoje')).toEqual({
      total: 2, texto: 'Mais 2 pagamentos em conciliação', href: '/admin/pedidos?pagamento=conciliacao',
    });
    expect(outrasPendencias({ ...nada, contestacoes: 1 }, 'hoje')).toEqual({
      total: 1, texto: 'Mais 1 cobrança em contestação', href: '/admin/pedidos?pagamento=contestacao',
    });
    expect(outrasPendencias({ ...nada, contestacoes: 3 }, 'hoje')).toEqual({
      total: 3, texto: 'Mais 3 cobranças em contestação', href: '/admin/pedidos?pagamento=contestacao',
    });
    expect(outrasPendencias({ ...nada, verbas: 1 }, '7d')).toEqual({
      total: 1, texto: 'Mais 1 verba de campanha à espera', href: '/admin/financeiro/verbas?periodo=7d',
    });
    expect(outrasPendencias({ ...nada, verbas: 2 }, 'hoje')).toEqual({
      total: 2, texto: 'Mais 2 verbas de campanha à espera', href: '/admin/financeiro/verbas?periodo=hoje',
    });
    expect(outrasPendencias({ ...nada, acesso: 1 }, 'hoje')).toEqual({
      total: 1, texto: 'Mais 1 alerta de acesso', href: '/admin/avisos#avisos-acesso',
    });
    expect(outrasPendencias({ ...nada, acesso: 4 }, 'hoje')).toEqual({
      total: 4, texto: 'Mais 4 alertas de acesso', href: '/admin/avisos#avisos-acesso',
    });
  });

  it('mais de um tipo soma tudo e leva a Avisos', () => {
    expect(outrasPendencias({ conciliacao: 1, contestacoes: 0, verbas: 2, acesso: 0 }, 'hoje')).toEqual({
      total: 3, texto: 'Mais 3 pendências em Avisos', href: '/admin/avisos',
    });
    expect(outrasPendencias({ conciliacao: 1, contestacoes: 1, verbas: 1, acesso: 5 }, 'hoje')).toEqual({
      total: 8, texto: 'Mais 8 pendências em Avisos', href: '/admin/avisos',
    });
  });
});
