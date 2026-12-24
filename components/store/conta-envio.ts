'use client';

// Envio de formulário sem a limpeza automática do React: depois de um erro, o que foi escolhido e escrito
// continua no campo (inclusive listas e anexos). Sem JavaScript, o atributo action continua valendo.
import { startTransition, useActionState, useRef, useState, type FormEvent } from 'react';
import type { AccountState } from '@/app/actions/conta';
import { campoDeArquivoVazio, validarAnexo } from '@/lib/domain/atendimento';

const formulariosEnviando = new WeakSet<HTMLFormElement>();

/** O botão só aparece desativado um instante depois do clique. Até lá, outro envio do mesmo formulário não passa. */
export function primeiroEnvio(e: FormEvent<HTMLFormElement>): boolean {
  const formulario = e.currentTarget;
  if (formulariosEnviando.has(formulario)) {
    e.preventDefault();
    return false;
  }
  formulariosEnviando.add(formulario);
  window.setTimeout(() => formulariosEnviando.delete(formulario), 0);
  return true;
}

export function enviarSemLimpar(acao: (dados: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!primeiroEnvio(e)) return;
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  };
}

/** Mesma regra do servidor, aplicada ao arquivo escolhido: para reconhecer o tipo, bastam os primeiros bytes. */
async function conferirAnexo(arquivo: FormDataEntryValue | null | undefined): Promise<string | undefined> {
  if (!(arquivo instanceof File) || campoDeArquivoVazio(arquivo.name, arquivo.size)) return undefined;
  try {
    const conteudo = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
    return validarAnexo({ name: arquivo.name, sizeBytes: arquivo.size, conteudo }) ?? undefined;
  } catch {
    return 'Não foi possível ler este arquivo. Escolha de novo.';
  }
}

/**
 * Formulário com anexo. O arquivo é conferido ao ser escolhido e outra vez antes de sair: um arquivo grande demais nunca
 * chega ao servidor, que cortaria o envio. Falha de conexão vira aviso na tela, e tudo o que foi escrito continua ali.
 * Um envio por vez: o botão desativa no clique, antes de o arquivo ser lido, e só volta com a resposta.
 */
export function useEnvioComAnexo(acao: (anterior: AccountState, dados: FormData) => Promise<AccountState>) {
  const [erroDoAnexo, setErroDoAnexo] = useState<string>();
  const emCurso = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const liberar = () => {
    emCurso.current = false;
    setOcupado(false);
  };
  const [state, enviar, pending] = useActionState<AccountState, FormData>(async (anterior, dados) => {
    try {
      return await acao(anterior, dados);
    } catch {
      return { ok: false, message: 'Não foi possível enviar agora. O que você preencheu continua aqui: tente de novo.' };
    } finally {
      liberar();
    }
  }, {});

  async function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emCurso.current) return;
    emCurso.current = true;
    setOcupado(true);
    const formulario = e.currentTarget;
    const dados = new FormData(formulario);
    const erro = await conferirAnexo(dados.get('anexo'));
    setErroDoAnexo(erro);
    if (!erro) return startTransition(() => enviar(dados));
    liberar();
    formulario.querySelector<HTMLInputElement>('input[type="file"]')?.focus();
  }

  return {
    state,
    pending: ocupado || pending,
    aoEnviar,
    aoEscolherAnexo: async (arquivo: File | undefined) => setErroDoAnexo(await conferirAnexo(arquivo)),
    erroDoAnexo: erroDoAnexo ?? state.errors?.attachment,
  };
}
