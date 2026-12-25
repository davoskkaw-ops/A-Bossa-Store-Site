import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { lerImagem, lerImagemEnviada } from '@/lib/domain/imagem';
import { RECORTE_COM_FUNDO, RECORTE_GRANDE, RECORTE_MAX_BYTES } from '@/lib/domain/recorte';
import { conferirRecorte } from '@/lib/integrations/transparencia';

type Ponto = [number, number, number, number];
const FUNDO: Ponto = [0, 0, 0, 0];
const PECA: Ponto = [87, 39, 31, 255];

function bloco(nome: string, dados: Uint8Array): Buffer {
  const b = Buffer.alloc(12 + dados.length);
  b.writeUInt32BE(dados.length, 0);
  b.write(nome, 4, 'latin1');
  Buffer.from(dados).copy(b, 8);
  return b;
}

function png(width: number, height: number, bits: number, cor: number, linhas: number[][], extras: Buffer[] = [], filtros: number[] = []): Buffer {
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(width, 0);
  cabecalho.writeUInt32BE(height, 4);
  cabecalho[8] = bits;
  cabecalho[9] = cor;
  const bruto = Buffer.concat(linhas.map((l, y) => Buffer.from([filtros[y] ?? 0, ...l])));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho), ...extras, bloco('IDAT', deflateSync(bruto)), bloco('IEND', new Uint8Array()),
  ]);
}

/** Peça opaca no meio de 4 x 4; `canto` é a cor dos quatro cantos. */
const comCantos = (canto: Ponto): number[][] =>
  Array.from({ length: 4 }, (_, y) => Array.from({ length: 4 }, (_, x) => ([0, 3].includes(x) && [0, 3].includes(y) ? canto : PECA)).flat());

const url = (b: Buffer, tipo = 'image/png') => `data:${tipo};base64,${b.toString('base64')}`;
const recusa = { ok: false, erro: RECORTE_COM_FUNDO };

function webp(...blocos: [string, number[]][]): Buffer {
  const corpo = Buffer.concat(blocos.map(([nome, dados]) => {
    const b = Buffer.alloc(8 + dados.length + (dados.length % 2));
    b.write(nome, 0, 'latin1');
    b.writeUInt32LE(dados.length, 4);
    Buffer.from(dados).copy(b, 8);
    return b;
  }));
  const topo = Buffer.alloc(12);
  topo.write('RIFF', 0, 'latin1');
  topo.writeUInt32LE(corpo.length + 4, 4);
  topo.write('WEBP', 8, 'latin1');
  return Buffer.concat([topo, corpo]);
}
/** Cabeçalho VP8L de 300 x 200. */
const vp8l = (alfa: boolean): [string, number[]] => {
  const v = (299 | (199 << 14) | (alfa ? 1 << 28 : 0)) >>> 0;
  return ['VP8L', [0x2f, v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24, 0]];
};
const vp8x = (alfa: boolean): [string, number[]] => ['VP8X', [alfa ? 0x10 : 0, 0, 0, 0, 43, 1, 0, 199, 0, 0]];
const vp8: [string, number[]] = ['VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, 44, 1, 200, 0]];

describe('foto recortada: transparência conferida nos bytes', () => {
  it('PNG com alfa e cantos transparentes é aceito, com as medidas lidas do arquivo', () => {
    expect(conferirRecorte(url(png(4, 4, 8, 6, comCantos(FUNDO))))).toEqual({ ok: true, width: 4, height: 4 });
  });

  it('PNG com alfa e os quatro cantos opacos é recusado', () => {
    expect(conferirRecorte(url(png(4, 4, 8, 6, comCantos(PECA))))).toEqual(recusa);
  });

  it('peça que encosta na base continua aceita: só os quatro cantos opacos denunciam fundo', () => {
    const linhas = comCantos(FUNDO);
    linhas[3] = [PECA, PECA, PECA, PECA].flat();
    expect(conferirRecorte(url(png(4, 4, 8, 6, linhas))).ok).toBe(true);
  });

  it('PNG sem alfa é recusado', () => {
    expect(conferirRecorte(url(png(2, 2, 8, 2, [[9, 9, 9, 9, 9, 9], [9, 9, 9, 9, 9, 9]])))).toEqual(recusa);
  });

  it('PNG de paleta: vale a transparência dos cantos, também com menos de 8 bits por ponto', () => {
    const paleta = bloco('PLTE', Uint8Array.from([255, 255, 255, 87, 39, 31]));
    const tRNS = bloco('tRNS', Uint8Array.from([0]));
    const linhas = [[0, 1, 1, 0], [1, 1, 1, 1], [0, 1, 1, 0]];
    expect(conferirRecorte(url(png(4, 3, 8, 3, linhas, [paleta, tRNS]))).ok).toBe(true);
    expect(conferirRecorte(url(png(4, 3, 8, 3, linhas, [paleta])))).toEqual(recusa);
    expect(conferirRecorte(url(png(4, 3, 8, 3, linhas.map(() => [1, 1, 1, 1]), [paleta, tRNS])))).toEqual(recusa);
    expect(conferirRecorte(url(png(4, 2, 2, 3, [[0b00010100], [0b00010100]], [paleta, tRNS]))).ok).toBe(true);
    expect(conferirRecorte(url(png(4, 2, 2, 3, [[0b01010101], [0b01010101]], [paleta, tRNS])))).toEqual(recusa);
  });

  it('desfaz os cinco filtros do PNG antes de olhar os cantos', () => {
    // Fundo opaco em todas as linhas, escrito só com diferenças: sem desfazer o filtro, a base pareceria transparente.
    const opaca = [PECA, PECA].flat();
    const zeros = opaca.map(() => 0);
    expect(conferirRecorte(url(png(2, 4, 8, 6, [[...PECA, 0, 0, 0, 0], zeros, zeros, zeros], [], [1, 2, 4, 2])))).toEqual(recusa);
    // Média: metade do ponto de cima e do da esquerda, mais a diferença.
    const media = [...PECA.map((v) => v - (v >> 1)), ...PECA.map(() => 0)];
    expect(conferirRecorte(url(png(2, 2, 8, 6, [opaca, media], [], [0, 3])))).toEqual(recusa);
    expect(conferirRecorte(url(png(2, 2, 8, 6, [zeros, zeros], [], [1, 4]))).ok).toBe(true);
  });

  it('PNG de 16 bits lê o alfa no lugar certo', () => {
    const ponto = (a: number) => [1, 1, 2, 2, 3, 3, a, a];
    expect(conferirRecorte(url(png(2, 1, 16, 6, [[...ponto(0), ...ponto(255)]]))).ok).toBe(true);
    expect(conferirRecorte(url(png(2, 1, 16, 6, [[...ponto(255), ...ponto(255)]])))).toEqual(recusa);
  });

  it('WebP: aceita só com a camada de transparência no arquivo', () => {
    const tipo = 'image/webp';
    expect(conferirRecorte(url(webp(vp8l(true)), tipo))).toEqual({ ok: true, width: 300, height: 200 });
    expect(conferirRecorte(url(webp(vp8x(true), ['ALPH', [0, 0]], vp8), tipo))).toEqual({ ok: true, width: 300, height: 200 });
    expect(conferirRecorte(url(webp(vp8l(false)), tipo))).toEqual(recusa);
    expect(conferirRecorte(url(webp(vp8), tipo))).toEqual(recusa);
    expect(conferirRecorte(url(webp(vp8x(false), vp8), tipo))).toEqual(recusa);
    // Diz ter transparência no cabeçalho, mas não traz a camada.
    expect(conferirRecorte(url(webp(vp8x(true), vp8), tipo))).toEqual(recusa);
  });

  it('arquivo que diz ser PNG e não é, desenho em SVG e JPEG são recusados', () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect(conferirRecorte(url(webp(vp8l(true)), 'image/png'))).toEqual(recusa);
    expect(conferirRecorte(url(svg, 'image/png'))).toEqual(recusa);
    expect(conferirRecorte(url(svg, 'image/svg+xml'))).toEqual(recusa);
    expect(conferirRecorte(url(Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 4, 0, 4, 3, 1, 1, 1]), 'image/jpeg'))).toEqual(recusa);
    expect(conferirRecorte('/fotos/blazer-de-linho/recorte')).toEqual(recusa);
  });

  it('arquivo cortado no meio é recusado, no PNG e no WebP', () => {
    const inteiro = png(4, 4, 8, 6, comCantos(FUNDO));
    for (const fim of [20, 45, inteiro.length - 20, inteiro.length - 1]) expect(conferirRecorte(url(inteiro.subarray(0, fim)))).toEqual(recusa);
    expect(conferirRecorte(url(png(4, 4, 8, 6, comCantos(FUNDO).slice(0, 2))))).toEqual(recusa);
    expect(conferirRecorte(url(webp(vp8x(true), ['ALPH', [0, 0]], vp8).subarray(0, 40), 'image/webp'))).toEqual(recusa);
  });

  it('arquivo grande demais é recusado, em bytes e em pixels', () => {
    const grande = { ok: false, erro: RECORTE_GRANDE };
    expect(conferirRecorte(url(Buffer.alloc(RECORTE_MAX_BYTES + 100)))).toEqual(grande);
    expect(conferirRecorte(url(png(2001, 1, 8, 6, [Array(2001 * 4).fill(0)])))).toEqual(grande);
    // Poucos bytes que se abririam em muitos: a leitura para no tamanho que o cabeçalho declara.
    expect(conferirRecorte(url(png(1, 1, 8, 6, [Array(100_000).fill(0)])))).toEqual(recusa);
  });
});

describe('medidas e tipo real de uma foto enviada', () => {
  it('lê JPEG, PNG e WebP pelos bytes', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 17, 8, 0x06, 0x40, 0x04, 0xb0, 3, 1, 1, 1]);
    expect(lerImagem(jpeg)).toEqual({ tipo: 'image/jpeg', width: 1200, height: 1600 });
    expect(lerImagem(png(4, 3, 8, 2, []))).toEqual({ tipo: 'image/png', width: 4, height: 3 });
    expect(lerImagem(webp(vp8))).toEqual({ tipo: 'image/webp', width: 300, height: 200 });
    expect(lerImagem(Buffer.from('qualquer texto que não é imagem nenhuma'))).toBeNull();
  });

  it('recusa conteúdo diferente do tipo declarado', () => {
    expect(lerImagemEnviada(url(png(4, 3, 8, 2, []), 'image/jpeg'))).toBeNull();
    expect(lerImagemEnviada(url(png(4, 3, 8, 2, [])))).toMatchObject({ width: 4, height: 3 });
  });
});
