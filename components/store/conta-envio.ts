'use client';

// Envio de formulário sem a limpeza automática do React: depois de um erro, o que foi escolhido e escrito
// continua no campo (inclusive listas e anexos). Sem JavaScript, o atributo action continua valendo.
import { startTransition, useActionState, useState, type FormEvent } from 'react';
import type { AccountState } from '@/app/actions/conta';
import { campoDeArquivoVazio, validarAnexo } from '@/lib/domain/atendimento';

export function enviarSemLimpar(acao: (dados: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  };
}

/** Mesma regra do servidor, aplicada ao arquivo escolhido: para reconhecer o tipo, bastam os primeiros bytes. */
async function conferirAnexo(arquivo: FormDataEntryValue | null | undefined): Promise<string | undefined> {
  if (!(arquivo instanceof File) || campoDeArquivoVazio(arquivo.name, arquivo.size)) return undefined;
  const conteudo = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
  return validarAnexo({ name: arquivo.name, sizeBytes: arquivo.size, conteudo }) ?? undefined;
}

/**
 * Formulário com anexo. O arquivo é conferido ao ser escolhido e outra vez antes de sair: um arquivo grande demais nunca
 * chega ao servidor, que cortaria o envio. Falha de conexão vira aviso na tela, e tudo o que foi escrito continua ali.
 */
export function useEnvioComAnexo(acao: (anterior: AccountState, dados: FormData) => Promise<AccountState>) {
  const [erroDoAnexo, setErroDoAnexo] = useState<string>();
  const [state, enviar, pending] = useActionState<AccountState, FormData>(async (anterior, dados) => {
    try {
      return await acao(anterior, dados);
    } catch {
      return { ok: false, message: 'Não foi possível enviar agora. O que você preencheu continua aqui: tente de novo.' };
    }
  }, {});

  async function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const dados = new FormData(formulario);
    const erro = await conferirAnexo(dados.get('anexo'));
    setErroDoAnexo(erro);
    if (erro) formulario.querySelector<HTMLInputElement>('input[type="file"]')?.focus();
    else startTransition(() => enviar(dados));
  }

  return {
    state,
    pending,
    aoEnviar,
    aoEscolherAnexo: async (arquivo: File | undefined) => setErroDoAnexo(await conferirAnexo(arquivo)),
    erroDoAnexo: erroDoAnexo ?? state.errors?.attachment,
  };
}
