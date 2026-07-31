"""
Gerador do pacote de GIFs nativos da Telinha Turzx 3.5" IPS (480x320).

Todos os GIFs sao gerados localmente e gravados em public/gifs/, portanto o
painel nao depende de nenhuma CDN externa (Giphy/Mixkit bloqueiam hotlink).
Cada cena e um loop perfeito: as funcoes de animacao usam apenas harmonicas
inteiras de t em [0,1), entao o frame N encosta exatamente no frame 0.

Uso:  python tools/generate_gif_pack.py
"""

import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 480, 320
FRAMES = 40
DURATION = 50  # ms por frame -> loop de 2.0s
COLORS = 96

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'gifs')

YY, XX = np.mgrid[0:H, 0:W]
U = XX / W
V = YY / H
TAU = math.pi * 2


# ----------------------------------------------------------------------------
# utilitarios
# ----------------------------------------------------------------------------

def to_img(arr):
    """array float (H,W,3) em 0..1 -> PIL RGB"""
    return Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), 'RGB')


def mono_font(size):
    for name in ('consola.ttf', 'cour.ttf', 'DejaVuSansMono.ttf'):
        path = os.path.join('C:\\Windows\\Fonts', name)
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def vgrad(top, bottom):
    """gradiente vertical entre duas cores RGB 0..1"""
    top = np.array(top, dtype=np.float32)
    bottom = np.array(bottom, dtype=np.float32)
    return top[None, None, :] + (bottom - top)[None, None, :] * V[:, :, None]


def glow(img, radius, strength):
    """soma um blur da propria imagem para simular bloom de neon"""
    blurred = img.filter(ImageFilter.GaussianBlur(radius))
    base = np.asarray(img, dtype=np.float32) / 255.0
    bl = np.asarray(blurred, dtype=np.float32) / 255.0
    return to_img(np.clip(base + bl * strength, 0, 1))


def save_gif(name, frames, colors=COLORS):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, name + '.gif')
    quantized = [
        f.convert('RGB').quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)
        for f in frames
    ]
    quantized[0].save(
        path,
        save_all=True,
        append_images=quantized[1:],
        duration=DURATION,
        loop=0,
        optimize=True,
        disposal=2,
    )
    size_kb = os.path.getsize(path) / 1024
    print(f'  {name}.gif  {len(frames)} frames  {size_kb:7.1f} KB')
    return path


# ----------------------------------------------------------------------------
# cenas geradas por campo de pixels (numpy)
# ----------------------------------------------------------------------------

def scene_plasma_flow():
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        d = np.sqrt((U - 0.5) ** 2 + (V - 0.5) ** 2)
        f = (np.sin(TAU * (3 * U + t))
             + np.sin(TAU * (2 * V - t))
             + np.sin(TAU * (2 * U + 2 * V + t))
             + np.sin(TAU * (4 * d - t)))
        f = f / 4.0
        r = 0.5 + 0.5 * np.sin(TAU * (f + 0.00))
        g = 0.5 + 0.5 * np.sin(TAU * (f + 0.33))
        b = 0.5 + 0.5 * np.sin(TAU * (f + 0.66))
        rgb = np.stack([r * 0.85, g * 0.45, b], axis=-1)
        frames.append(to_img(rgb ** 1.15))
    return frames


def scene_aurora_borealis():
    rng = random.Random(7)
    stars = [(rng.random(), rng.random() * 0.7, rng.random()) for _ in range(220)]
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        rgb = vgrad((0.01, 0.02, 0.09), (0.02, 0.06, 0.14)).copy()

        # estrelas
        img = to_img(rgb)
        d = ImageDraw.Draw(img)
        for sx, sy, ph in stars:
            tw = 0.45 + 0.55 * (0.5 + 0.5 * math.sin(TAU * (t * 2 + ph)))
            c = int(200 * tw)
            d.point((sx * W, sy * H), fill=(c, c, min(255, c + 40)))
        rgb = np.asarray(img, dtype=np.float32) / 255.0

        # cortinas de aurora
        for k, (base, amp, freq, width, col) in enumerate([
            (0.42, 0.10, 1.0, 0.085, (0.15, 0.95, 0.62)),
            (0.52, 0.07, 2.0, 0.070, (0.35, 0.55, 0.98)),
            (0.34, 0.05, 3.0, 0.050, (0.75, 0.35, 0.95)),
        ]):
            center = base + amp * np.sin(TAU * (freq * U + t + k * 0.27))
            band = np.exp(-(((V - center) / width) ** 2))
            # estrias verticais
            stripes = 0.65 + 0.35 * np.sin(TAU * (U * 18 + t * (k + 1)))
            band = band * stripes
            rgb += band[:, :, None] * np.array(col, dtype=np.float32)[None, None, :] * 0.9

        img = to_img(np.clip(rgb, 0, 1))
        frames.append(glow(img, 7, 0.35))
    return frames


def scene_deep_space():
    rng = random.Random(21)
    stars = [(rng.random(), rng.random(), rng.uniform(0.3, 1.0), rng.random()) for _ in range(320)]
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        # nebulosa
        n = (np.sin(TAU * (U * 1 + 0.15 * np.sin(TAU * (V * 2 + t))))
             + np.sin(TAU * (V * 2 - t))
             + np.sin(TAU * (U * 3 + V * 1 + t)))
        n = (n / 3.0 + 1) / 2
        rgb = np.stack([
            0.05 + 0.28 * n ** 2,
            0.02 + 0.10 * n ** 3,
            0.09 + 0.45 * n ** 2,
        ], axis=-1)
        img = to_img(rgb)
        d = ImageDraw.Draw(img)
        for sx, sy, sp, ph in stars:
            x = ((sx + t * sp * 0.25) % 1.0) * W
            y = sy * H
            tw = 0.5 + 0.5 * math.sin(TAU * (t * 3 + ph))
            c = int(120 + 135 * sp * tw)
            r = 1.4 if sp > 0.85 else 0.7
            d.ellipse([x - r, y - r, x + r, y + r], fill=(c, c, 255))
        frames.append(glow(img, 4, 0.25))
    return frames


def scene_ocean_waves():
    frames = []
    horizon = 0.42
    for i in range(FRAMES):
        t = i / FRAMES
        sky = vgrad((0.10, 0.03, 0.22), (0.98, 0.45, 0.20))
        sea = vgrad((0.90, 0.35, 0.18), (0.02, 0.09, 0.26))
        rgb = np.where((V < horizon)[:, :, None], sky, sea).astype(np.float32)

        img = to_img(rgb)
        d = ImageDraw.Draw(img)
        # sol
        cy = horizon * H - 26
        d.ellipse([W / 2 - 46, cy - 46, W / 2 + 46, cy + 46], fill=(255, 210, 90))
        rgb = np.asarray(img, dtype=np.float32) / 255.0

        # ondas: faixas senoidais abaixo do horizonte
        below = V > horizon
        depth = np.clip((V - horizon) / (1 - horizon), 0, 1)
        w = np.zeros_like(V)
        for k, (fx, sp, amp) in enumerate([(6, 1, 1.0), (11, -2, 0.6), (17, 3, 0.35)]):
            w += amp * np.sin(TAU * (U * fx + V * (8 + 6 * k) + sp * t))
        w = w / 1.95
        spec = np.clip(w, 0, 1) ** 3 * (1 - depth * 0.75)
        rgb += (spec * below)[:, :, None] * np.array([1.0, 0.78, 0.45], dtype=np.float32)
        # reflexo do sol
        col = np.exp(-(((U - 0.5) / 0.085) ** 2))
        rgb += (col * below * (0.35 + 0.4 * np.abs(w)) * (1 - depth * 0.6))[:, :, None] \
            * np.array([1.0, 0.62, 0.25], dtype=np.float32)

        frames.append(to_img(np.clip(rgb, 0, 1)))
    return frames


# ----------------------------------------------------------------------------
# cenas desenhadas (ImageDraw)
# ----------------------------------------------------------------------------

def scene_neon_tunnel():
    rings = 14
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        img = Image.new('RGB', (W, H), (4, 2, 12))
        d = ImageDraw.Draw(img)
        cx = W / 2 + 26 * math.sin(TAU * t)
        cy = H / 2 + 14 * math.sin(TAU * (t * 2))
        for k in range(rings, 0, -1):
            p = ((k / rings) + t) % 1.0
            scale = 0.035 * math.exp(4.2 * p)
            rx, ry = W * scale, H * scale
            hue = (p + 0.6) % 1.0
            col = (
                int(255 * (0.5 + 0.5 * math.sin(TAU * hue))),
                int(90 * (0.5 + 0.5 * math.sin(TAU * (hue + 0.33)))),
                int(255 * (0.5 + 0.5 * math.sin(TAU * (hue + 0.66)))),
            )
            width = max(1, int(2 + 7 * p))
            d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=col, width=width)
        # raios radiais
        for a in range(12):
            ang = TAU * (a / 12 + t * 0.08)
            d.line([cx, cy, cx + math.cos(ang) * W, cy + math.sin(ang) * W],
                   fill=(40, 12, 70), width=1)
        frames.append(glow(img, 9, 0.55))
    return frames


def scene_synthwave_grid():
    horizon = int(H * 0.52)
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        rgb = vgrad((0.16, 0.02, 0.32), (0.55, 0.06, 0.42))
        rgb[horizon:] = 0
        img = to_img(rgb)
        d = ImageDraw.Draw(img)

        # sol com cortes horizontais
        sun_r = 82
        scx, scy = W / 2, horizon - 12
        for y in range(int(scy - sun_r), int(scy + sun_r)):
            if y > horizon:
                break
            band = ((y - int(scy - sun_r)) // 7) % 2
            gap = y > scy - sun_r * 0.15 and band == 1
            if gap:
                continue
            half = math.sqrt(max(0.0, sun_r ** 2 - (y - scy) ** 2))
            mix = (y - (scy - sun_r)) / (2 * sun_r)
            col = (255, int(90 + 130 * (1 - mix)), int(60 + 150 * (1 - mix)))
            d.line([scx - half, y, scx + half, y], fill=col)

        # chao
        d.rectangle([0, horizon, W, H], fill=(8, 2, 22))
        # linhas de perspectiva verticais
        for k in range(-14, 15):
            x_far = W / 2 + k * 9
            x_near = W / 2 + k * 90
            d.line([x_far, horizon, x_near, H], fill=(210, 40, 190), width=1)
        # linhas horizontais rolando em direcao ao observador
        rows = 12
        for k in range(rows):
            p = ((k / rows) + t) % 1.0
            y = horizon + (H - horizon) * (p ** 2.1)
            bright = int(90 + 165 * p)
            d.line([0, y, W, y], fill=(bright, 30, min(255, bright + 40)), width=1 + int(p * 2))

        # brilho do horizonte
        d.line([0, horizon, W, horizon], fill=(255, 120, 220), width=2)
        frames.append(glow(img, 6, 0.4))
    return frames


def scene_cyber_city():
    rng = random.Random(1337)
    layers = []
    for depth, (count, hmin, hmax, col) in enumerate([
        (14, 0.28, 0.55, (18, 10, 42)),
        (11, 0.38, 0.70, (11, 6, 30)),
        (8, 0.50, 0.86, (5, 3, 18)),
    ]):
        blds = []
        x = -30
        while x < W + 30:
            bw = rng.randint(26, 58)
            bh = int(H * rng.uniform(hmin, hmax))
            windows = [(rng.randint(0, 3), rng.randint(0, 11), rng.randint(2, 8), rng.random())
                       for _ in range(rng.randint(6, 16))]
            blds.append((x, bw, bh, windows))
            x += bw + rng.randint(6, 16)
        layers.append((col, blds, depth))

    neon = (0, 255, 140)
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        rgb = vgrad((0.03, 0.01, 0.10), (0.42, 0.05, 0.34))
        img = to_img(rgb)
        d = ImageDraw.Draw(img)

        for col, blds, depth in layers:
            for (x, bw, bh, windows) in blds:
                top = H - bh
                d.rectangle([x, top, x + bw, H], fill=col)
                for (wx, wy, period, phase) in windows:
                    # pisca com periodo inteiro -> loop perfeito
                    on = math.sin(TAU * (t * period + phase)) > -0.15
                    if not on:
                        continue
                    px = x + 6 + wx * 12
                    py = top + 8 + wy * 14
                    if px + 5 > x + bw - 3 or py + 7 > H:
                        continue
                    tint = (neon if (wx + wy) % 3 else (255, 60, 160))
                    fade = 0.35 + 0.65 * depth / 2
                    d.rectangle([px, py, px + 5, py + 7],
                                fill=tuple(int(c * fade) for c in tint))

        # chuva diagonal
        rr = random.Random(99)
        for _ in range(150):
            rx = rr.random()
            ry = rr.random()
            y = ((ry + t * 3) % 1.0) * H
            x = (rx * W - y * 0.18) % W
            d.line([x, y, x - 4, y + 13], fill=(120, 160, 210), width=1)

        # linha de varredura do painel
        sy = (t * H * 1.0) % H
        d.line([0, sy, W, sy], fill=(0, 255, 190), width=1)

        frames.append(glow(img, 5, 0.42))
    return frames


def scene_matrix_rain():
    font = mono_font(16)
    glyphs = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃ0123456789ABCDEFXYZ#$%&@'
    cell_w, cell_h = 14, 18
    cols = W // cell_w
    rows = H // cell_h + 2
    rng = random.Random(4242)
    # cada coluna cai um numero inteiro de celulas no loop -> emenda perfeita
    col_speed = [rng.choice([1, 2, 2, 3, 4]) * rows for _ in range(cols)]
    col_start = [rng.uniform(0, rows) for _ in range(cols)]
    col_len = [rng.randint(6, 16) for _ in range(cols)]
    col_glyphs = [[rng.choice(glyphs) for _ in range(rows + 20)] for _ in range(cols)]
    churn = [rng.randint(1, 3) for _ in range(cols)]

    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        img = Image.new('RGB', (W, H), (0, 6, 2))
        d = ImageDraw.Draw(img)
        for c in range(cols):
            head = (col_start[c] + t * col_speed[c]) % (rows + col_len[c])
            for k in range(col_len[c]):
                r = head - k
                if r < 0 or r >= rows:
                    continue
                y = int(r) * cell_h
                x = c * cell_w
                gi = (int(r) + int(t * churn[c] * FRAMES) // 4) % len(col_glyphs[c])
                ch = col_glyphs[c][gi]
                if k == 0:
                    col = (200, 255, 210)
                else:
                    f = 1 - k / col_len[c]
                    col = (0, int(60 + 195 * f), int(30 + 60 * f))
                d.text((x, y), ch, font=font, fill=col)
        frames.append(glow(img, 3, 0.30))
    return frames


def scene_lofi_rain():
    rng = random.Random(5150)
    bokeh = [(rng.uniform(0.06, 0.94), rng.uniform(0.10, 0.62), rng.uniform(3, 9),
              rng.choice([(255, 170, 90), (120, 190, 255), (255, 110, 140), (150, 255, 200)]),
              rng.random()) for _ in range(46)]
    drops = [(rng.random(), rng.random(), rng.uniform(0.6, 1.4), rng.uniform(8, 22))
             for _ in range(190)]
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        rgb = vgrad((0.03, 0.04, 0.09), (0.10, 0.07, 0.09))
        img = to_img(rgb)
        d = ImageDraw.Draw(img)

        # luzes desfocadas da cidade la fora
        for (bx, by, br, col, ph) in bokeh:
            pulse = 0.55 + 0.45 * math.sin(TAU * (t * 1 + ph))
            c = tuple(int(v * pulse * 0.75) for v in col)
            x, y = bx * W, by * H
            d.ellipse([x - br, y - br, x + br, y + br], fill=c)
        img = img.filter(ImageFilter.GaussianBlur(5))
        d = ImageDraw.Draw(img)

        # chuva escorrendo no vidro
        for (dx, dy, sp, ln) in drops:
            y = ((dy + t * sp) % 1.0) * H
            x = dx * W
            d.line([x, y, x - 2, y + ln], fill=(150, 175, 205), width=1)

        # moldura da janela
        d.rectangle([0, 0, W - 1, H - 1], outline=(28, 22, 26), width=14)
        d.line([W / 2, 14, W / 2, H - 14], fill=(28, 22, 26), width=10)
        d.line([14, H * 0.5, W - 14, H * 0.5], fill=(28, 22, 26), width=10)

        # luminaria pulsando no canto
        lamp = 0.6 + 0.4 * math.sin(TAU * t)
        overlay = Image.new('RGB', (W, H), (0, 0, 0))
        od = ImageDraw.Draw(overlay)
        od.ellipse([W - 150, H - 130, W + 40, H + 60],
                   fill=(int(90 * lamp), int(60 * lamp), int(25 * lamp)))
        overlay = overlay.filter(ImageFilter.GaussianBlur(30))
        img = Image.fromarray(
            np.clip(np.asarray(img, np.int16) + np.asarray(overlay, np.int16), 0, 255).astype(np.uint8),
            'RGB')
        frames.append(img)
    return frames


def scene_reactor_core():
    font = mono_font(11)
    frames = []
    cx, cy = W / 2, H / 2
    for i in range(FRAMES):
        t = i / FRAMES
        img = Image.new('RGB', (W, H), (2, 6, 12))
        d = ImageDraw.Draw(img)

        # aneis com arcos girando
        for k, (r, span, speed, col, wdt) in enumerate([
            (128, 70, 1, (0, 200, 255), 3),
            (104, 120, -1, (0, 255, 190), 2),
            (82, 45, 2, (120, 90, 255), 4),
            (62, 200, -2, (0, 150, 255), 2),
        ]):
            base = 360 * t * speed
            for seg in range(3):
                a0 = base + seg * 120
                d.arc([cx - r, cy - r, cx + r, cy + r], a0, a0 + span, fill=col, width=wdt)

        # ticks
        for a in range(48):
            ang = math.radians(a * 7.5 + 360 * t * 0.5)
            r0, r1 = 140, 150 if a % 4 == 0 else 145
            d.line([cx + math.cos(ang) * r0, cy + math.sin(ang) * r0,
                    cx + math.cos(ang) * r1, cy + math.sin(ang) * r1],
                   fill=(0, 160, 200), width=1)

        # nucleo pulsante
        pulse = 0.5 + 0.5 * math.sin(TAU * t * 2)
        cr = 26 + 10 * pulse
        d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr],
                  fill=(int(60 + 150 * pulse), int(200 + 55 * pulse), 255))

        # leitura hexadecimal correndo nas bordas
        for row in range(6):
            val = ''.join(f'{(i * 37 + row * 91 + k * 13) % 256:02X} ' for k in range(8))
            d.text((10, 12 + row * 14), val, font=font, fill=(0, 110, 140))
            d.text((W - 150, 12 + row * 14), val[::-1], font=font, fill=(0, 110, 140))

        frames.append(glow(img, 8, 0.5))
    return frames


def scene_circuit_pulse():
    rng = random.Random(808)
    traces = []
    for _ in range(26):
        x = rng.randrange(20, W - 20, 10)
        y = rng.randrange(20, H - 20, 10)
        pts = [(x, y)]
        for _ in range(rng.randint(2, 4)):
            if rng.random() < 0.5:
                x = max(10, min(W - 10, x + rng.choice([-1, 1]) * rng.randrange(40, 130, 10)))
            else:
                y = max(10, min(H - 10, y + rng.choice([-1, 1]) * rng.randrange(30, 100, 10)))
            pts.append((x, y))
        traces.append((pts, rng.random(), rng.choice([1, 1, 2])))

    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        img = Image.new('RGB', (W, H), (2, 10, 8))
        d = ImageDraw.Draw(img)

        for (pts, phase, speed) in traces:
            d.line(pts, fill=(0, 70, 55), width=2, joint='curve')
            for (px, py) in pts:
                d.ellipse([px - 3, py - 3, px + 3, py + 3], outline=(0, 110, 85), width=1)

        # pulsos percorrendo cada trilha
        for (pts, phase, speed) in traces:
            segs = []
            total = 0.0
            for a, b in zip(pts, pts[1:]):
                ln = math.dist(a, b)
                segs.append((a, b, ln))
                total += ln
            if total <= 0:
                continue
            p = ((phase + t * speed) % 1.0) * total
            acc = 0.0
            for (a, b, ln) in segs:
                if acc + ln >= p:
                    f = (p - acc) / ln
                    px = a[0] + (b[0] - a[0]) * f
                    py = a[1] + (b[1] - a[1]) * f
                    d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=(120, 255, 190))
                    break
                acc += ln

        frames.append(glow(img, 6, 0.45))
    return frames


def scene_hologram_globe():
    font = mono_font(11)
    cx, cy, R = W / 2, H / 2 + 4, 108
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        img = Image.new('RGB', (W, H), (2, 5, 14))
        d = ImageDraw.Draw(img)
        spin = TAU * t

        # paralelos
        for k in range(-4, 5):
            lat = k * (math.pi / 10)
            r = R * math.cos(lat)
            yy = cy - R * math.sin(lat)
            d.ellipse([cx - r, yy - r * 0.28, cx + r, yy + r * 0.28],
                      outline=(0, 130, 190), width=1)
        # meridianos girando
        for k in range(12):
            ang = spin + k * (math.pi / 6)
            w = abs(math.cos(ang))
            if w < 0.02:
                continue
            col = (0, int(120 + 135 * w), int(180 + 75 * w))
            d.ellipse([cx - R * w, cy - R, cx + R * w, cy + R], outline=col, width=1)

        d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(0, 200, 255), width=2)

        # varredura horizontal do holograma
        sy = cy - R + ((t * 2) % 1.0) * (2 * R)
        d.line([cx - R, sy, cx + R, sy], fill=(120, 240, 255), width=2)

        # HUD de canto
        d.text((12, 12), 'TURZX // ORBITAL LINK', font=font, fill=(0, 190, 230))
        d.text((12, H - 26), f'SYNC {int(t * 100):02d}%  480x320  IPS', font=font, fill=(0, 150, 190))
        d.rectangle([12, H - 40, 12 + 180, H - 34], outline=(0, 120, 160))
        d.rectangle([13, H - 39, 13 + int(178 * t), H - 35], fill=(0, 200, 240))

        frames.append(glow(img, 7, 0.5))
    return frames


def scene_vhs_glitch():
    rng = random.Random(1984)
    bars = [(rng.random(), rng.uniform(0.01, 0.06), rng.uniform(-26, 26)) for _ in range(9)]
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        # base: barras de cor estilo test pattern com deriva
        rgb = np.zeros((H, W, 3), dtype=np.float32)
        palette = [(1, 1, 1), (0.95, 0.9, 0.2), (0.2, 0.9, 0.95), (0.2, 0.85, 0.3),
                   (0.9, 0.25, 0.85), (0.9, 0.2, 0.25), (0.2, 0.25, 0.85), (0.08, 0.08, 0.1)]
        shift = (t * len(palette)) % len(palette)
        for c in range(len(palette)):
            x0 = int(W * c / len(palette))
            x1 = int(W * (c + 1) / len(palette))
            col = palette[int((c + shift)) % len(palette)]
            rgb[:, x0:x1] = np.array(col, dtype=np.float32)
        rgb *= (0.35 + 0.4 * V)[:, :, None]

        # deslocamento horizontal de barras (tracking error)
        for (by, bh, amt) in bars:
            y0 = int(((by + t * 0.8) % 1.0) * H)
            y1 = min(H, y0 + max(2, int(bh * H)))
            rgb[y0:y1] = np.roll(rgb[y0:y1], int(amt * (0.5 + math.sin(TAU * t))), axis=1)

        # separacao RGB
        rgb[:, :, 0] = np.roll(rgb[:, :, 0], 3, axis=1)
        rgb[:, :, 2] = np.roll(rgb[:, :, 2], -3, axis=1)

        # ruido + scanlines
        noise = np.asarray([[rng.random() for _ in range(8)]], dtype=np.float32)
        rgb += (np.resize(noise, (H, W))[:, :, None] - 0.5) * 0.12
        rgb *= (0.78 + 0.22 * ((YY % 3) != 0))[:, :, None]

        frames.append(to_img(np.clip(rgb, 0, 1)))
    return frames


def scene_fireplace():
    rng = random.Random(66)
    embers = [(rng.random(), rng.random(), rng.uniform(0.5, 1.5), rng.uniform(1, 3))
              for _ in range(60)]
    frames = []
    for i in range(FRAMES):
        t = i / FRAMES
        # campo de chama: mais quente embaixo, ondulando
        flame = np.zeros((H, W), dtype=np.float32)
        for k, (fx, sp, amp) in enumerate([(3, 1, 1.0), (5, -2, 0.5), (9, 3, 0.28)]):
            flame += amp * np.sin(TAU * (U * fx + sp * t + k * 0.2))
        flame = flame / 1.78
        height = 0.30 + 0.16 * flame + 0.05 * math.sin(TAU * t * 2)
        body = np.clip((V - (1 - height)) / np.maximum(height, 1e-3), 0, 1)
        body = body ** 0.65
        rgb = np.stack([
            body * 1.15,
            body ** 1.9 * 0.75,
            body ** 4.5 * 0.35,
        ], axis=-1)
        rgb += np.stack([np.full_like(V, 0.05), np.full_like(V, 0.012), np.full_like(V, 0.02)], axis=-1)
        img = to_img(np.clip(rgb, 0, 1))
        d = ImageDraw.Draw(img)
        for (ex, ey, sp, sz) in embers:
            y = (1 - ((ey + t * sp) % 1.0)) * H
            x = (ex * W + 18 * math.sin(TAU * (t * sp + ex))) % W
            fade = max(0.0, y / H)
            c = (255, int(150 * fade + 60), int(40 * fade))
            d.ellipse([x - sz, y - sz, x + sz, y + sz], fill=c)
        frames.append(glow(img, 9, 0.4))
    return frames


# ----------------------------------------------------------------------------

SCENES = [
    ('cyber-city', scene_cyber_city),
    ('matrix-rain', scene_matrix_rain),
    ('synthwave-grid', scene_synthwave_grid),
    ('neon-tunnel', scene_neon_tunnel),
    ('lofi-rain', scene_lofi_rain),
    ('aurora-borealis', scene_aurora_borealis),
    ('deep-space', scene_deep_space),
    ('ocean-waves', scene_ocean_waves),
    ('reactor-core', scene_reactor_core),
    ('circuit-pulse', scene_circuit_pulse),
    ('hologram-globe', scene_hologram_globe),
    ('vhs-glitch', scene_vhs_glitch),
    ('fireplace', scene_fireplace),
]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f'Gerando {len(SCENES)} GIFs {W}x{H} em {OUT_DIR}')
    total = 0
    for name, fn in SCENES:
        frames = fn()
        path = save_gif(name, frames)
        total += os.path.getsize(path)
    print(f'Pacote completo: {total / 1024 / 1024:.2f} MB')


if __name__ == '__main__':
    main()
