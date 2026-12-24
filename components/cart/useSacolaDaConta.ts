'use client';

// Liga a sacola deste navegador à sacola da conta. O navegador guarda de quem é a sacola que está nele:
//   de ninguém, ao entrar: une as duas (maior quantidade); da mesma conta: vale a da conta;
//   de outra conta: é trocada pela de quem entrou; ao sair: sai do navegador e continua na conta.
import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { type CartLine, linhasValidas, mergeLines } from '@/lib/domain/cart';

const CHAVE = 'bossa.sacola.v1';
const CHAVE_CONTA = 'bossa.sacola.conta.v1';

interface Dono {
  conta: string;
  /** Mudança feita aqui que ainda não chegou à conta (ex.: sem conexão). Vale mais que a da conta. */
  pendente?: boolean;
}

function lerLocal<T>(chave: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(chave) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function gravarLocal(chave: string, valor: unknown): void {
  try {
    if (valor === null) window.localStorage.removeItem(chave);
    else window.localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* armazenamento cheio ou bloqueado: a sacola segue na página aberta */
  }
}

async function falar(corpo?: { conta: string; linhas: CartLine[]; unir?: boolean }): Promise<{ status: number; conta: string | null; linhas: CartLine[] }> {
  try {
    const r = await fetch('/api/sacola', corpo ? { method: 'PUT', body: JSON.stringify(corpo), headers: { 'Content-Type': 'application/json' }, keepalive: true } : { cache: 'no-store' });
    const dados = r.ok ? await r.json() : {};
    return { status: r.status, conta: dados.conta ?? null, linhas: linhasValidas(dados.linhas) };
  } catch {
    return { status: 0, conta: null, linhas: [] };
  }
}

export function useSacolaDaConta(
  contaId: string | null,
  lines: CartLine[],
  setLines: Dispatch<SetStateAction<CartLine[]>>,
  ready: boolean,
  setReady: Dispatch<SetStateAction<boolean>>,
): void {
  const atuais = useRef<CartLine[]>([]);
  /** Últimas linhas que a conta confirmou. O que for diferente disso é mudança feita aqui. */
  const naConta = useRef<string | null>(null);
  /** Conta gravações, para uma leitura que saiu antes não desfazer uma mudança que chegou depois. */
  const gravacoes = useRef(0);
  const gravando = useRef(false);

  const mostrar = useCallback(
    (linhas: CartLine[], dono: Dono | null) => {
      gravarLocal(CHAVE_CONTA, dono);
      naConta.current = dono ? JSON.stringify(linhas) : null;
      if (JSON.stringify(atuais.current) !== JSON.stringify(linhas)) {
        atuais.current = linhas;
        setLines(linhas);
      }
    },
    [setLines],
  );

  const gravar = useCallback(async () => {
    if (gravando.current) return;
    gravando.current = true;
    try {
      for (let dono = lerLocal<Dono>(CHAVE_CONTA); dono; dono = lerLocal<Dono>(CHAVE_CONTA)) {
        const linhas = atuais.current;
        if (JSON.stringify(linhas) === naConta.current) break;
        gravacoes.current += 1;
        gravarLocal(CHAVE_CONTA, { conta: dono.conta, pendente: true });
        const r = await falar({ conta: dono.conta, linhas });
        if (r.status === 200) {
          naConta.current = JSON.stringify(linhas);
          gravarLocal(CHAVE_CONTA, { conta: dono.conta });
        } else {
          // A sessão terminou com a sacola em uso: as escolhas ficam aqui e se unem à conta quando a pessoa entrar.
          if (r.status === 401) gravarLocal(CHAVE_CONTA, null);
          break;
        }
      }
    } finally {
      gravando.current = false;
    }
  }, []);

  const buscar = useCallback(async () => {
    const antes = gravacoes.current;
    const r = await falar();
    const dono = lerLocal<Dono>(CHAVE_CONTA);
    if (r.status !== 200) return;
    if (!r.conta) {
      if (dono?.pendente) gravarLocal(CHAVE_CONTA, null);
      else if (dono) mostrar([], null);
      return;
    }
    if (dono?.conta === r.conta) {
      if (dono.pendente || gravando.current) return gravar();
      if (gravacoes.current === antes) mostrar(r.linhas, { conta: r.conta });
      return;
    }
    if (dono || atuais.current.length === 0) return mostrar(r.linhas, { conta: r.conta });
    const enviadas = atuais.current;
    const unida = await falar({ conta: r.conta, linhas: enviadas, unir: true });
    if (unida.status !== 200) return;
    const mudou = atuais.current !== enviadas;
    const juntas = mudou ? mergeLines(atuais.current, unida.linhas) : unida.linhas;
    mostrar(juntas, { conta: r.conta });
    naConta.current = JSON.stringify(unida.linhas);
    if (mudou) await gravar();
  }, [gravar, mostrar]);

  // Ao abrir a página e quando a pessoa entra ou sai.
  useEffect(() => {
    const locais = linhasValidas(lerLocal(CHAVE));
    const dono = lerLocal<Dono>(CHAVE_CONTA);
    atuais.current = locais;
    setLines(locais);
    naConta.current = dono && !dono.pendente ? JSON.stringify(locais) : null;
    const mesmaConta = (dono?.conta ?? null) === contaId;
    // Com troca de conta, a sacola só aparece depois de conferida: ninguém vê a de outra pessoa.
    setReady(mesmaConta);
    if (!contaId && !dono) return;
    let vivo = true;
    void buscar().finally(() => vivo && setReady(true));
    return () => {
      vivo = false;
    };
  }, [contaId, buscar, setLines, setReady]);

  // Cada mudança fica no navegador e segue para a conta.
  useEffect(() => {
    atuais.current = lines;
    if (!ready) return;
    gravarLocal(CHAVE, lines);
    void gravar();
  }, [lines, ready, gravar]);

  // De volta a esta aba: traz o que mudou em outro navegador.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState === 'visible' && lerLocal(CHAVE_CONTA)) void buscar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', aoVoltar);
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('focus', aoVoltar);
    };
  }, [buscar]);
}
