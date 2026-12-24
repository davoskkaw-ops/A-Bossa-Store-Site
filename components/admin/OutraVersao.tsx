'use client';

// Duas telas da gestão abertas na mesma versão: aviso do rascunho que não chegou a ser publicado e recarga da página.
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

/** Acima do editor, quando o rascunho foi feito sobre uma versão que não é mais a gravada. */
export function OutraVersao({ mudanca, oque }: { mudanca: MudancaDaVersao; oque: string }) {
  return (
    <p className={`notice notice--alerta ${cls.aviso}`}>
      {mudanca.actor} mudou {oque} em {dataHora(mudanca.at)}, depois que este rascunho começou. Compare antes de publicar:
      publicar troca a versão atual pela que está nos campos. Para ficar com a versão atual, descarte o rascunho.
      {mudanca.muda ? ` Publicar este rascunho muda na loja: ${mudanca.muda}.` : null}
    </p>
  );
}

export function RecarregarPagina() {
  return (
    <button type="button" className={cls.botaoFoto} onClick={() => window.location.reload()}>
      Recarregar a página
    </button>
  );
}
