#!/usr/bin/env python3
"""Gera recortes PNG de demonstração com transparência real.

Estes arquivos NÃO são fotos comerciais. Servem só para desenvolvimento e teste
da Bossa enquanto os recortes reais não forem enviados pelo painel.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1] / "public" / "media" / "demo"
ROOT.mkdir(parents=True, exist_ok=True)

MARFIM = (248, 244, 235, 255)
LINHO = (239, 231, 217, 255)
CAFE = (57, 39, 31, 255)
CACAU = (86, 64, 54, 255)
CREME = (232, 220, 198, 255)
CARAMELO = (166, 112, 72, 255)
ACO = (176, 176, 172, 255)
OURO = (184, 148, 92, 255)
PELE = (196, 154, 122, 255)


def canvas(w: int, h: int) -> Image.Image:
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def shade(color, delta: int):
    return tuple(max(0, min(255, c + delta)) if i < 3 else c for i, c in enumerate(color))


def save(img: Image.Image, name: str) -> None:
    path = ROOT / name
    img.save(path, "PNG", optimize=True)
    print(f"{name}: {img.size} alpha={img.getextrema()[3]}")


def finish_cutout(img: Image.Image) -> Image.Image:
    # Suaviza a borda sem criar halo branco: só o canal alpha é desfocado de leve.
    r, g, b, a = img.split()
    a = a.filter(ImageFilter.GaussianBlur(0.6))
    return Image.merge("RGBA", (r, g, b, a))


def shirt(fill, name: str, collar=True) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.polygon([(268, 300), (632, 300), (690, 1088), (210, 1088)], fill=fill)
    d.polygon([(268, 300), (78, 448), (156, 548), (292, 412)], fill=shade(fill, -10))
    d.polygon([(632, 300), (822, 448), (744, 548), (608, 412)], fill=shade(fill, -10))
    d.polygon([(300, 300), (600, 300), (620, 430), (280, 430)], fill=shade(fill, 12))
    if collar:
        d.polygon([(352, 248), (450, 352), (548, 248), (508, 228), (392, 228)], fill=shade(fill, -22))
        d.polygon([(392, 228), (450, 300), (508, 228)], fill=shade(fill, 8))
    else:
        d.ellipse((372, 248, 528, 340), fill=shade(fill, -16))
    for y in (460, 560, 660, 760, 860, 960):
        d.ellipse((436, y, 464, y + 28), fill=CACAU)
    save(finish_cutout(img), name)


def pants(fill, name: str) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((268, 168, 632, 292), 8, fill=shade(fill, 8))
    d.polygon([(268, 280), (438, 280), (408, 1110), (228, 1110)], fill=fill)
    d.polygon([(462, 280), (632, 280), (672, 1110), (492, 1110)], fill=fill)
    d.line([(450, 292), (450, 430)], fill=shade(fill, -20), width=4)
    save(finish_cutout(img), name)


def dress(fill, name: str) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.polygon([(348, 176), (552, 176), (590, 370), (310, 370)], fill=fill)
    d.polygon([(310, 360), (590, 360), (780, 1110), (120, 1110)], fill=shade(fill, -6))
    d.polygon([(348, 176), (390, 176), (400, 250), (330, 250)], fill=shade(fill, -18))
    d.polygon([(510, 176), (552, 176), (570, 250), (500, 250)], fill=shade(fill, -18))
    save(finish_cutout(img), name)


def blazer(fill, name: str) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.polygon([(236, 268), (664, 268), (730, 1110), (170, 1110)], fill=fill)
    d.polygon([(236, 268), (62, 478), (154, 562), (278, 400)], fill=shade(fill, -12))
    d.polygon([(664, 268), (838, 478), (746, 562), (622, 400)], fill=shade(fill, -12))
    d.polygon([(360, 248), (450, 390), (540, 248), (500, 236), (400, 236)], fill=shade(fill, -24))
    d.line([(450, 390), (450, 1100)], fill=CACAU, width=5)
    d.ellipse((430, 520, 470, 560), fill=CAFE)
    save(finish_cutout(img), name)


def watch(name: str, metal=ACO) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((392, 70, 508, 350), 18, fill=shade(CACAU, 10))
    d.rounded_rectangle((392, 850, 508, 1130), 18, fill=shade(CACAU, 10))
    d.ellipse((236, 330, 664, 870), fill=metal)
    d.ellipse((276, 370, 624, 830), fill=MARFIM)
    d.ellipse((292, 386, 608, 814), outline=shade(metal, -30), width=6)
    d.ellipse((432, 582, 468, 618), fill=CAFE)
    d.line([(450, 600), (450, 448)], fill=CAFE, width=8)
    d.line([(450, 600), (548, 648)], fill=CAFE, width=6)
    save(finish_cutout(img), name)


def perfume(name: str, liquid) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((392, 128, 508, 248), 10, fill=CAFE)
    d.rectangle((414, 240, 486, 338), fill=ACO)
    d.rounded_rectangle((268, 330, 632, 1050), 36, fill=liquid)
    d.rounded_rectangle((300, 390, 600, 980), 24, fill=shade(liquid, 18))
    d.rectangle((330, 560, 570, 568), fill=MARFIM)
    save(finish_cutout(img), name)


def bag(name: str, fill=CARAMELO) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.arc((292, 210, 608, 560), 200, 340, fill=CAFE, width=30)
    d.rounded_rectangle((208, 470, 692, 1050), 40, fill=fill)
    d.rounded_rectangle((208, 470, 692, 590), 20, fill=shade(fill, -16))
    d.ellipse((424, 700, 476, 752), fill=OURO)
    save(finish_cutout(img), name)


def necklace(name: str) -> None:
    img = canvas(900, 1200)
    d = ImageDraw.Draw(img)
    d.arc((210, 160, 690, 840), 18, 162, fill=OURO, width=16)
    d.ellipse((404, 770, 496, 878), fill=OURO)
    d.ellipse((428, 798, 472, 842), fill=MARFIM)
    save(finish_cutout(img), name)


def belt(name: str) -> None:
    img = canvas(1200, 700)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((70, 278, 990, 422), 14, fill=CAFE)
    d.rounded_rectangle((960, 246, 1130, 454), 12, fill=ACO)
    d.rectangle((1012, 318, 1084, 382), fill=CAFE)
    save(finish_cutout(img), name)


def paste_piece(base: Image.Image, filename: str, box: tuple[int, int, int, int]) -> None:
    piece = Image.open(ROOT / filename).convert("RGBA")
    piece.thumbnail((box[2], box[3]))
    base.alpha_composite(piece, (box[0], box[1]))


def editorial(name: str, pieces: list[tuple[str, tuple[int, int, int, int]]]) -> None:
    img = Image.new("RGBA", (1200, 1600), (206, 186, 158, 255))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, 1200, 1600), fill=(206, 186, 158, 255))
    d.ellipse((160, 40, 1040, 460), fill=(228, 210, 184, 255))
    d.ellipse((500, 170, 700, 400), fill=PELE)
    d.polygon([(430, 400), (770, 400), (860, 1520), (340, 1520)], fill=(92, 72, 60, 255))
    for filename, box in pieces:
        paste_piece(img, filename, box)
    save(img, name)


def scene(name: str, piece: str, size: tuple[int, int], bg) -> None:
    img = Image.new("RGBA", size, bg)
    paste_piece(img, piece, (size[0] // 6, size[1] // 8, int(size[0] * 0.7), int(size[1] * 0.78)))
    save(img, name)


def social(src_name: str, dest: str, size: tuple[int, int], caption: str) -> None:
    src = Image.open(ROOT / src_name).convert("RGBA")
    canvas_img = Image.new("RGBA", size, MARFIM)
    src.thumbnail((int(size[0] * 0.72), int(size[1] * 0.62)))
    x = (size[0] - src.width) // 2
    y = int(size[1] * 0.18)
    canvas_img.alpha_composite(src, (x, y))
    d = ImageDraw.Draw(canvas_img)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf", 64)
        small = ImageFont.truetype("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", 28)
    except OSError:
        font = ImageFont.load_default()
        small = font
    d.text((size[0] // 2, 70), "BOSSA", fill=CAFE, font=font, anchor="mt")
    d.text((size[0] // 2, size[1] - 80), caption, fill=CACAU, font=small, anchor="mt")
    save(canvas_img, dest)


def main() -> None:
    shirt(CREME, "camisa-marfim.png")
    shirt(CAFE, "camisa-cafe.png")
    shirt(LINHO, "camiseta-linho.png", collar=False)
    shirt(CREME, "blusa-marfim.png")
    shirt(LINHO, "cardigan-linho.png")
    shirt(CAFE, "jaqueta-cafe.png")
    blazer(LINHO, "blazer-linho.png")
    pants(CAFE, "calca-cafe.png")
    pants((92, 74, 58, 255), "calca-chino.png")
    dress(CAFE, "vestido-cafe.png")
    watch("relogio-aco.png", ACO)
    watch("relogio-couro.png", CAFE)
    perfume("perfume-cafe.png", (92, 58, 42, 235))
    perfume("perfume-marfim.png", (236, 224, 204, 235))
    bag("bolsa-caramelo.png")
    bag("bolsa-cafe.png", CAFE)
    necklace("colar-ouro.png")
    belt("cinto-cafe.png")
    editorial(
        "look-linho.png",
        [
            ("camisa-marfim.png", (330, 400, 540, 720)),
            ("calca-cafe.png", (360, 820, 480, 680)),
            ("bolsa-caramelo.png", (640, 860, 280, 380)),
            ("relogio-aco.png", (720, 500, 180, 240)),
            ("colar-ouro.png", (470, 280, 220, 280)),
        ],
    )
    editorial(
        "look-alfaiataria.png",
        [("blazer-linho.png", (320, 390, 560, 760)), ("vestido-cafe.png", (360, 760, 500, 700))],
    )
    scene("moda-editorial.png", "camisa-marfim.png", (1400, 1600), (198, 176, 148, 255))
    scene("sobre-editorial.png", "blazer-linho.png", (1200, 1500), (188, 164, 138, 255))
    social("camisa-marfim.png", "social-9x16.png", (1080, 1920), "Camisa de linho · demonstração")
    social("camisa-marfim.png", "social-4x5.png", (1080, 1350), "Camisa de linho · demonstração")
    print("ok", ROOT)


if __name__ == "__main__":
    main()
