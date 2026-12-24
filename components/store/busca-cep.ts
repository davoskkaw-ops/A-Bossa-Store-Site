'use client';

// Preenchimento do endereço pelo CEP, igual no checkout e em Minha conta. Número e complemento nunca são tocados,
// e nenhuma falha impede a pessoa de preencher à mão.
import { useCallback, useEffect, useRef, useState } from 'react';
import { buscarEnderecoPorCepAction } from '@/app/actions/cep';
import type { ConsultaCep, EnderecoDoCep } from '@/lib/integrations/cep';

const CAMPOS = ['street', 'district', 'city', 'uf'] as const;
const VAZIO: EnderecoDoCep = { street: '', district: '', city: '', uf: '' };

export function mensagemDoCep(r: ConsultaCep): string {
  switch (r.status) {
    case 'ok':
      return `${
        r.endereco.street
          ? 'Endereço preenchido pelo CEP. Confira e informe o número.'
          : 'Este CEP vale para a cidade toda. Informe a rua, o número e o bairro.'
      }${r.teste ? ' Nesta prévia, o endereço é um dado de teste.' : ''}`;
    case 'nao_encontrado':
      return 'Não encontramos este CEP. Confira os números ou preencha o endereço.';
    case 'indisponivel':
      return 'A busca de endereço está fora do ar agora. Preencha os campos para continuar.';
    default:
      return '';
  }
}

/**
 * O que muda nos campos depois da consulta. `preenchido` é o que uma consulta anterior escreveu; `trocouCep` diz que
 * os valores na tela eram de outro CEP. Texto digitado antes da primeira consulta fica como está.
 */
export function camposDoCep(
  atual: EnderecoDoCep,
  preenchido: EnderecoDoCep,
  novo: EnderecoDoCep | null,
  trocouCep: boolean,
): Partial<EnderecoDoCep> {
  const mudancas: Partial<EnderecoDoCep> = {};
  for (const c of CAMPOS) {
    const valor = novo?.[c] ?? '';
    const daConsulta = atual[c] !== '' && atual[c] === preenchido[c];
    const troca = atual[c] === '' || daConsulta || (trocouCep && valor !== '');
    if (troca && valor !== atual[c]) mudancas[c] = valor;
  }
  return mudancas;
}

export function useBuscaPorCep(
  cep: string,
  ativo: boolean,
  ler: () => EnderecoDoCep,
  gravar: (campos: Partial<EnderecoDoCep>) => void,
  /** CEP a que os campos já preenchidos pertencem (endereço salvo ou rascunho). Não é consultado de novo. */
  cepInicial = '',
) {
  const [situacao, setSituacao] = useState('');
  const preenchido = useRef<EnderecoDoCep>(VAZIO);
  const cepDosCampos = useRef(cepInicial);
  const pedido = useRef(cepInicial);
  const consulta = useRef(0);
  const acesso = useRef({ ler, gravar });
  useEffect(() => {
    acesso.current = { ler, gravar };
  });

  /** Campos restaurados com este CEP: já estão certos. */
  const marcar = useCallback((d: string) => {
    cepDosCampos.current = d;
    pedido.current = d;
  }, []);

  useEffect(() => {
    if (!ativo) return;
    const d = cep.replace(/\D/g, '');
    if (d === pedido.current) return;
    const id = ++consulta.current;
    if (d.length !== 8) {
      pedido.current = '';
      setSituacao('');
      return;
    }
    pedido.current = d;
    setSituacao('Buscando o endereço…');
    buscarEnderecoPorCepAction(d)
      .catch((): ConsultaCep => ({ status: 'indisponivel' }))
      .then((r) => {
        if (id !== consulta.current) return;
        setSituacao(mensagemDoCep(r));
        const trocou = cepDosCampos.current !== '' && cepDosCampos.current !== d;
        const mudancas = camposDoCep(acesso.current.ler(), preenchido.current, r.status === 'ok' ? r.endereco : null, trocou);
        cepDosCampos.current = d;
        preenchido.current = { ...VAZIO, ...(r.status === 'ok' ? r.endereco : {}) };
        if (Object.keys(mudancas).length > 0) acesso.current.gravar(mudancas);
      });
  }, [cep, ativo]);

  return { situacao, marcar };
}
