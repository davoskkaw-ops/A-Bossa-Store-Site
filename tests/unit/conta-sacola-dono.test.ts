// De quem é cada linha da sacola guardada no navegador: nada de uma conta passa para outra pessoa.
import { describe, expect, it } from 'vitest';
import {
  entrarNaConta,
  lerSacolaGuardada,
  linhasVisiveis,
  mudarSacola,
  perderSessao,
  sacolaConfirmada,
  SACOLA_VAZIA,
  VISITANTE,
} from '@/lib/domain/cart';

const ANA = 'u-ana111';
const BIA = 'u-bia222';
const camisa = { productId: 'p-camisa-linho', variantId: 'CAM-LIN-MAR-M', qty: 2 };
const bolsa = { productId: 'p-bolsa-couro', variantId: 'BOL-COU-CAR', qty: 1 };
const cinto = { productId: 'p-cinto-couro', variantId: 'CIN-COU-CAF-90', qty: 1 };
const deAna = (...linhas: (typeof camisa)[]) => sacolaConfirmada(SACOLA_VAZIA, ANA, linhas);

describe('marca de quem pôs a peça', () => {
  it('sem conta, a linha é de visitante; na conta, é da conta', () => {
    expect(mudarSacola(SACOLA_VAZIA, null, [camisa]).linhas).toEqual([{ ...camisa, dono: VISITANTE }]);
    expect(mudarSacola(deAna(), ANA, [camisa])).toEqual({ linhas: [{ ...camisa, dono: ANA }], conta: ANA, pendente: 'gravar' });
  });

  it('lê o que o navegador já tinha guardado antes das marcas', () => {
    expect(lerSacolaGuardada([camisa], null)).toEqual({ linhas: [{ ...camisa, dono: VISITANTE }] });
    expect(lerSacolaGuardada([camisa], { conta: ANA, pendente: true })).toEqual({
      linhas: [{ ...camisa, dono: ANA }],
      conta: ANA,
      pendente: 'gravar',
    });
  });

  it('ida e volta pelo armazenamento não muda nada, e lixo vira sacola vazia', () => {
    const { linhas, ...conta } = perderSessao(mudarSacola(deAna(bolsa), ANA, [camisa]));
    expect(lerSacolaGuardada(JSON.parse(JSON.stringify(linhas)), JSON.parse(JSON.stringify(conta)))).toEqual({ linhas, ...conta });
    expect(lerSacolaGuardada('x', 7)).toEqual(SACOLA_VAZIA);
    expect(lerSacolaGuardada([null, 3, { ...camisa, qty: 99 }], { conta: 5 })).toEqual(SACOLA_VAZIA);
  });

  it('a mesma peça de donos diferentes não se mistura', () => {
    const g = lerSacolaGuardada([{ ...camisa, dono: ANA }, { ...camisa, qty: 1, dono: VISITANTE }], { conta: ANA, pendente: 'unir', semSessao: true });
    expect(linhasVisiveis(g, null)).toEqual([{ ...camisa, qty: 1 }]);
    expect(linhasVisiveis(g, ANA)).toEqual([camisa]);
    expect(linhasVisiveis(g, BIA)).toEqual([]);
  });
});

describe('ao entrar numa conta', () => {
  it('visitante entra: as linhas dele se unem às da conta', () => {
    const g = entrarNaConta(mudarSacola(SACOLA_VAZIA, null, [camisa]), ANA);
    expect(g).toEqual({ linhas: [{ ...camisa, dono: ANA }], conta: ANA, pendente: 'unir' });
  });

  it('navegador vazio também pede a união: a sacola guardada na conta nunca é trocada por uma vazia', () => {
    expect(entrarNaConta(SACOLA_VAZIA, ANA)).toEqual({ linhas: [], conta: ANA, pendente: 'unir' });
  });

  it('a mesma conta, com a página recarregada, segue como estava', () => {
    expect(entrarNaConta(deAna(camisa), ANA)).toEqual(deAna(camisa));
    const mudou = mudarSacola(deAna(camisa), ANA, [bolsa]);
    expect(entrarNaConta(mudou, ANA)).toEqual(mudou);
  });

  it('outra conta entra: as linhas da anterior são apagadas deste navegador', () => {
    const g = entrarNaConta(deAna(camisa, bolsa), BIA);
    expect(g).toEqual({ linhas: [], conta: BIA, pendente: 'unir' });
  });

  it('outra conta entra depois de um visitante: só as do visitante passam', () => {
    const sessaoAcabou = perderSessao(mudarSacola(deAna(camisa), ANA, [camisa, bolsa]));
    const g = entrarNaConta(mudarSacola(sessaoAcabou, null, [cinto]), BIA);
    expect(g.linhas).toEqual([{ ...cinto, dono: BIA }]);
  });
});

describe('sessão que acabou com a página aberta', () => {
  const acabou = perderSessao(mudarSacola(deAna(camisa), ANA, [{ ...camisa, qty: 4 }, bolsa]));

  it('com mudança pendente, as linhas continuam marcadas e fora da vista de quem está sem conta', () => {
    expect(acabou).toMatchObject({ conta: ANA, pendente: 'unir', semSessao: true });
    expect(acabou.linhas.map((l) => l.dono)).toEqual([ANA, ANA]);
    expect(linhasVisiveis(acabou, null)).toEqual([]);
  });

  it('mudar de novo na mesma página mantém a marca', () => {
    const g = mudarSacola(acabou, ANA, [bolsa]);
    expect(g).toEqual({ linhas: [{ ...bolsa, dono: ANA }], conta: ANA, pendente: 'unir', semSessao: true });
  });

  it('o que um visitante põe depois não apaga nem herda as linhas guardadas', () => {
    const g = mudarSacola(acabou, null, [cinto]);
    expect(linhasVisiveis(g, null)).toEqual([cinto]);
    expect(linhasVisiveis(g, ANA)).toEqual([{ ...camisa, qty: 4 }, bolsa]);
  });

  it('a mesma conta volta: as linhas se unem à sacola dela', () => {
    const g = entrarNaConta(acabou, ANA);
    expect(g).toEqual({ linhas: [{ ...camisa, qty: 4, dono: ANA }, { ...bolsa, dono: ANA }], conta: ANA, pendente: 'unir' });
  });

  it('outra conta entra: nada da primeira chega a ela', () => {
    expect(entrarNaConta(acabou, BIA)).toEqual({ linhas: [], conta: BIA, pendente: 'unir' });
  });

  it('sem mudança pendente, nada fica no navegador: a conta já tem tudo', () => {
    expect(perderSessao(deAna(camisa))).toEqual(SACOLA_VAZIA);
    expect(perderSessao(mudarSacola(SACOLA_VAZIA, null, [cinto])).linhas).toHaveLength(1);
  });
});

describe('sair e duas abas', () => {
  it('depois de sair, a mudança feita na outra aba é de visitante e não traz nada da conta', () => {
    const depoisDeSair = mudarSacola(SACOLA_VAZIA, null, [cinto]);
    expect(depoisDeSair).toEqual({ linhas: [{ ...cinto, dono: VISITANTE }] });
    expect(entrarNaConta(depoisDeSair, BIA).linhas).toEqual([{ ...cinto, dono: BIA }]);
  });

  it('a conta confirmou: não há mais nada pendente', () => {
    const g = sacolaConfirmada(mudarSacola(deAna(camisa), ANA, [bolsa]), ANA, [bolsa]);
    expect(g).toEqual({ linhas: [{ ...bolsa, dono: ANA }], conta: ANA });
  });
});
