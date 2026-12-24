'use client';

// Liga a sacola deste navegador à sacola da conta. Cada linha guardada leva a marca de quem a pôs (lib/domain/cart.ts):
//   ao entrar: unem-se à conta as linhas de visitante e as que já eram dela; as de outra conta saem do navegador;
//   ao sair: a sacola fica vazia em todas as abas e continua guardada na conta;
//   sessão que acaba sozinha: a mudança que não chegou à conta espera marcada, até a mesma conta voltar.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  type CartLine,
  entrarNaConta,
  lerSacolaGuardada,
  linhasValidas,
  linhasVisiveis,
  mergeLines,
  mudarSacola,
  perderSessao,
  SACOLA_VAZIA,
  sacolaConfirmada,
  type SacolaGuardada,
} from '@/lib/domain/cart';

const CHAVE = 'bossa.sacola.v1';
const CHAVE_CONTA = 'bossa.sacola.conta.v1';

/** Ao sair, quanto se espera pela gravação do que ainda não chegou à conta. */
const ESPERA_AO_SAIR_MS = 4000;

/** Armazenamento cheio ou bloqueado: a sacola segue só na página aberta. */
let soNaPagina: SacolaGuardada | null = null;

function ler(): SacolaGuardada {
  if (soNaPagina) return soNaPagina;
  const valor = (chave: string): unknown => {
    try {
      return JSON.parse(window.localStorage.getItem(chave) ?? 'null');
    } catch {
      return null;
    }
  };
  return lerSacolaGuardada(valor(CHAVE), valor(CHAVE_CONTA));
}

function guardar(g: SacolaGuardada): void {
  const { linhas, ...conta } = g;
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(linhas));
    if (conta.conta) window.localStorage.setItem(CHAVE_CONTA, JSON.stringify(conta));
    else window.localStorage.removeItem(CHAVE_CONTA);
    soNaPagina = null;
  } catch {
    soNaPagina = g;
  }
}

/** Conta com sessão aberta neste navegador, pelo que as abas anotaram. */
const contaConectada = (g: SacolaGuardada) => (g.semSessao ? null : (g.conta ?? null));

async function falar(corpo?: { conta: string; linhas: CartLine[]; unir: boolean }): Promise<{ status: number; conta: string | null; linhas: CartLine[] }> {
  try {
    const r = await fetch('/api/sacola', corpo ? { method: 'PUT', body: JSON.stringify(corpo), headers: { 'Content-Type': 'application/json' }, keepalive: true } : { cache: 'no-store' });
    const dados = r.ok ? await r.json() : {};
    return { status: r.status, conta: dados.conta ?? null, linhas: linhasValidas(dados.linhas) };
  } catch {
    return { status: 0, conta: null, linhas: [] };
  }
}

export interface SacolaDaConta {
  lines: CartLine[];
  ready: boolean;
  /** Muda a sacola: fica no navegador na hora e segue para a conta. */
  mudar: (fn: (linhas: CartLine[]) => CartLine[]) => void;
  /** Antes de "Sair": tenta gravar na conta o que falta. Quando a saída se confirma, a sacola fica vazia aqui. */
  prepararSaida: () => Promise<void>;
}

export function useSacolaDaConta(contaId: string | null): SacolaDaConta {
  const router = useRouter();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  const atuais = useRef<CartLine[]>(lines);
  /** Conta em nome de quem esta aba escreve. Nula para visitante e depois de sair em outra aba. */
  const conta = useRef<string | null>(null);
  /** Conta com que o servidor montou a página. */
  const contaDaPagina = useRef<string | null>(contaId);
  /** Conta as mudanças, para uma leitura que saiu antes não desfazer o que a pessoa fez depois. */
  const mudancas = useRef(0);
  const gravando = useRef<Promise<void> | null>(null);
  const saindo = useRef(false);

  const mostrar = useCallback((linhas: CartLine[]) => {
    if (JSON.stringify(atuais.current) === JSON.stringify(linhas)) return;
    atuais.current = linhas;
    setLines(linhas);
  }, []);

  const assumir = useCallback(
    (id: string) => {
      const g = entrarNaConta(ler(), id);
      guardar(g);
      conta.current = id;
      mostrar(linhasVisiveis(g, id));
    },
    [mostrar],
  );

  /** O que outra aba fez vale aqui na hora. Se a conta mudou, nada da anterior continua à vista, nem na página. */
  const acompanhar = useCallback(() => {
    const g = ler();
    const conectada = contaConectada(g);
    const mesma = conta.current ? g.conta === conta.current : !conectada;
    if (!mesma) {
      conta.current = conectada === contaDaPagina.current ? conectada : null;
      if (conectada !== contaDaPagina.current) router.refresh();
    }
    mostrar(linhasVisiveis(g, conta.current));
  }, [mostrar, router]);

  const enviarPendentes = useCallback(async () => {
    while (conta.current) {
      const id = conta.current;
      const antes = ler();
      if (antes.conta !== id || !antes.pendente || antes.semSessao) return;
      const linhas = atuais.current;
      const unir = antes.pendente === 'unir';
      const r = await falar({ conta: id, linhas, unir });
      const agora = ler();
      // Saiu ou trocou de conta enquanto gravava: a resposta não vale mais.
      if (conta.current !== id || agora.conta !== id) return;
      if (r.status === 401) guardar(perderSessao(agora));
      if (r.status === 409) router.refresh();
      if (r.status !== 200) return;
      const mudou = atuais.current !== linhas;
      const finais = !unir ? atuais.current : mudou ? mergeLines(atuais.current, r.linhas) : r.linhas;
      const confirmada = sacolaConfirmada(agora, id, finais);
      guardar(mudou ? mudarSacola(confirmada, id, finais) : confirmada);
      mostrar(finais);
    }
  }, [mostrar, router]);

  const gravar = useCallback((): Promise<void> => {
    gravando.current ??= enviarPendentes().finally(() => {
      gravando.current = null;
    });
    return gravando.current;
  }, [enviarPendentes]);

  const buscar = useCallback(async () => {
    const antes = mudancas.current;
    const contaVista = ler().conta;
    const r = await falar();
    if (r.status !== 200) return;
    let g = ler();
    if (r.conta && r.conta === contaDaPagina.current) {
      if (conta.current !== r.conta || g.conta !== r.conta || g.semSessao) assumir(r.conta);
      g = ler();
      if (g.pendente) return gravar();
      if (mudancas.current !== antes) return;
      guardar(sacolaConfirmada(g, r.conta, r.linhas));
      mostrar(r.linhas);
      return;
    }
    if (!r.conta && g.conta === contaVista) {
      g = perderSessao(g);
      guardar(g);
      // A sessão acabou com a página aberta: a escolha que ainda não chegou à conta segue nesta tela, com a marca dela.
      if (conta.current && g.semSessao) return;
    }
    conta.current = null;
    mostrar(linhasVisiveis(ler(), null));
    if (r.conta !== contaDaPagina.current) router.refresh();
  }, [assumir, gravar, mostrar, router]);

  // Ao abrir a página e quando a pessoa entra ou sai.
  useEffect(() => {
    contaDaPagina.current = contaId;
    if (!contaId) {
      if (saindo.current) guardar(SACOLA_VAZIA);
      saindo.current = false;
      conta.current = null;
      const g = ler();
      mostrar(linhasVisiveis(g, null));
      setReady(true);
      if (contaConectada(g)) void buscar();
      return;
    }
    const antes = ler();
    // Com troca de conta, a sacola só aparece depois de conferida com a guardada na conta.
    setReady(contaConectada(antes) === contaId && antes.pendente !== 'unir');
    assumir(contaId);
    let vivo = true;
    void (ler().pendente ? gravar() : buscar()).finally(() => vivo && setReady(true));
    return () => {
      vivo = false;
    };
  }, [contaId, assumir, buscar, gravar, mostrar]);

  // Outra aba mudou a sacola, entrou ou saiu.
  useEffect(() => {
    const aoGuardar = (e: StorageEvent) => {
      if (e.key === CHAVE || e.key === CHAVE_CONTA || e.key === null) acompanhar();
    };
    window.addEventListener('storage', aoGuardar);
    return () => window.removeEventListener('storage', aoGuardar);
  }, [acompanhar]);

  // De volta a esta aba, ou a uma página que o navegador tinha guardado: traz o que mudou em outro lugar.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return;
      acompanhar();
      if (conta.current || contaDaPagina.current) void buscar();
    };
    const aoReabrir = (e: PageTransitionEvent) => {
      if (e.persisted) aoVoltar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', aoVoltar);
    window.addEventListener('pageshow', aoReabrir);
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('focus', aoVoltar);
      window.removeEventListener('pageshow', aoReabrir);
    };
  }, [acompanhar, buscar]);

  const mudar = useCallback(
    (fn: (linhas: CartLine[]) => CartLine[]) => {
      acompanhar();
      const novas = fn(atuais.current);
      if (novas === atuais.current) return;
      mudancas.current += 1;
      guardar(mudarSacola(ler(), conta.current, novas));
      mostrar(novas);
      void gravar();
    },
    [acompanhar, gravar, mostrar],
  );

  const prepararSaida = useCallback(async () => {
    saindo.current = true;
    await Promise.race([gravar(), new Promise<void>((r) => window.setTimeout(r, ESPERA_AO_SAIR_MS))]);
  }, [gravar]);

  return { lines, ready, mudar, prepararSaida };
}
