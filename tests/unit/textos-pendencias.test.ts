import { beforeEach, describe, expect, it } from 'vitest';
import { getState, resetState } from '@/lib/data/store';
import { auditarQualidade } from '@/lib/domain/quality';
import { LINKS_PADRAO } from '@/lib/domain/textos-padrao';
import { LINKS, publicar, salvar } from '@/lib/services/textos';

const AGORA = new Date('2026-12-24T12:00:00.000Z');
const campo = (id: string) => `/admin/configuracoes/textos?grupo=links#${id}`;
const daLoja = () => auditarQualidade(getState(), AGORA).filter((a) => a.area === 'textos');

beforeEach(() => resetState());

describe('T7: pendências dos textos da loja em Qualidade', () => {
  it('sem nada publicado, aponta cada canal sem endereço e a lista sem conferência, com link para o campo', () => {
    expect(daLoja().map((a) => [a.item, a.href])).toEqual([
      ['Instagram', campo('instagram')],
      ['TikTok', campo('tiktok')],
      ['WhatsApp', campo('whatsapp')],
      ['Meios de pagamento', campo('meios-de-pagamento')],
    ]);
    expect(daLoja().at(-1)!.detalhe).toBe('Lista de meios de pagamento ainda não conferida com a conta do Mercado Pago.');
  });

  it('o rascunho não resolve; o que foi publicado sim', () => {
    const s = getState();
    const pronto = {
      ...LINKS_PADRAO,
      instagram: 'https://www.instagram.com/bossa.store',
      tiktok: 'https://www.tiktok.com/@bossa.store',
      conferencia: { por: 'Gestão', em: AGORA.toISOString() },
    };
    salvar(s, LINKS, pronto, 'Gestão', AGORA);
    expect(daLoja()).toHaveLength(4);
    publicar(s, LINKS, pronto, 'Gestão', AGORA);
    expect(daLoja().map((a) => a.item)).toEqual(['WhatsApp']);
  });
});
