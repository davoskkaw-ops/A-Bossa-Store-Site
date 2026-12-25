'use client';

// Mantém na tela a seção que a pessoa via quando a largura da janela muda: girar o celular ou o tablet, dividir a tela,
// arrastar a borda da janela. Vale para a página inicial, onde a altura de cada seção depende da janela. Não desenha nada.
import { useEffect } from 'react';
import { marcar, rolagemPara, secaoEmVista, type Caixa, type Marca } from './secao-ao-girar';

/** Depois da mudança, o navegador e a própria página ainda ajustam medidas por alguns instantes. */
const GUARDA_MS = 800;

export function ManterSecaoAoGirar({ ids }: { ids: readonly string[] }) {
  const chave = ids.join(' ');

  useEffect(() => {
    const lista = chave.split(' ').filter(Boolean);
    const raiz = document.documentElement;
    // Largura da página, e não da janela visível: ampliar com os dedos não conta como giro.
    const larguraAtual = () => raiz.clientWidth;
    const topoUtil = () => parseFloat(window.getComputedStyle(raiz).getPropertyValue('--header-h')) || 0;
    // Onde a página para ao ir até a seção (scroll-margin-top). A abertura não define: fica sob o cabeçalho.
    const encosto = (indice: number) => {
      const el = document.getElementById(lista[indice]);
      return (el && parseFloat(window.getComputedStyle(el).scrollMarginTop)) || topoUtil();
    };
    const secoes = () => lista.map((id) => document.getElementById(id));
    const caixas = (): (Caixa | null)[] =>
      secoes().map((el) => {
        const r = el?.getBoundingClientRect();
        return r && r.height > 0 ? { topo: r.top, altura: r.height } : null;
      });

    let largura = larguraAtual();
    let marca: Marca | null = null;
    let guardaAte = 0;
    let quadroDeAnotar = 0;
    let quadroDeRepor = 0;
    let esperas: number[] = [];
    const emGuarda = () => window.performance.now() < guardaAte;

    // Guarda a seção em vista e a posição dentro dela. Com a largura já mudada, ou logo depois da mudança, vale o que
    // foi guardado antes: a posição de agora é justamente a que saiu do lugar.
    const anotar = () => {
      quadroDeAnotar = 0;
      if (larguraAtual() !== largura || emGuarda()) return;
      const medidas = caixas();
      const aberta = secoes().findIndex((el) => el?.getAttribute('data-aberto') === 'true');
      const indice = secaoEmVista(medidas, topoUtil(), window.innerHeight, aberta >= 0 ? aberta : undefined);
      const caixa = indice === null ? null : medidas[indice];
      marca = indice !== null && caixa ? { indice, fracao: marcar(caixa, encosto(indice)) } : null;
    };

    const repor = () => {
      quadroDeRepor = 0;
      if (!marca) return;
      const caixa = caixas()[marca.indice];
      if (!caixa) return;
      const alvo = rolagemPara(caixa, marca.fracao, encosto(marca.indice), window.scrollY);
      if (Math.abs(alvo - window.scrollY) > 1) window.scrollTo({ top: alvo, left: window.scrollX, behavior: 'instant' });
    };
    const pedirRepor = () => {
      if (!quadroDeRepor) quadroDeRepor = window.requestAnimationFrame(repor);
    };

    const aoRolar = () => {
      // Na guarda, quem rolou foi o navegador ou a página ao se acomodar: a seção volta ao lugar.
      if (emGuarda()) pedirRepor();
      else if (!quadroDeAnotar) quadroDeAnotar = window.requestAnimationFrame(anotar);
    };

    const aoMudar = () => {
      const nova = larguraAtual();
      if (nova === largura) return;
      largura = nova;
      guardaAte = window.performance.now() + GUARDA_MS;
      pedirRepor();
      esperas.forEach((t) => window.clearTimeout(t));
      esperas = [120, 400, GUARDA_MS - 20].map((ms) =>
        window.setTimeout(() => {
          if (emGuarda()) pedirRepor();
        }, ms),
      );
    };

    // Qualquer gesto da pessoa encerra a guarda, com a reposição que estiver na fila: dali em diante a rolagem é dela.
    const soltar = () => {
      guardaAte = 0;
      if (quadroDeRepor) window.cancelAnimationFrame(quadroDeRepor);
      quadroDeRepor = 0;
    };

    anotar();
    const retrato = window.matchMedia('(orientation: portrait)');
    window.addEventListener('scroll', aoRolar, { passive: true });
    window.addEventListener('resize', aoMudar);
    window.addEventListener('orientationchange', aoMudar);
    retrato.addEventListener('change', aoMudar);
    const gestos = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const;
    gestos.forEach((g) => window.addEventListener(g, soltar, { passive: true }));
    // As seções mudam de altura um pouco depois da janela (o painel do look troca de lugar): cada mudança repõe.
    const observador = 'ResizeObserver' in window ? new ResizeObserver(() => (emGuarda() ? pedirRepor() : undefined)) : null;
    if (observador) secoes().forEach((el) => el && observador.observe(el));

    return () => {
      window.removeEventListener('scroll', aoRolar);
      window.removeEventListener('resize', aoMudar);
      window.removeEventListener('orientationchange', aoMudar);
      retrato.removeEventListener('change', aoMudar);
      gestos.forEach((g) => window.removeEventListener(g, soltar));
      observador?.disconnect();
      esperas.forEach((t) => window.clearTimeout(t));
      if (quadroDeAnotar) window.cancelAnimationFrame(quadroDeAnotar);
      if (quadroDeRepor) window.cancelAnimationFrame(quadroDeRepor);
    };
  }, [chave]);

  return null;
}
