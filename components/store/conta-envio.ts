'use client';

// Envio de formulário sem a limpeza automática do React: depois de um erro, o que foi escolhido e escrito
// continua no campo (inclusive listas e anexos). Sem JavaScript, o atributo action continua valendo.
import { startTransition, type FormEvent } from 'react';

export function enviarSemLimpar(acao: (dados: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    startTransition(() => acao(dados));
  };
}
