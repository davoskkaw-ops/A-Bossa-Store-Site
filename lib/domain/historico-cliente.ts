// Histórico do pedido na linguagem de quem compra. Funções puras, sem dependência do servidor.

export interface EventoDoPedido {
  at: string;
  text: string;
}

/** Anotações da equipe que não dizem nada a quem comprou (conferência, fotos, códigos internos, conciliação). */
const EVENTO_INTERNO =
  /conferência salva|foto registrada|proteção na embalagem|código de rastreio registrado|expedição liberada|separação reaberta|conciliação resolvida: liberado|pedido dividido/i;

/** Só os marcos da compra, com a peça pelo nome (no lugar do código interno) e a frase iniciada em maiúscula. */
export function eventosParaCliente(
  eventos: readonly EventoDoPedido[],
  nomes: Readonly<Record<string, string>>,
): EventoDoPedido[] {
  return eventos
    .filter((e) => !EVENTO_INTERNO.test(e.text))
    .map((e) => {
      let texto = e.text
        .replace(/^marcado como /i, 'Pedido ')
        // O modo em que o Pix foi gerado interessa só à gestão, que continua com a anotação inteira.
        .replace(/^pix gerado( em modo de simulação)?\.$/i, 'Código Pix gerado.')
        .replace(/^conciliação resolvida com estorno\..*$/i, 'Pagamento estornado.');
      // A pessoa vê quanto voltou; a anotação da equipe fica na gestão.
      texto = texto.replace(/^(devolução de [^:]+ registrada):.*$/i, '$1.');
      for (const [sku, nome] of Object.entries(nomes)) texto = texto.replaceAll(sku, nome);
      return { at: e.at, text: texto.charAt(0).toUpperCase() + texto.slice(1) };
    });
}
