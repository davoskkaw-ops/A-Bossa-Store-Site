// Nomes das etapas da conferência, iguais na fila, no fluxo e nas mensagens.
export const ROTULO_ETAPA: Record<string, string> = {
  conferencia: '1. Conferência dos itens',
  fotos_produtos: '2. Fotos dos produtos',
  caixa_aberta: '3. Caixa aberta',
  caixa_fechada: '4. Caixa fechada, lacre e rastreio',
};

/** Texto da etapa pendente para a tela, com o volume quando o pedido tem mais de um. */
export function textoEtapa(p: { etapa: string; rotulo: string }): string {
  const volume = /^Volume \d+/.exec(p.rotulo)?.[0];
  // Na retirada não há postagem, e o nome da etapa não fala em rastreio.
  const semRastreio = p.etapa === 'caixa_fechada' && !p.rotulo.includes('rastreio');
  const nome = semRastreio ? '4. Caixa fechada e lacre' : ROTULO_ETAPA[p.etapa] ?? p.rotulo;
  return volume ? `${volume}, ${nome}` : nome;
}
