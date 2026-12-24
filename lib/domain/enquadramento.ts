// Enquadramento da foto em cada quadro de uma peça do estúdio. Segue o controle da vitrine (lib/domain/framing.ts):
// 50 deixa a peça no eixo, menos leva para a esquerda ou para cima e mais, para a direita ou para baixo.
// Funções puras, sem DOM: a prévia, as miniaturas, o servidor e o rascunho exportado leem daqui.
import type { ContentChannel, ContentJob, EnquadramentoDaPeca, ProductImage, QuadroDaPeca } from '@/lib/data/types';
import { FOTOS } from '@/lib/fotos.gen';

/** Quadros em que uma peça aparece. A proporção é largura dividida por altura. */
export const QUADROS: Record<QuadroDaPeca, { rotulo: string; proporcao: number }> = {
  vertical: { rotulo: 'Vertical 9:16', proporcao: 9 / 16 },
  retrato: { rotulo: 'Retrato 4:5', proporcao: 4 / 5 },
  quadrado: { rotulo: 'Quadrado 1:1', proporcao: 1 },
  horizontal: { rotulo: 'Horizontal 16:10', proporcao: 1.6 },
};

/** Aproximação da foto, em percentual. 100 é a foto como ela preenche o quadro. */
export const ZOOM_MAXIMO = 150;

/** Um anúncio que vai para o Google e para a Meta tem um quadro para cada um. */
export function quadrosDaPeca(formato: string, canais: readonly string[]): QuadroDaPeca[] {
  if (formato === 'video_vertical') return ['vertical'];
  if (formato === 'post') return ['retrato'];
  const doCanal: [ContentChannel, QuadroDaPeca][] = [['google_ads', 'horizontal'], ['meta_ads', 'quadrado']];
  const quadros = doCanal.filter(([canal]) => canais.includes(canal)).map(([, quadro]) => quadro);
  return quadros.length ? quadros : ['quadrado'];
}

/** O que importa da foto para enquadrar. `alfa`: recorte sem fundo, que fica inteiro no quadro. */
export interface MedidaDaFoto {
  proporcao: number;
  alfa: boolean;
}

/** Foto enviada pelo painel sem dimensões conhecidas conta como 2:3, a proporção do catálogo. */
export function medidaDaFoto(foto: Pick<ProductImage, 'src' | 'width' | 'height'>): MedidaDaFoto {
  const info = foto.src ? FOTOS[foto.src] : undefined;
  if (info) return { proporcao: info.w / info.h, alfa: info.alfa };
  return { proporcao: foto.width && foto.height ? foto.width / foto.height : 2 / 3, alfa: false };
}

/** Parte da foto que cabe no quadro em cada eixo, de 0 a 1. */
function visivel(quadro: QuadroDaPeca, foto: MedidaDaFoto, zoom: number): { x: number; y: number } {
  const q = QUADROS[quadro].proporcao;
  const aproximacao = zoom / 100;
  if (foto.alfa) return { x: 1 / aproximacao, y: 1 / aproximacao };
  return { x: Math.min(1, q / foto.proporcao) / aproximacao, y: Math.min(1, foto.proporcao / q) / aproximacao };
}

/** A peça fica na metade central da foto. Pelo menos esta parte de cada lado do quadro precisa mostrá-la. */
const PARTE_COM_A_PECA = 0.4;

/**
 * Menor valor de cada eixo em que a peça continua no quadro; o maior é 100 menos ele. Quanto mais aproximada a
 * foto, menor o caminho. Com várias fotos, como nas cenas do vídeo, vale o limite mais apertado.
 */
export function limitesDoEnquadramento(quadro: QuadroDaPeca, fotos: MedidaDaFoto[], zoom: number): { x: number; y: number } {
  const limite = (parte: number) => (parte >= 1 ? 0 : Math.max(0, Math.ceil(((0.25 - (1 - PARTE_COM_A_PECA) * parte) / (1 - parte)) * 100 - 1e-6)));
  const partes = fotos.map((f) => visivel(quadro, f, zoom));
  return { x: Math.max(0, ...partes.map((p) => limite(p.x))), y: Math.max(0, ...partes.map((p) => limite(p.y))) };
}

/** Em quais direções mover a foto muda alguma coisa. Sem folga, o controle fica desligado e diz por quê. */
export function efeitoDoEnquadramento(quadro: QuadroDaPeca, fotos: MedidaDaFoto[], zoom: number): { x: boolean; y: boolean } {
  const q = QUADROS[quadro].proporcao;
  const folga = fotos.map((f) => {
    const p = visivel(quadro, f, zoom);
    // O recorte sem fundo cabe inteiro: a folga dele é o espaço vazio que sobra ao lado ou acima.
    return f.alfa ? { x: zoom > 100 || f.proporcao < q * 0.98, y: zoom > 100 || f.proporcao > q * 1.02 } : { x: p.x < 0.98, y: p.y < 0.98 };
  });
  return { x: folga.some((f) => f.x), y: folga.some((f) => f.y) };
}

/** Leva um enquadramento para dentro dos limites das fotos. */
export function dentroDosLimites(e: EnquadramentoDaPeca, quadro: QuadroDaPeca, fotos: MedidaDaFoto[]): EnquadramentoDaPeca {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(100, e.zoom));
  const lim = limitesDoEnquadramento(quadro, fotos, zoom);
  const limitar = (valor: number, minimo: number) => Math.min(100 - minimo, Math.max(minimo, valor));
  return { x: limitar(e.x, lim.x), y: limitar(e.y, lim.y), zoom };
}

export const PECA_NO_CENTRO: EnquadramentoDaPeca = { x: 50, y: 50, zoom: 100 };

/** No anúncio da Meta, esta foto sai em detalhe por padrão (.detalhePunho): o controle parte do ponto mais próximo. */
const SAIDA_EM_DETALHE: Record<string, EnquadramentoDaPeca | undefined> = { '/fotos/camisa-de-linho/corpo': { x: 100, y: 0, zoom: ZOOM_MAXIMO } };

/** Recorte que cada quadro mostra enquanto ninguém o ajusta. O controle parte dele. */
export function enquadramentoDeSaida(quadro: QuadroDaPeca, src?: string): EnquadramentoDaPeca {
  if (src && FOTOS[src]?.alfa) return PECA_NO_CENTRO;
  if (quadro === 'retrato') return { x: 50, y: 90, zoom: 100 };
  if (quadro === 'horizontal') return { x: 50, y: 97, zoom: 100 };
  return (quadro === 'quadrado' && src ? SAIDA_EM_DETALHE[src] : undefined) ?? PECA_NO_CENTRO;
}

/**
 * Variáveis de CSS lidas por .enquadrada em studio.module.css. Na foto que preenche o quadro, mostrar mais do lado
 * direito leva a peça para a esquerda: por isso o ponto focal é o inverso. O recorte sem fundo anda direto.
 */
export function estiloDoEnquadramento(e: EnquadramentoDaPeca, alfa: boolean): Record<string, string | number> {
  const inverso = `${100 - e.x}% ${100 - e.y}%`;
  return { '--foco': alfa ? `${e.x}% ${e.y}%` : inverso, '--origem': inverso, '--aproximacao': e.zoom / 100 };
}

type Enquadramentos = NonNullable<ContentJob['versions'][number]['enquadramentos']>;

/** Confere o que veio da tela. Devolve os dos quadros da peça, ou nulo quando algum não vale para as fotos. */
export function lerEnquadramentos(valor: unknown, quadros: QuadroDaPeca[], fotos: MedidaDaFoto[]): Enquadramentos | null {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return null;
  const out: Enquadramentos = {};
  for (const [chave, e] of Object.entries(valor)) {
    if (!Object.hasOwn(QUADROS, chave) || typeof e !== 'object' || e === null) return null;
    const quadro = chave as QuadroDaPeca;
    if (!quadros.includes(quadro)) continue;
    const { x, y, zoom } = e as Record<string, unknown>;
    if (![x, y, zoom].every((n) => Number.isInteger(n))) return null;
    const lido = { x, y, zoom } as EnquadramentoDaPeca;
    const limitado = dentroDosLimites(lido, quadro, fotos);
    if (limitado.x !== lido.x || limitado.y !== lido.y || limitado.zoom !== lido.zoom) return null;
    out[quadro] = lido;
  }
  return out;
}

export function textoDoEnquadramento(e: EnquadramentoDaPeca | undefined): string {
  if (!e) return 'recorte padrão do formato';
  return `posição horizontal ${e.x}, posição vertical ${e.y}, aproximação de ${e.zoom}%`;
}
