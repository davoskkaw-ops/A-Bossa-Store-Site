#!/usr/bin/env python3
"""Gera components/site/Wordmark.tsx: as assinaturas da Bossa em vetor.

Uso:  python3 scripts/gerar-wordmark.py caminho/para/BodoniModa[opsz,wght].ttf
Dependência: fonttools (pip install fonttools).

A fonte do guia é Didot. Enquanto a licença web de Didot não é confirmada, o guia manda usar Bodoni Moda
(Google Fonts, licença OFL) e registrar a diferença. Os pesos abaixo foram medidos nas telas aprovadas:
a espessura da haste em relação à altura da maiúscula é de cerca de 11% na palavra da abertura e de
cerca de 15% no logotipo do cabeçalho e do rodapé.
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

MARCAS = [
    # nome,                texto,   peso, tamanho óptico, entreletra (unidades da fonte)
    ('BOSSA_MONUMENTAL',   'BOSSA', 460,  32,             -18),
    ('BOSSA_ASSINATURA',   'Bossa', 520,  20,             -6),
    ('BOSSA_ASSINATURA_GRANDE', 'Bossa', 580, 32,         -6),
]


def desenhar(caminho, texto, peso, optico, entreletra):
    fonte = instancer.instantiateVariableFont(TTFont(caminho), {'wght': peso, 'opsz': optico})
    glifos, cmap, hmtx = fonte.getGlyphSet(), fonte.getBestCmap(), fonte['hmtx']
    pena, limites, x = SVGPathPen(glifos), BoundsPen(glifos), 0
    for letra in texto:
        g = cmap[ord(letra)]
        t = (1, 0, 0, -1, x, 0)
        glifos[g].draw(TransformPen(pena, t))
        glifos[g].draw(TransformPen(limites, t))
        x += hmtx[g][0] + entreletra
    x0, y0, x1, y1 = limites.bounds
    return pena.getCommands(), (round(x0, 1), round(y0, 1), round(x1 - x0, 1), round(y1 - y0, 1))


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    blocos = []
    for nome, texto, peso, optico, entreletra in MARCAS:
        d, (x, y, w, h) = desenhar(sys.argv[1], texto, peso, optico, entreletra)
        blocos.append(
            f"const {nome} = {{\n  viewBox: '{x} {y} {w} {h}',\n  proporcao: {round(w / h, 4)},\n  d: '{d}',\n}};\n"
        )
    saida = CABECALHO + '\n'.join(blocos) + RODAPE
    open('components/site/Wordmark.tsx', 'w', encoding='utf8').write(saida)
    print('components/site/Wordmark.tsx gerado')


CABECALHO = """// Assinaturas da Bossa em vetor. Geradas a partir de Bodoni Moda, a fonte provisória do guia enquanto a
// licença web de Didot não é confirmada. Em vetor, a largura não depende do carregamento da fonte e a palavra
// pode ir de uma borda à outra sem esticar as letras.
// Não editar à mão: refaça com scripts/gerar-wordmark.py (pesos e medidas explicados no próprio script).
import type { CSSProperties } from 'react';

"""

RODAPE = """
interface Props {
  className?: string;
  style?: CSSProperties;
  /** Texto para leitores de tela. Sem título, o desenho é decorativo. */
  titulo?: string;
}

function Desenho({ marca, className, style, titulo }: Props & { marca: typeof BOSSA_MONUMENTAL }) {
  return (
    <svg
      viewBox={marca.viewBox}
      className={className}
      style={style}
      role={titulo ? 'img' : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      focusable="false"
    >
      <path d={marca.d} fill="currentColor" />
    </svg>
  );
}

/** "BOSSA" em caixa alta: só na abertura da home. */
export function PalavraMonumental(props: Props) {
  return <Desenho marca={BOSSA_MONUMENTAL} {...props} />;
}

/** "Bossa": logotipo do cabeçalho e das telas de acesso. */
export function Assinatura(props: Props) {
  return <Desenho marca={BOSSA_ASSINATURA} {...props} />;
}

/** "Bossa" em tamanho de cartaz: assinatura do rodapé. */
export function AssinaturaGrande(props: Props) {
  return <Desenho marca={BOSSA_ASSINATURA_GRANDE} {...props} />;
}

export const PROPORCAO_MONUMENTAL = BOSSA_MONUMENTAL.proporcao;
export const PROPORCAO_ASSINATURA = BOSSA_ASSINATURA.proporcao;
export const PROPORCAO_ASSINATURA_GRANDE = BOSSA_ASSINATURA_GRANDE.proporcao;
"""

if __name__ == '__main__':
    main()
