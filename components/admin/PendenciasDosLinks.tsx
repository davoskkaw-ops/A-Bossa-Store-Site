import { campoDosLinks, listaPorExtenso, NOME_DO_CANAL, type pendenciasDosLinks } from '@/lib/domain/textos';
import { LinhaResolver } from './ui';

/** O que falta em Textos da loja, nas listas da Visão geral e de Avisos. Resolvida a pendência, a linha some. */
export function PendenciasDosLinks({ semEndereco, meiosSemConferencia }: ReturnType<typeof pendenciasDosLinks>) {
  return (
    <>
      {semEndereco.length > 0 ? (
        <LinhaResolver
          numero={semEndereco.length}
          unidade={semEndereco.length === 1 ? 'canal' : 'canais'}
          texto={`${listaPorExtenso(semEndereco.map((c) => NOME_DO_CANAL[c]))} sem endereço`}
          href={campoDosLinks(semEndereco[0])}
        />
      ) : null}
      {meiosSemConferencia ? (
        <LinhaResolver
          numero={1}
          unidade="lista"
          texto="Lista de meios de pagamento ainda não conferida com a conta do Mercado Pago"
          href={campoDosLinks('meios-de-pagamento')}
        />
      ) : null}
    </>
  );
}
