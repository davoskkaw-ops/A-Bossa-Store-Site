'use client';

// "Avisar quando voltar": ocupa o lugar do botão de compra quando a escolha está esgotada (guia, página 9).
// Pede e-mail e autorização, guarda o pedido no servidor e confirma na própria tela. Nenhum e-mail sai daqui.
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { pedirAvisoReposicaoAction } from '@/app/actions/reposicao';
import type { TextosDoAviso } from '@/lib/data/types';
import { TextField } from './Field';
import styles from './produto.module.css';

type CampoDoErro = 'opcao' | 'email' | 'autorizacao';

export interface AvisoReposicaoProps {
  productId: string;
  /** Variação esgotada escolhida. Ausente = ainda falta escolher o tamanho ou o volume. */
  sku?: string;
  /** A variação por extenso (ex.: "Marfim, tamanho GG"). */
  opcao: string;
  /** O que falta escolher, quando não há variação (ex.: "um tamanho"). */
  faltaEscolher?: string;
  email: string;
  onEmail: (email: string) => void;
  /** E-mail do pedido já guardado para esta variação. */
  pedidoPara?: string;
  onPedido: (sku: string, email: string) => void;
  /** Tentou pedir sem escolher: a página leva o foco até a escolha. */
  onFaltaEscolha: () => void;
  /** Frase de autorização e mensagem de confirmação, editadas em Configurações. */
  textos: TextosDoAviso;
  /** O servidor tem envio de e-mail configurado. Sem ele, a confirmação diz que nada é enviado. */
  envioConfigurado?: boolean;
}

export function AvisoReposicao({
  productId,
  sku,
  opcao,
  faltaEscolher,
  email,
  onEmail,
  pedidoPara,
  onPedido,
  onFaltaEscolha,
  textos,
  envioConfigurado = false,
}: AvisoReposicaoProps) {
  const [autorizado, setAutorizado] = useState(false);
  const [frase, setFrase] = useState(textos.autorizacao);
  const [erro, setErro] = useState<{ sku: string; campo: CampoDoErro; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const formulario = useRef<HTMLFormElement>(null);
  const confirmacao = useRef<HTMLParagraphElement>(null);
  const acabouDePedir = useRef(false);

  // O formulário dá lugar à confirmação: o foco vai para ela, sem se perder.
  useEffect(() => {
    if (!pedidoPara || !acabouDePedir.current) return;
    acabouDePedir.current = false;
    confirmacao.current?.focus();
  }, [pedidoPara]);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    if (!sku) {
      onFaltaEscolha();
      return;
    }
    setErro(null);
    iniciar(async () => {
      try {
        const r = await pedirAvisoReposicaoAction({ productId, sku, email, autorizado, frase });
        if (r.ok) {
          acabouDePedir.current = true;
          setAutorizado(false);
          onPedido(sku, r.email);
          return;
        }
        setErro({ sku, campo: r.campo, texto: r.erro });
        // A frase mudou com a página aberta: mostra a nova, desmarcada, para a pessoa ler antes de aceitar.
        if (r.frase) {
          setFrase(r.frase);
          setAutorizado(false);
        }
        const alvo = r.campo === 'email' ? '#aviso-email' : r.campo === 'autorizacao' ? '#aviso-autorizacao' : null;
        if (alvo) formulario.current?.querySelector<HTMLElement>(alvo)?.focus();
      } catch {
        setErro({ sku, campo: 'opcao', texto: 'Falha de conexão. O pedido não foi guardado; tente de novo.' });
      }
    });
  }

  if (sku && pedidoPara) {
    return (
      <p ref={confirmacao} tabIndex={-1} className={styles.avisoPedido} role="status">
        <strong>{textos.confirmacao}</strong> {opcao ? `${opcao}, para ` : 'Para '}
        <span className={styles.avisoEmail}>{pedidoPara}</span>.{envioConfigurado ? '' : ' Nesta prévia, nenhum e-mail é enviado.'}
      </p>
    );
  }

  // O erro vale para a variação em que apareceu e some quando a pessoa corrige o campo.
  const erroDe = (campo: CampoDoErro) => (erro?.campo === campo && erro.sku === sku ? erro.texto : undefined);

  return (
    <form ref={formulario} className={styles.reposicao} onSubmit={enviar} noValidate aria-label="Aviso de reposição">
      <p className={styles.reposicaoTexto}>
        {sku
          ? `${opcao ? `${opcao}. ` : ''}Deixe seu e-mail para saber quando voltar.`
          : `Escolha ${faltaEscolher} e deixe seu e-mail para saber quando voltar.`}
      </p>
      <TextField
        id="aviso-email"
        label="E-mail"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        maxLength={254}
        required
        value={email}
        onChange={(e) => {
          onEmail(e.target.value);
          setErro(null);
        }}
        error={erroDe('email')}
      />
      <label className={styles.autorizar}>
        <input
          id="aviso-autorizacao"
          type="checkbox"
          checked={autorizado}
          onChange={(e) => {
            setAutorizado(e.target.checked);
            setErro(null);
          }}
          aria-invalid={erroDe('autorizacao') ? true : undefined}
          aria-describedby={erroDe('autorizacao') ? 'aviso-autorizacao-erro' : undefined}
        />
        <span>{frase}</span>
      </label>
      {erroDe('autorizacao') ? (
        <p id="aviso-autorizacao-erro" className="field-error" role="alert">
          {erroDe('autorizacao')}
        </p>
      ) : null}
      <button type="submit" className={`btn btn--primary btn--block ${styles.adicionar}`} aria-disabled={pendente || undefined}>
        {pendente ? 'Guardando…' : 'Avisar quando voltar'}
      </button>
      {erroDe('opcao') ? (
        <p className={styles.msgAcao} data-tom="erro" role="alert">
          {erroDe('opcao')}
        </p>
      ) : null}
    </form>
  );
}
