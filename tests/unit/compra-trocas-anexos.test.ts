// Troca ou devolução por peça, valor calculado no servidor, andamento pela gestão e anexo privado.
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedState } from '@/lib/data/seed';
import type { Order, StoreState } from '@/lib/data/types';
import { ANEXO_LIMITE_BYTES, campoDeArquivoVazio, tipoDoArquivo, validarAnexo, valorDaDevolucao, type TrocaInput } from '@/lib/domain/atendimento';
import { atualizarProtocolo, registrarMensagem, solicitarTroca } from '@/lib/services/atendimento';

const sessao = vi.hoisted(() => ({ user: null as { id: string; roles: string[] } | null }));
vi.mock('@/lib/auth/session', () => ({ getSessionUser: async () => sessao.user }));

/** O leitor de formulários que o Next usa nas ações do servidor (não traz tipos). */
interface LeitorDeFormulario {
  on(evento: 'file', aoReceber: (campo: string, fluxo: NodeJS.ReadableStream, info: { filename?: string; mimeType: string }) => void): void;
  on(evento: 'error', aoFalhar: (erro: unknown) => void): void;
  end(corpo: Buffer): void;
}

const AGORA = new Date('2026-12-24T12:00:00Z');
const depois = (min: number) => new Date(AGORA.getTime() + min * 60_000);
const bytes = (cabecalho: string, total = 64) => {
  const b = new Uint8Array(total);
  b.set([...cabecalho].map((c) => c.charCodeAt(0)));
  return b;
};
const pdf = { name: 'comprovante.pdf', sizeBytes: 64, conteudo: bytes('%PDF-1.4\n') };

let state: StoreState;
let o: Order;
const [CAMISA, BOLSA] = ['CAM-LIN-MAR-M', 'BOL-COU-CAF'];
const pedir = (input: Partial<TrocaInput> = {}, now = AGORA) =>
  solicitarTroca(state, o.customerId, o.id, { kind: 'devolucao', sku: CAMISA, qty: 1, motivo: 'Não serviu', ...input }, now);
const ultimo = () => state.exchanges[state.exchanges.length - 1]!;

beforeEach(() => {
  state = createSeedState();
  (globalThis as unknown as { __bossaStoreState?: StoreState }).__bossaStoreState = state;
  sessao.user = null;
  o = state.orders.find((x) => x.payment.status === 'aprovado')!;
  const peca = (sku: string, productId: string, qty: number, unitPriceCents: number) => ({ productId, variantId: sku, sku, name: sku, optionsLabel: '', unitPriceCents, qty });
  // 2 camisas de R$ 189,00 e 1 bolsa de R$ 249,00, com R$ 100,00 de desconto e R$ 12,00 de frete.
  Object.assign(o, {
    fulfillment: 'entregue',
    items: [peca(CAMISA, 'p-camisa-linho', 2, 18900), peca(BOLSA, 'p-bolsa-couro', 1, 24900)],
    subtotalCents: 62700, discountCents: 10000, shippingCents: 1200, totalCents: 53900, refunds: [],
  });
});

describe('valor da devolução', () => {
  it('desconta a parte da peça no desconto do pedido e deixa o frete de fora', () => {
    expect(valorDaDevolucao(o, BOLSA, 1, [])).toBe(Math.round((52700 * 24900) / 62700));
    expect(valorDaDevolucao(o, CAMISA, 2, []) + valorDaDevolucao(o, BOLSA, 1, [])).toBe(52700);
  });

  it('duas devoluções de uma unidade somam o mesmo que uma de duas', () => {
    const duas = valorDaDevolucao(o, CAMISA, 2, []);
    expect(pedir().ok).toBe(true);
    expect(pedir({}, depois(1)).ok).toBe(true);
    expect(state.exchanges.reduce((s, t) => s + t.refundCents!, 0)).toBe(duas);
  });

  it('nunca passa do que falta devolver, e pedido já devolvido não gera protocolo', () => {
    o.refunds = [{ id: 'r', at: AGORA.toISOString(), amountCents: 53000, reason: 'x', by: 'g' } as never];
    expect(valorDaDevolucao(o, BOLSA, 1, [])).toBe(900);
    o.payment.status = 'estornado';
    expect(pedir()).toMatchObject({ ok: false, erros: { kind: expect.stringContaining('já foi devolvido') } });
  });

  it('o navegador não escolhe o valor, e a troca não tem valor', () => {
    pedir({ refundCents: 1 } as never);
    expect(ultimo()).toMatchObject({ kind: 'devolucao', refundCents: Math.round((52700 * 18900) / 62700) });
    expect(ultimo().protocolo).toMatch(/^DEV-/);
    pedir({ kind: 'troca', sku: BOLSA });
    expect(ultimo().refundCents).toBeUndefined();
    expect(ultimo().protocolo).toMatch(/^TRC-/);
  });

  it('exige a escolha entre troca e devolução', () => {
    expect(pedir({ kind: '' })).toMatchObject({ ok: false, erros: { kind: 'Escolha entre trocar e devolver.' } });
  });
});

describe('andamento pela gestão', () => {
  const mover = (status: string, texto = '', now = depois(5), voltaram?: number) => atualizarProtocolo(state, ultimo().id, { status, texto, voltaram }, 'Gestão demonstração', now);

  it('segue solicitada, em análise, aprovada e concluída, com as respostas no protocolo', () => {
    pedir({ kind: 'troca' });
    expect(mover('em_analise').ok).toBe(true);
    expect(mover('aprovada', 'Pode enviar a peça.').ok).toBe(true);
    expect(mover('concluida', '', depois(5), 0).ok).toBe(true);
    expect(ultimo().updates!.map((u) => [u.status, u.text])).toEqual([['em_analise', undefined], ['aprovada', 'Pode enviar a peça.'], ['concluida', undefined]]);
    expect(o.events.at(-1)!.text).toContain('concluída');
    expect(mover('em_analise').ok).toBe(false);
  });

  it('não pula para concluída, e recusar pede explicação', () => {
    pedir({ kind: 'troca' });
    expect(mover('concluida').ok).toBe(false);
    expect(mover('inventada', 'texto').ok).toBe(false);
    expect(mover('solicitada').ok).toBe(false);
    expect(mover('solicitada', 'Recebemos o pedido.').ok).toBe(true);
    expect(mover('recusada')).toMatchObject({ ok: false, erro: expect.stringContaining('Explique') });
    expect(mover('recusada', 'A peça foi usada.').ok).toBe(true);
    expect(pedir({ kind: 'troca', qty: 2 }).ok).toBe(true);
  });

  it('devolução só fica concluída depois de o dinheiro ser registrado como devolvido', () => {
    pedir();
    mover('aprovada');
    expect(mover('concluida')).toMatchObject({ ok: false, erro: expect.stringContaining('registre em Ações') });
    o.refunds = [{ id: 'r', at: depois(10).toISOString(), amountCents: ultimo().refundCents, reason: 'x', by: 'g' } as never];
    expect(mover('concluida', '', depois(11), 0).ok).toBe(true);
  });
});

describe('anexo', () => {
  it('formulário enviado sem arquivo não conta como anexo, do jeito que o campo chega ao servidor', async () => {
    // O navegador manda o campo de arquivo mesmo vazio (filename=""), e o leitor de formulários do Next entrega esse nome
    // como ausente: o arquivo montado no servidor passa a se chamar "undefined". Sem tratar isso, toda mensagem sem anexo
    // era recusada com "O anexo precisa ser PDF ou imagem".
    const busboy = createRequire(import.meta.url)('next/dist/compiled/busboy') as (opcoes: { headers: Record<string, string> }) => LeitorDeFormulario;
    const limite = '----teste';
    const corpo = `--${limite}\r\nContent-Disposition: form-data; name="anexo"; filename=""\r\nContent-Type: application/octet-stream\r\n\r\n\r\n--${limite}--\r\n`;
    const recebido = await new Promise<File>((resolve, reject) => {
      const leitor = busboy({ headers: { 'content-type': `multipart/form-data; boundary=${limite}` } });
      leitor.on('file', (_campo, fluxo, info) => {
        const partes: BlobPart[] = [];
        fluxo.on('data', (parte: Uint8Array) => partes.push(new Uint8Array(parte)));
        // Como o React monta o arquivo no servidor: o nome que o leitor entregou, sem conferir se ele existe.
        fluxo.on('end', () => resolve(new File(partes, info.filename as string, { type: info.mimeType })));
      });
      leitor.on('error', reject);
      leitor.end(Buffer.from(corpo, 'latin1'));
    });
    expect(recebido.size).toBe(0);
    expect(campoDeArquivoVazio(recebido.name, recebido.size)).toBe(true);
  });

  it('campo vazio é só o que não tem nome nem conteúdo; arquivo escolhido e vazio continua sendo erro', () => {
    expect(campoDeArquivoVazio('', 0)).toBe(true);
    expect(campoDeArquivoVazio('undefined', 0)).toBe(true);
    expect(campoDeArquivoVazio('foto.jpg', 0)).toBe(false);
    expect(campoDeArquivoVazio('undefined', 12)).toBe(false);
    expect(campoDeArquivoVazio('', 12)).toBe(false);
    expect(validarAnexo({ name: 'foto.jpg', sizeBytes: 0 })).toBe('Este arquivo está vazio. Escolha outro.');
  });

  it('reconhece o tipo pelo conteúdo, não pela extensão', () => {
    expect(tipoDoArquivo(pdf.conteudo)).toBe('application/pdf');
    expect(tipoDoArquivo(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(tipoDoArquivo(bytes('\x89PNG\r\n'))).toBe('image/png');
    expect(tipoDoArquivo(bytes('RIFF1234WEBP'))).toBe('image/webp');
    expect(validarAnexo({ name: 'foto.jpg', sizeBytes: 64, conteudo: bytes('MZ') })).toContain('Não reconhecemos');
    expect(validarAnexo({ name: 'nota.svg', sizeBytes: 64, conteudo: bytes('<svg') })).toContain('PDF ou imagem');
  });

  it('5 MB exatos passam; um byte a mais, não', () => {
    expect(validarAnexo({ name: 'a.pdf', sizeBytes: ANEXO_LIMITE_BYTES, conteudo: pdf.conteudo })).toBeNull();
    expect(validarAnexo({ name: 'a.pdf', sizeBytes: 6 * 1024 * 1024 })).toBe('Este arquivo passa do limite de 5 MB (tem 6,0 MB). Escolha um menor.');
  });

  it('fica guardado fora da mensagem e do protocolo; envio recusado não guarda nada', () => {
    pedir({ attachment: pdf });
    registrarMensagem(state, o.customerId, { tema: 'pedido', body: 'Segue o comprovante.', attachment: { ...pdf, name: '../../x/comprovante.pdf' } }, AGORA);
    expect(state.customerFiles).toHaveLength(2);
    expect(ultimo().attachment).toEqual({ name: 'comprovante.pdf', sizeBytes: 64, fileId: state.customerFiles![0]!.id });
    expect(state.customerFiles![1]!.name).toBe('....xcomprovante.pdf');
    expect(pedir({ motivo: '', attachment: pdf }).ok).toBe(false);
    expect(state.customerFiles).toHaveLength(2);
  });

  it('sem armazenamento ligado, recusa com aviso em vez de fingir que guardou', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BOSSA_PREVIEW', '');
    expect(pedir({ attachment: pdf })).toMatchObject({ ok: false, erros: { attachment: expect.stringContaining('ainda não está ligado') } });
    expect(state.exchanges).toHaveLength(0);
    expect(pedir().ok).toBe(true);
    vi.unstubAllEnvs();
  });

  it('só o dono e a gestão abrem', async () => {
    pedir({ attachment: pdf });
    const { GET } = await import('@/app/api/anexos/[id]/route');
    const abrir = (user: typeof sessao.user) => {
      sessao.user = user;
      return GET(new Request('http://loja'), { params: Promise.resolve({ id: state.customerFiles![0]!.id }) });
    };
    for (const user of [null, { id: 'u-outra', roles: ['cliente'] }, { id: 'u-exp', roles: ['expedicao'] }]) expect((await abrir(user)).status).toBe(404);
    for (const user of [{ id: o.customerId, roles: ['cliente'] }, { id: 'u-gestao', roles: ['gestao'] }]) {
      const r = await abrir(user);
      expect(r.status).toBe(200);
      expect(r.headers.get('Content-Type')).toBe('application/pdf');
      expect(r.headers.get('Cache-Control')).toBe('private, no-store');
      expect(new Uint8Array(await r.arrayBuffer())).toEqual(pdf.conteudo);
    }
  });
});
