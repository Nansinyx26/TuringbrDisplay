"""Gera os ícones PNG do PWA (pwa-192.png / pwa-512.png) em public/.

Sem eles o manifest aponta para arquivos inexistentes e o navegador loga 404.
Arte: telinha Turzx 3.5" IPS estilizada sobre fundo preto com brilho ciano.

Uso:  python tools/generate_pwa_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

PUBLIC = Path(__file__).resolve().parent.parent / "public"

BG_TOP = (7, 10, 18)
BG_BOTTOM = (0, 0, 0)
ACCENT = (0, 240, 255)
SECONDARY = (124, 58, 237)
GREEN = (0, 255, 140)


def rounded_mask(size: int, radius_ratio: float = 0.22) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=int(size * radius_ratio), fill=255
    )
    return mask


def make_icon(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size), BG_BOTTOM)
    draw = ImageDraw.Draw(img)

    # Fundo em degradê vertical
    for y in range(size):
        t = y / max(1, size - 1)
        draw.line(
            [(0, y), (size, y)],
            fill=tuple(int(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3)),
        )

    # Brilhos difusos (borrados depois)
    glow = Image.new("RGB", (size, size), (0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    r = size * 0.42
    gdraw.ellipse((-r * 0.3, -r * 0.3, r, r), fill=ACCENT)
    gdraw.ellipse((size - r, size - r * 0.55, size + r * 0.3, size + r * 0.3), fill=SECONDARY)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.16))
    img = Image.blend(img, glow, 0.30)
    draw = ImageDraw.Draw(img)

    # Moldura da telinha 480x320 (proporção 3:2)
    pad_x = size * 0.16
    screen_w = size - pad_x * 2
    screen_h = screen_w * 320 / 480
    top = (size - screen_h) / 2
    box = (pad_x, top, pad_x + screen_w, top + screen_h)
    radius = int(size * 0.05)

    draw.rounded_rectangle(box, radius=radius, fill=(4, 8, 14), outline=ACCENT, width=max(2, size // 64))

    # Anel de telemetria à esquerda
    cx = pad_x + screen_w * 0.28
    cy = top + screen_h * 0.5
    ring = screen_h * 0.27
    draw.arc(
        (cx - ring, cy - ring, cx + ring, cy + ring),
        start=130, end=410, fill=GREEN, width=max(2, size // 48),
    )

    # Barras de telemetria à direita
    bar_x = pad_x + screen_w * 0.52
    bar_w = screen_w * 0.34
    bar_h = max(2, size // 60)
    for i, (pct, color) in enumerate(((0.85, ACCENT), (0.62, GREEN), (0.40, SECONDARY))):
        by = cy - screen_h * 0.20 + i * screen_h * 0.20
        draw.rounded_rectangle(
            (bar_x, by, bar_x + bar_w, by + bar_h), radius=bar_h, fill=(40, 48, 64)
        )
        draw.rounded_rectangle(
            (bar_x, by, bar_x + bar_w * pct, by + bar_h), radius=bar_h, fill=color
        )

    # Cantos arredondados do ícone
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(img, (0, 0), rounded_mask(size))
    return out


def main() -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    for size in (192, 512):
        path = PUBLIC / f"pwa-{size}.png"
        make_icon(size).save(path, format="PNG", optimize=True)
        print(f"gerado: {path.relative_to(PUBLIC.parent)}")


if __name__ == "__main__":
    main()
