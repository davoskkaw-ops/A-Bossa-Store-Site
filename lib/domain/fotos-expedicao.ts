// Fotos da expedição para consulta: nome de cada foto, versões anteriores e quem abriu os originais. Funções puras.
import type { Order, PackingPhoto, PhotoAccess, PhotoVersion, StoreState } from '@/lib/data/types';
import { pacotesDoPedido } from './packing';

export const MAX_VERSOES_ANTERIORES = 5;

export const ETAPA_DA_FOTO: Record<PackingPhoto['step'], string> = {
  fotos_produtos: 'Fotos dos produtos',
  caixa_aberta: 'Caixa aberta',
  caixa_fechada: 'Caixa fechada e lacre',
};

/** A foto trocada entra na frente das anteriores. Passou do limite, sai a mais antiga. */
export function comVersaoAnterior(nova: PackingPhoto, atual: PackingPhoto | undefined): PackingPhoto {
  if (!atual) return nova;
  const { id, takenAt, by, dataUrl, previous = [] } = atual;
  return { ...nova, previous: [{ id, takenAt, by, dataUrl }, ...previous].slice(0, MAX_VERSOES_ANTERIORES) };
}

/** Nome da foto para as pessoas: o produto, ou o que a caixa mostra. */
export function rotuloDaFoto(o: Pick<Order, 'items'>, f: PackingPhoto): string {
  if (f.step === 'fotos_produtos') {
    const item = o.items.find((i) => i.sku === f.sku);
    return item ? [item.name, item.optionsLabel].filter(Boolean).join(', ') : f.label;
  }
  if (f.step === 'caixa_fechada') return 'Caixa fechada com o lacre';
  return f.label === 'protecao' ? 'Proteção aplicada' : 'Caixa com todos os produtos';
}

type VersaoVista = Pick<PhotoVersion, 'id' | 'takenAt' | 'by'>;

export interface FotoVista {
  volume: number;
  etapa: string;
  rotulo: string;
  atual: VersaoVista;
  anteriores: VersaoVista[];
}

const semImagem = ({ id, takenAt, by }: PhotoVersion): VersaoVista => ({ id, takenAt, by });

/** Todas as fotos do pedido, na ordem das etapas, com as versões anteriores. Só os dados: a imagem sai pela rota privada. */
export function fotosDoPedido(o: Order): FotoVista[] {
  const ordem = Object.keys(ETAPA_DA_FOTO);
  return pacotesDoPedido(o).flatMap((p) =>
    [...p.photos]
      .sort((a, b) => ordem.indexOf(a.step) - ordem.indexOf(b.step))
      .map((f) => ({
        volume: p.numero,
        etapa: ETAPA_DA_FOTO[f.step],
        rotulo: rotuloDaFoto(o, f),
        atual: semImagem(f),
        anteriores: (f.previous ?? []).map(semImagem),
      })),
  );
}

/** Original pelo código da foto, com o nome para o registro de acesso. A versão anterior é só da gestão. */
export function acharOriginal(o: Order, fotoId: string): { dataUrl?: string; nome: string; anterior: boolean } | null {
  for (const p of pacotesDoPedido(o)) {
    for (const f of p.photos) {
      const nome = `${p.multiplo ? `Volume ${p.numero}, ` : ''}${rotuloDaFoto(o, f)}`;
      if (f.id === fotoId) return { dataUrl: f.dataUrl, nome, anterior: false };
      const antiga = f.previous?.find((v) => v.id === fotoId);
      if (antiga) return { dataUrl: antiga.dataUrl, nome, anterior: true };
    }
  }
  return null;
}

/** De onde o original foi aberto. Só dá nome à linha: a abertura é registrada seja qual for a origem. */
export function origemDoAcesso(valor: string | null, anterior: boolean): PhotoAccess['from'] {
  if (anterior) return 'versao';
  return valor === 'ampliada' || valor === 'pedido' || valor === 'relatorio' ? valor : 'registro';
}

const FRASE: Record<PhotoAccess['from'], string> = {
  registro: 'Viu as fotos no registro',
  ampliada: 'Ampliou',
  pedido: 'Abriu pela página do pedido',
  versao: 'Abriu a versão anterior de',
  relatorio: 'Viu as fotos no relatório',
};

const CONSULTAS: [string, string][] = [
  ['registro de expedição consultado.', 'Abriu o registro de expedição.'],
  ['relatório de expedição consultado.', 'Abriu o relatório da expedição.'],
];

/** Quem abriu o registro, o relatório e cada original, do mais novo ao mais antigo. O mesmo minuto fica em uma linha. */
export function acessosDoPedido(state: Pick<StoreState, 'audit' | 'photoAccesses'>, o: Pick<Order, 'id' | 'number'>): { at: string; actor: string; text: string }[] {
  // Salvar uma etapa recarrega o registro: as aberturas repetidas no mesmo minuto não viram uma linha cada.
  const vistas = new Set<string>();
  const consultas = CONSULTAS.flatMap(([gravado, text]) =>
    state.audit.filter((e) => e.text === `Pedido #${o.number}: ${gravado}`).map((e) => ({ at: e.at, actor: e.actor, text })),
  ).filter((c) => {
    const chave = [c.actor, c.text, c.at.slice(0, 16)].join('|');
    return !vistas.has(chave) && !!vistas.add(chave);
  });
  const grupos = new Map<string, { at: string; actor: string; frase: string; fotos: Set<string> }>();
  for (const a of state.photoAccesses ?? []) {
    if (a.orderId !== o.id) continue;
    const chave = [a.userId, a.from, a.at.slice(0, 16)].join('|');
    const grupo = grupos.get(chave) ?? { at: a.at, actor: a.actor, frase: FRASE[a.from], fotos: new Set<string>() };
    grupo.fotos.add(a.photo);
    grupos.set(chave, grupo);
  }
  const fotos = [...grupos.values()].map((g) => ({ at: g.at, actor: g.actor, text: `${g.frase}: ${[...g.fotos].join('; ')}.` }));
  return [...consultas, ...fotos].sort((a, b) => b.at.localeCompare(a.at));
}
