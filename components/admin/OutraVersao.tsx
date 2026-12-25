'use client';

// Duas telas da gestão abertas na mesma versão: aviso do rascunho que não chegou a ser publicado e recarga da página.
import { useEffect, useRef } from 'react';
import cls from './admin.module.css';
import { dataHora } from './format';

export interface MudancaDaVersao {
  /** Data da mudança, em ISO. */
  at: string;
  /** Quem mudou. */
  actor: string;
  /** O que o rascunho troca na versão atual, por extenso. */
  muda?: string;
}

/** Marca, na sessão do navegador, a hora em que a página foi recarregada pelo botão "Recarregar a página". */
const RECARREGOU = 'bossa:recarregou-para-comparar';
/** Depois deste tempo a marca não vale mais: a recarga que ela anunciava já passou. */
const VALIDADE_MS = 20_000;

/**
 * Acima do editor, quando o rascunho foi feito sobre uma versão que não é mais a gravada. Depois de "Recarregar a
 * página", o aviso vem para a tela e recebe o foco: sem isto o navegador devolvia a rolagem ao botão Publicar, com o
 * aviso fora da vista, e um toque publicava por cima da mudança da outra pessoa.
 */
export function OutraVersao({ mudanca, oque }: { mudanca: MudancaDaVersao; oque: string }) {
  const aviso = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let recarregou = false;
    try {
      const marca = Number(window.sessionStorage.getItem(RECARREGOU));
      window.sessionStorage.removeItem(RECARREGOU);
      recarregou = marca > 0 && Date.now() - marca < VALIDADE_MS;
      window.history.scrollRestoration = 'auto';
    } catch {
      // Sem acesso à sessão do navegador, vale o aviso repetido junto do botão Publicar.
    }
    if (!recarregou) return;
    aviso.current?.scrollIntoView({ block: 'center' });
    aviso.current?.focus({ preventScroll: true });
  }, []);

  return (
    <p ref={aviso} tabIndex={-1} className={`notice notice--alerta ${cls.aviso}`}>
      {mudanca.actor} mudou {oque} em {dataHora(mudanca.at)}, depois que este rascunho começou. Compare antes de publicar:
      publicar troca a versão atual pela que está nos campos. Para ficar com a versão atual, descarte o rascunho.
      {mudanca.muda ? ` Publicar este rascunho muda na loja: ${mudanca.muda}.` : null}
    </p>
  );
}

/**
 * O mesmo aviso, curto, junto do botão Publicar: em editor comprido o aviso de cima fica fora da vista, e quem publica
 * precisa saber, ali, que vai trocar a versão de outra pessoa.
 */
export function OutraVersaoAoPublicar({ mudanca, oque }: { mudanca: MudancaDaVersao; oque: string }) {
  return (
    <p className={`notice notice--alerta ${cls.aviso}`}>
      {mudanca.actor} mudou {oque} em {dataHora(mudanca.at)}. Publicar agora troca a versão atual pela que está nos campos.
    </p>
  );
}

export function RecarregarPagina() {
  const recarregar = () => {
    // A página volta aberta no aviso da mudança da outra pessoa, e não de novo no botão Publicar.
    try {
      window.sessionStorage.setItem(RECARREGOU, String(Date.now()));
      window.history.scrollRestoration = 'manual';
    } catch {
      // Sem acesso à sessão do navegador, a página ainda recarrega e o aviso continua junto do botão.
    }
    window.scrollTo(0, 0);
    window.location.reload();
  };
  return (
    <button type="button" className={cls.botaoFoto} onClick={recarregar}>
      Recarregar a página
    </button>
  );
}
