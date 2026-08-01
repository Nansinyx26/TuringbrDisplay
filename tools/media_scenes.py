"""
Cenas procedurais 480x320 da Telinha Turzx 3.5" IPS.

Cada cena devolve uma lista de frames PIL prontos para virar GIF, MP4 e JPEG.
Todas sao loops perfeitos: as animacoes usam apenas harmonicas inteiras de
t em [0,1), entao o ultimo frame encosta exatamente no primeiro.

Nada aqui baixa nada da internet — o pacote inteiro e gerado localmente,
porque as CDNs de GIF (Giphy/Mixkit) bloqueiam hotlink.

Este modulo so define as cenas; quem grava os arquivos e
tools/generate_media_pack.py.
"""

import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 480, 320
TAU = math.pi * 2

YY, XX = np.mgrid[0:H, 0:W]
U = XX / W
V = YY / H

# Quantos frames cada cena renderiza (1 volta completa do loop).
FRAMES = 48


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


def hexc(value):
    """'#00f0ff' -> (0.0, 0.94, 1.0)"""
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def rgb255(col):
    return tuple(int(max(0, min(1, c)) * 255) for c in col)


def frange(count):
    """t normalizado de cada frame"""
    return [i / count for i in range(count)]


# ----------------------------------------------------------------------------
# familia: plasma (campo senoidal colorido)
# ----------------------------------------------------------------------------

def plasma(c_a, c_b, c_c, warp=1.0):
    a, b, c = hexc(c_a), hexc(c_b), hexc(c_c)

    def render():
        frames = []
        for t in frange(FRAMES):
            d = np.sqrt((U - 0.5) ** 2 + (V - 0.5) ** 2)
            f = (np.sin(TAU * (3 * U * warp + t))
                 + np.sin(TAU * (2 * V - t))
                 + np.sin(TAU * (2 * U + 2 * V + t))
                 + np.sin(TAU * (4 * d - t))) / 4.0
            w0 = 0.5 + 0.5 * np.sin(TAU * f)
            w1 = 0.5 + 0.5 * np.sin(TAU * (f + 0.33))
            w2 = 0.5 + 0.5 * np.sin(TAU * (f + 0.66))
            rgb = (w0[:, :, None] * np.array(a, np.float32)
                   + w1[:, :, None] * np.array(b, np.float32)
                   + w2[:, :, None] * np.array(c, np.float32)) / 1.6
            frames.append(to_img(np.clip(rgb, 0, 1) ** 1.05))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: aurora sobre ceu estrelado
# ----------------------------------------------------------------------------

def aurora(bands, seed=7):
    cols = [hexc(c) for c in bands]

    def render():
        rng = random.Random(seed)
        stars = [(rng.random(), rng.random() * 0.7, rng.random()) for _ in range(220)]
        frames = []
        for t in frange(FRAMES):
            rgb = vgrad((0.01, 0.02, 0.09), (0.02, 0.06, 0.14)).copy()
            img = to_img(rgb)
            d = ImageDraw.Draw(img)
            for sx, sy, ph in stars:
                tw = 0.45 + 0.55 * (0.5 + 0.5 * math.sin(TAU * (t * 2 + ph)))
                c = int(200 * tw)
                d.point((sx * W, sy * H), fill=(c, c, min(255, c + 40)))
            rgb = np.asarray(img, dtype=np.float32) / 255.0

            for k, col in enumerate(cols):
                base = 0.34 + 0.09 * k
                amp = 0.10 - 0.02 * k
                center = base + amp * np.sin(TAU * ((k + 1) * U + t + k * 0.27))
                band = np.exp(-(((V - center) / (0.085 - 0.012 * k)) ** 2))
                band = band * (0.65 + 0.35 * np.sin(TAU * (U * 18 + t * (k + 1))))
                rgb += band[:, :, None] * np.array(col, np.float32) * 0.9

            frames.append(glow(to_img(np.clip(rgb, 0, 1)), 7, 0.35))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: campo de estrelas / espaco
# ----------------------------------------------------------------------------

def starfield(mode='nebula', accent='#7c3aed', seed=21):
    acc = hexc(accent)

    def render():
        rng = random.Random(seed)
        stars = [(rng.random(), rng.random(), rng.uniform(0.3, 1.0), rng.random()) for _ in range(340)]
        frames = []
        for t in frange(FRAMES):
            if mode == 'nebula':
                n = (np.sin(TAU * (U + 0.15 * np.sin(TAU * (V * 2 + t))))
                     + np.sin(TAU * (V * 2 - t))
                     + np.sin(TAU * (U * 3 + V + t))) / 3.0
                n = (n + 1) / 2
                rgb = np.stack([
                    0.04 + acc[0] * 0.55 * n ** 2,
                    0.02 + acc[1] * 0.45 * n ** 3,
                    0.08 + acc[2] * 0.60 * n ** 2,
                ], axis=-1)
            elif mode == 'spiral':
                dx, dy = (U - 0.5) * 1.5, (V - 0.5)
                r = np.sqrt(dx ** 2 + dy ** 2) + 1e-4
                ang = np.arctan2(dy, dx)
                arms = 0.5 + 0.5 * np.sin(2 * ang + 14 * r - TAU * t)
                core = np.exp(-(r / 0.16) ** 2)
                v = np.clip(arms * np.exp(-(r / 0.5) ** 2) + core, 0, 1)
                rgb = np.stack([v * acc[0] + core, v * acc[1] * 0.8 + core * 0.9, v * acc[2] + core], axis=-1)
            else:  # warp
                rgb = np.zeros((H, W, 3), np.float32) + 0.012
            img = to_img(np.clip(rgb, 0, 1))
            d = ImageDraw.Draw(img)

            if mode == 'warp':
                cx, cy = W / 2, H / 2
                for sx, sy, sp, ph in stars:
                    ang = sx * TAU
                    p = ((sy + t * (0.4 + sp)) % 1.0) ** 2.4
                    r0 = p * 340
                    r1 = r0 + 12 + 60 * p * sp
                    c = int(90 + 165 * p)
                    d.line([cx + math.cos(ang) * r0, cy + math.sin(ang) * r0 * 0.75,
                            cx + math.cos(ang) * r1, cy + math.sin(ang) * r1 * 0.75],
                           fill=(c, c, min(255, c + 50)), width=1 + int(p * 2))
            else:
                for sx, sy, sp, ph in stars:
                    x = ((sx + t * sp * 0.25) % 1.0) * W
                    y = sy * H
                    tw = 0.5 + 0.5 * math.sin(TAU * (t * 3 + ph))
                    c = int(120 + 135 * sp * tw)
                    r = 1.4 if sp > 0.85 else 0.7
                    d.ellipse([x - r, y - r, x + r, y + r], fill=(c, c, 255))

            if mode == 'meteor':
                for k in range(9):
                    p = ((t * (1 + k % 3) + k / 9) % 1.0)
                    x = -60 + p * (W + 160)
                    y = -40 + p * (H + 120) * 0.7 + k * 26
                    ln = 46 + 20 * (k % 3)
                    for s in range(6):
                        f = s / 6
                        c = int(255 * (1 - f))
                        d.line([x - ln * f, y - ln * f * 0.62, x - ln * (f + 0.17), y - ln * (f + 0.17) * 0.62],
                               fill=(c, c, 255), width=2)
            frames.append(glow(img, 4, 0.28))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: oceano
# ----------------------------------------------------------------------------

def ocean(sky_top, sky_bottom, sea_top, sea_bottom, sun, spec, horizon=0.42):
    st, sb = hexc(sky_top), hexc(sky_bottom)
    et, eb = hexc(sea_top), hexc(sea_bottom)
    sun_c, spec_c = hexc(sun), hexc(spec)

    def render():
        frames = []
        for t in frange(FRAMES):
            sky = vgrad(st, sb)
            sea = vgrad(et, eb)
            rgb = np.where((V < horizon)[:, :, None], sky, sea).astype(np.float32)
            img = to_img(rgb)
            d = ImageDraw.Draw(img)
            cy = horizon * H - 26
            d.ellipse([W / 2 - 46, cy - 46, W / 2 + 46, cy + 46], fill=rgb255(sun_c))
            rgb = np.asarray(img, dtype=np.float32) / 255.0

            below = V > horizon
            depth = np.clip((V - horizon) / (1 - horizon), 0, 1)
            w = np.zeros_like(V)
            for k, (fx, sp, amp) in enumerate([(6, 1, 1.0), (11, -2, 0.6), (17, 3, 0.35)]):
                w += amp * np.sin(TAU * (U * fx + V * (8 + 6 * k) + sp * t))
            w = w / 1.95
            shine = np.clip(w, 0, 1) ** 3 * (1 - depth * 0.75)
            rgb += (shine * below)[:, :, None] * np.array(spec_c, np.float32)
            col = np.exp(-(((U - 0.5) / 0.085) ** 2))
            rgb += (col * below * (0.35 + 0.4 * np.abs(w)) * (1 - depth * 0.6))[:, :, None] \
                * np.array(sun_c, np.float32)
            frames.append(to_img(np.clip(rgb, 0, 1)))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: tunel (aneis fugindo em perspectiva)
# ----------------------------------------------------------------------------

def tunnel(shape='ellipse', pal=('#00f0ff', '#7c3aed'), rings=14, spokes=12):
    ca, cb = hexc(pal[0]), hexc(pal[1])

    def render():
        frames = []
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), (4, 2, 12))
            d = ImageDraw.Draw(img)
            cx = W / 2 + 26 * math.sin(TAU * t)
            cy = H / 2 + 14 * math.sin(TAU * t * 2)
            for k in range(rings, 0, -1):
                p = ((k / rings) + t) % 1.0
                scale = 0.035 * math.exp(4.2 * p)
                rx, ry = W * scale, H * scale
                mix = 0.5 + 0.5 * math.sin(TAU * p)
                col = rgb255(tuple(ca[i] * mix + cb[i] * (1 - mix) for i in range(3)))
                width = max(1, int(2 + 7 * p))
                if shape == 'ellipse':
                    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=col, width=width)
                elif shape == 'rect':
                    d.rectangle([cx - rx, cy - ry, cx + rx, cy + ry], outline=col, width=width)
                else:  # hexagono
                    pts = [(cx + rx * math.cos(TAU * a / 6 + TAU * t * 0.2),
                            cy + ry * math.sin(TAU * a / 6 + TAU * t * 0.2)) for a in range(6)]
                    d.polygon(pts, outline=col)
            for a in range(spokes):
                ang = TAU * (a / spokes + t * 0.08)
                d.line([cx, cy, cx + math.cos(ang) * W, cy + math.sin(ang) * W],
                       fill=rgb255(tuple(c * 0.22 for c in cb)), width=1)
            frames.append(glow(img, 9, 0.55))
        return frames
    return render


def vortex(pal=('#a855f7', '#38bdf8'), arms=5):
    ca, cb = hexc(pal[0]), hexc(pal[1])

    def render():
        dx, dy = (U - 0.5) * (W / H), (V - 0.5)
        r = np.sqrt(dx ** 2 + dy ** 2)
        ang = np.arctan2(dy, dx)
        frames = []
        for t in frange(FRAMES):
            f = 0.5 + 0.5 * np.sin(arms * ang + 26 * r - TAU * t * 2)
            fade = np.exp(-(r / 0.62) ** 2)
            v = (f ** 2) * fade
            rgb = np.stack([
                v * ca[0] + fade * cb[0] * 0.25,
                v * ca[1] + fade * cb[1] * 0.25,
                v * ca[2] + fade * cb[2] * 0.25,
            ], axis=-1)
            frames.append(glow(to_img(np.clip(rgb, 0, 1)), 6, 0.4))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: synthwave / outrun
# ----------------------------------------------------------------------------

def synthwave(sky=('#290352', '#8c0d6b'), grid='#d228be', sun=('#ff5a3d', '#ffd21e'), mountains=False):
    s0, s1 = hexc(sky[0]), hexc(sky[1])
    gcol = rgb255(hexc(grid))
    sun_a, sun_b = hexc(sun[0]), hexc(sun[1])

    def render():
        horizon = int(H * 0.52)
        frames = []
        for t in frange(FRAMES):
            rgb = vgrad(s0, s1)
            rgb[horizon:] = 0
            img = to_img(rgb)
            d = ImageDraw.Draw(img)

            sun_r = 82
            scx, scy = W / 2, horizon - 12
            for y in range(int(scy - sun_r), int(scy + sun_r)):
                if y > horizon:
                    break
                band = ((y - int(scy - sun_r)) // 7) % 2
                if y > scy - sun_r * 0.15 and band == 1:
                    continue
                half = math.sqrt(max(0.0, sun_r ** 2 - (y - scy) ** 2))
                mix = (y - (scy - sun_r)) / (2 * sun_r)
                col = rgb255(tuple(sun_b[i] * (1 - mix) + sun_a[i] * mix for i in range(3)))
                d.line([scx - half, y, scx + half, y], fill=col)

            if mountains:
                rng = random.Random(11)
                peaks = [(x, horizon - rng.randint(18, 62)) for x in range(-20, W + 40, 40)]
                pts = [(-20, horizon)] + peaks + [(W + 20, horizon)]
                d.polygon(pts, fill=(14, 3, 30), outline=gcol)

            d.rectangle([0, horizon, W, H], fill=(8, 2, 22))
            for k in range(-14, 15):
                d.line([W / 2 + k * 9, horizon, W / 2 + k * 90, H], fill=gcol, width=1)
            rows = 12
            for k in range(rows):
                p = ((k / rows) + t) % 1.0
                y = horizon + (H - horizon) * (p ** 2.1)
                bright = int(90 + 165 * p)
                d.line([0, y, W, y], fill=(bright, 30, min(255, bright + 40)), width=1 + int(p * 2))
            d.line([0, horizon, W, horizon], fill=(255, 120, 220), width=2)
            frames.append(glow(img, 6, 0.4))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: cidade
# ----------------------------------------------------------------------------

def city(sky=('#080320', '#6b0d57'), neon=('#00ff8c', '#ff3ca0'), rain=True, seed=1337):
    s0, s1 = hexc(sky[0]), hexc(sky[1])
    n0, n1 = rgb255(hexc(neon[0])), rgb255(hexc(neon[1]))

    def render():
        rng = random.Random(seed)
        layers = []
        for depth, (hmin, hmax, col) in enumerate([
            (0.28, 0.55, (18, 10, 42)),
            (0.38, 0.70, (11, 6, 30)),
            (0.50, 0.86, (5, 3, 18)),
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

        frames = []
        for t in frange(FRAMES):
            img = to_img(vgrad(s0, s1))
            d = ImageDraw.Draw(img)
            for col, blds, depth in layers:
                for (x, bw, bh, windows) in blds:
                    top = H - bh
                    d.rectangle([x, top, x + bw, H], fill=col)
                    for (wx, wy, period, phase) in windows:
                        if math.sin(TAU * (t * period + phase)) <= -0.15:
                            continue
                        px = x + 6 + wx * 12
                        py = top + 8 + wy * 14
                        if px + 5 > x + bw - 3 or py + 7 > H:
                            continue
                        tint = n0 if (wx + wy) % 3 else n1
                        fade = 0.35 + 0.65 * depth / 2
                        d.rectangle([px, py, px + 5, py + 7], fill=tuple(int(c * fade) for c in tint))
            if rain:
                rr = random.Random(99)
                for _ in range(150):
                    rx, ry = rr.random(), rr.random()
                    y = ((ry + t * 3) % 1.0) * H
                    x = (rx * W - y * 0.18) % W
                    d.line([x, y, x - 4, y + 13], fill=(120, 160, 210), width=1)
            sy = (t * H) % H
            d.line([0, sy, W, sy], fill=n0, width=1)
            frames.append(glow(img, 5, 0.42))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: chuva de codigo
# ----------------------------------------------------------------------------

def coderain(head='#c8ffd2', trail='#00ff41', bg=(0, 6, 2),
             glyphs='ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃ0123456789ABCDEFXYZ#$%&@', seed=4242):
    hc, tc = rgb255(hexc(head)), hexc(trail)

    def render():
        font = mono_font(16)
        cell_w, cell_h = 14, 18
        cols = W // cell_w
        rows = H // cell_h + 2
        rng = random.Random(seed)
        col_speed = [rng.choice([1, 2, 2, 3, 4]) * rows for _ in range(cols)]
        col_start = [rng.uniform(0, rows) for _ in range(cols)]
        col_len = [rng.randint(6, 16) for _ in range(cols)]
        col_glyphs = [[rng.choice(glyphs) for _ in range(rows + 20)] for _ in range(cols)]
        churn = [rng.randint(1, 3) for _ in range(cols)]

        frames = []
        for idx, t in enumerate(frange(FRAMES)):
            img = Image.new('RGB', (W, H), bg)
            d = ImageDraw.Draw(img)
            for c in range(cols):
                head_pos = (col_start[c] + t * col_speed[c]) % (rows + col_len[c])
                for k in range(col_len[c]):
                    r = head_pos - k
                    if r < 0 or r >= rows:
                        continue
                    gi = (int(r) + (idx * churn[c]) // 4) % len(col_glyphs[c])
                    ch = col_glyphs[c][gi]
                    if k == 0:
                        col = hc
                    else:
                        f = 1 - k / col_len[c]
                        col = rgb255(tuple(tc[i] * (0.25 + 0.75 * f) for i in range(3)))
                    d.text((c * cell_w, int(r) * cell_h), ch, font=font, fill=col)
            frames.append(glow(img, 3, 0.30))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: janela com chuva / neve / petalas
# ----------------------------------------------------------------------------

def rainwindow(bokeh_cols=('#ffaa5a', '#78beff', '#ff6e8c', '#96ffc8'), lamp='#5a3c18', seed=5150):
    cols = [rgb255(hexc(c)) for c in bokeh_cols]
    lamp_c = hexc(lamp)

    def render():
        rng = random.Random(seed)
        bokeh = [(rng.uniform(0.06, 0.94), rng.uniform(0.10, 0.62), rng.uniform(3, 9),
                  rng.choice(cols), rng.random()) for _ in range(46)]
        drops = [(rng.random(), rng.random(), rng.uniform(0.6, 1.4), rng.uniform(8, 22))
                 for _ in range(190)]
        frames = []
        for t in frange(FRAMES):
            img = to_img(vgrad((0.03, 0.04, 0.09), (0.10, 0.07, 0.09)))
            d = ImageDraw.Draw(img)
            for (bx, by, br, col, ph) in bokeh:
                pulse = 0.55 + 0.45 * math.sin(TAU * (t + ph))
                c = tuple(int(v * pulse * 0.75) for v in col)
                x, y = bx * W, by * H
                d.ellipse([x - br, y - br, x + br, y + br], fill=c)
            img = img.filter(ImageFilter.GaussianBlur(5))
            d = ImageDraw.Draw(img)
            for (dx, dy, sp, ln) in drops:
                y = ((dy + t * sp) % 1.0) * H
                d.line([dx * W, y, dx * W - 2, y + ln], fill=(150, 175, 205), width=1)
            d.rectangle([0, 0, W - 1, H - 1], outline=(28, 22, 26), width=14)
            d.line([W / 2, 14, W / 2, H - 14], fill=(28, 22, 26), width=10)
            d.line([14, H * 0.5, W - 14, H * 0.5], fill=(28, 22, 26), width=10)

            pulse = 0.6 + 0.4 * math.sin(TAU * t)
            overlay = Image.new('RGB', (W, H), (0, 0, 0))
            od = ImageDraw.Draw(overlay)
            od.ellipse([W - 150, H - 130, W + 40, H + 60],
                       fill=rgb255(tuple(c * pulse for c in lamp_c)))
            overlay = overlay.filter(ImageFilter.GaussianBlur(30))
            img = Image.fromarray(np.clip(np.asarray(img, np.int16) + np.asarray(overlay, np.int16),
                                          0, 255).astype(np.uint8), 'RGB')
            frames.append(img)
        return frames
    return render


def falling(kind='snow', bg=('#050912', '#0d1626'), tint='#e8f4ff', count=180, seed=77):
    b0, b1 = hexc(bg[0]), hexc(bg[1])
    tc = hexc(tint)

    def render():
        rng = random.Random(seed)
        flakes = [(rng.random(), rng.random(), rng.uniform(0.4, 1.2), rng.uniform(1.2, 3.4), rng.random())
                  for _ in range(count)]
        frames = []
        for t in frange(FRAMES):
            img = to_img(vgrad(b0, b1))
            d = ImageDraw.Draw(img)
            for (fx, fy, sp, sz, ph) in flakes:
                y = ((fy + t * sp) % 1.0) * H
                x = (fx * W + 26 * math.sin(TAU * (t + ph))) % W
                shade = 0.5 + 0.5 * math.sin(TAU * (t * 2 + ph))
                col = rgb255(tuple(c * (0.55 + 0.45 * shade) for c in tc))
                if kind == 'petal':
                    d.ellipse([x - sz * 1.6, y - sz, x + sz * 1.6, y + sz], fill=col)
                else:
                    d.ellipse([x - sz, y - sz, x + sz, y + sz], fill=col)
            frames.append(glow(img, 4, 0.22))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: reator / aneis tecnicos
# ----------------------------------------------------------------------------

def reactor(rings=('#00c8ff', '#00ffbe', '#785aff', '#0096ff'), core='#7ad2ff', hexdump=True):
    cols = [rgb255(hexc(c)) for c in rings]
    core_c = hexc(core)

    def render():
        font = mono_font(11)
        cx, cy = W / 2, H / 2
        frames = []
        for idx, t in enumerate(frange(FRAMES)):
            img = Image.new('RGB', (W, H), (2, 6, 12))
            d = ImageDraw.Draw(img)
            for k, (r, span, speed, wdt) in enumerate([
                (128, 70, 1, 3), (104, 120, -1, 2), (82, 45, 2, 4), (62, 200, -2, 2),
            ]):
                base = 360 * t * speed
                for seg in range(3):
                    a0 = base + seg * 120
                    d.arc([cx - r, cy - r, cx + r, cy + r], a0, a0 + span,
                          fill=cols[k % len(cols)], width=wdt)
            for a in range(48):
                ang = math.radians(a * 7.5 + 360 * t * 0.5)
                r0, r1 = 140, 150 if a % 4 == 0 else 145
                d.line([cx + math.cos(ang) * r0, cy + math.sin(ang) * r0,
                        cx + math.cos(ang) * r1, cy + math.sin(ang) * r1],
                       fill=cols[0], width=1)
            pulse = 0.5 + 0.5 * math.sin(TAU * t * 2)
            cr = 26 + 10 * pulse
            d.ellipse([cx - cr, cy - cr, cx + cr, cy + cr],
                      fill=rgb255(tuple(0.4 + 0.6 * pulse * c for c in core_c)))
            if hexdump:
                for row in range(6):
                    val = ''.join(f'{(idx * 37 + row * 91 + k * 13) % 256:02X} ' for k in range(8))
                    d.text((10, 12 + row * 14), val, font=font, fill=(0, 110, 140))
                    d.text((W - 150, 12 + row * 14), val[::-1], font=font, fill=(0, 110, 140))
            frames.append(glow(img, 8, 0.5))
        return frames
    return render


def radar(mode='sweep', accent='#00ff8c', bg=(0, 10, 6), seed=31):
    acc = hexc(accent)

    def render():
        rng = random.Random(seed)
        blips = [(rng.uniform(0.12, 0.95), rng.random() * TAU) for _ in range(9)]
        cx, cy, R = W / 2, H / 2, H * 0.42
        frames = []
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), bg)
            d = ImageDraw.Draw(img)
            for k in range(1, 5):
                r = R * k / 4
                d.ellipse([cx - r, cy - r, cx + r, cy + r],
                          outline=rgb255(tuple(c * 0.35 for c in acc)), width=1)
            d.line([cx - R, cy, cx + R, cy], fill=rgb255(tuple(c * 0.3 for c in acc)))
            d.line([cx, cy - R, cx, cy + R], fill=rgb255(tuple(c * 0.3 for c in acc)))

            if mode == 'sweep':
                ang = TAU * t
                for s in range(28):
                    a = ang - s * 0.045
                    fade = 1 - s / 28
                    d.line([cx, cy, cx + math.cos(a) * R, cy + math.sin(a) * R],
                           fill=rgb255(tuple(c * fade for c in acc)), width=2)
                for (br, ba) in blips:
                    diff = (ang - ba) % TAU
                    vis = max(0.0, 1 - diff / 1.4)
                    if vis <= 0:
                        continue
                    x, y = cx + math.cos(ba) * R * br, cy + math.sin(ba) * R * br
                    d.ellipse([x - 4, y - 4, x + 4, y + 4],
                              fill=rgb255(tuple(c * vis for c in acc)))
            else:  # sonar ping
                for k in range(4):
                    p = ((t + k / 4) % 1.0)
                    r = R * p
                    fade = 1 - p
                    d.ellipse([cx - r, cy - r, cx + r, cy + r],
                              outline=rgb255(tuple(c * fade for c in acc)), width=2)
                for (br, ba) in blips:
                    x, y = cx + math.cos(ba) * R * br, cy + math.sin(ba) * R * br
                    tw = 0.4 + 0.6 * math.sin(TAU * (t * 2 + br))
                    d.ellipse([x - 3, y - 3, x + 3, y + 3],
                              fill=rgb255(tuple(c * max(0.0, tw) for c in acc)))
            frames.append(glow(img, 7, 0.45))
        return frames
    return render


def scope(mode='wave', accent='#00f0ff', grid='#0d3a44', seed=5):
    acc = hexc(accent)
    gcol = rgb255(hexc(grid))

    def render():
        rng = random.Random(seed)
        bars = [rng.uniform(0.2, 1.0) for _ in range(40)]
        frames = []
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), (2, 8, 10))
            d = ImageDraw.Draw(img)
            for gx in range(0, W, 40):
                d.line([gx, 0, gx, H], fill=gcol)
            for gy in range(0, H, 40):
                d.line([0, gy, W, gy], fill=gcol)

            if mode == 'wave':
                pts = []
                for x in range(W):
                    u = x / W
                    y = H / 2 + 70 * (math.sin(TAU * (3 * u - t)) * 0.6
                                      + math.sin(TAU * (7 * u + t * 2)) * 0.3)
                    pts.append((x, y))
                d.line(pts, fill=rgb255(acc), width=2)
            elif mode == 'spectrum':
                bw = W / len(bars)
                for i, b in enumerate(bars):
                    hgt = (0.25 + 0.75 * abs(math.sin(TAU * (t * (1 + i % 4) + b)))) * b * H * 0.8
                    x0 = i * bw
                    d.rectangle([x0 + 2, H - hgt, x0 + bw - 2, H],
                                fill=rgb255(tuple(c * (0.4 + 0.6 * hgt / H) for c in acc)))
            elif mode == 'ekg':
                pts = []
                for x in range(W):
                    u = (x / W + t) % 1.0
                    y = H / 2
                    if 0.30 < u < 0.34:
                        y -= 90 * math.sin(TAU * (u - 0.30) / 0.04)
                    elif 0.36 < u < 0.39:
                        y += 40 * math.sin(TAU * (u - 0.36) / 0.03)
                    elif 0.55 < u < 0.62:
                        y -= 26 * math.sin(math.pi * (u - 0.55) / 0.07)
                    pts.append((x, y))
                d.line(pts, fill=rgb255(acc), width=2)
            else:  # bars horizontais rolando (data flow)
                for i in range(12):
                    p = ((t * (1 + i % 3) + i / 12) % 1.0)
                    y = 14 + i * 25
                    ln = 60 + 180 * abs(math.sin(TAU * (t + i / 12)))
                    x = p * (W + 120) - 120
                    d.rectangle([x, y, x + ln, y + 10],
                                fill=rgb255(tuple(c * (0.35 + 0.65 * p) for c in acc)))
            frames.append(glow(img, 6, 0.42))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: circuito / PCB
# ----------------------------------------------------------------------------

def circuit(trace='#004637', node='#006e55', pulse='#78ffbe', bg=(2, 10, 8), seed=808):
    tcol, ncol, pcol = rgb255(hexc(trace)), rgb255(hexc(node)), rgb255(hexc(pulse))

    def render():
        rng = random.Random(seed)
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
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), bg)
            d = ImageDraw.Draw(img)
            for (pts, _, _) in traces:
                d.line(pts, fill=tcol, width=2, joint='curve')
                for (px, py) in pts:
                    d.ellipse([px - 3, py - 3, px + 3, py + 3], outline=ncol, width=1)
            for (pts, phase, speed) in traces:
                segs, total = [], 0.0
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
                        d.ellipse([px - 4, py - 4, px + 4, py + 4], fill=pcol)
                        break
                    acc += ln
            frames.append(glow(img, 6, 0.45))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: holograma (globo, cubo, helice, toro)
# ----------------------------------------------------------------------------

def hologram(shape='globe', accent='#00c8ff', label='TURZX // ORBITAL LINK'):
    acc = hexc(accent)

    def render():
        font = mono_font(11)
        cx, cy, R = W / 2, H / 2 + 4, 108
        frames = []
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), (2, 5, 14))
            d = ImageDraw.Draw(img)
            spin = TAU * t

            if shape == 'globe':
                for k in range(-4, 5):
                    lat = k * (math.pi / 10)
                    r = R * math.cos(lat)
                    yy = cy - R * math.sin(lat)
                    d.ellipse([cx - r, yy - r * 0.28, cx + r, yy + r * 0.28],
                              outline=rgb255(tuple(c * 0.6 for c in acc)), width=1)
                for k in range(12):
                    ang = spin + k * (math.pi / 6)
                    w = abs(math.cos(ang))
                    if w < 0.02:
                        continue
                    d.ellipse([cx - R * w, cy - R, cx + R * w, cy + R],
                              outline=rgb255(tuple(c * (0.4 + 0.6 * w) for c in acc)), width=1)
                d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=rgb255(acc), width=2)
            elif shape == 'cube':
                verts = [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1),
                         (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]
                edges = [(0, 1), (1, 2), (2, 3), (3, 0), (4, 5), (5, 6), (6, 7), (7, 4),
                         (0, 4), (1, 5), (2, 6), (3, 7)]
                proj = []
                for (x, y, z) in verts:
                    xr = x * math.cos(spin) - z * math.sin(spin)
                    zr = x * math.sin(spin) + z * math.cos(spin)
                    yr = y * math.cos(spin * 0.5) - zr * math.sin(spin * 0.5)
                    zr2 = y * math.sin(spin * 0.5) + zr * math.cos(spin * 0.5)
                    f = 2.6 / (3.4 + zr2)
                    proj.append((cx + xr * R * f, cy + yr * R * f))
                for (a, b) in edges:
                    d.line([proj[a], proj[b]], fill=rgb255(acc), width=2)
            elif shape == 'helix':
                for strand in range(2):
                    pts = []
                    for k in range(64):
                        u = k / 64
                        ang = TAU * (u * 3 + t) + strand * math.pi
                        pts.append((cx + math.sin(ang) * 90, 20 + u * (H - 40)))
                    d.line(pts, fill=rgb255(tuple(c * (1 - 0.35 * strand) for c in acc)), width=2)
                for k in range(0, 64, 4):
                    u = k / 64
                    ang = TAU * (u * 3 + t)
                    x0 = cx + math.sin(ang) * 90
                    x1 = cx + math.sin(ang + math.pi) * 90
                    y = 20 + u * (H - 40)
                    d.line([x0, y, x1, y], fill=rgb255(tuple(c * 0.5 for c in acc)), width=1)
            else:  # toro wireframe
                for i in range(18):
                    a = TAU * i / 18
                    pts = []
                    for j in range(37):
                        b = TAU * j / 36
                        r1, r2 = 92, 34
                        x = (r1 + r2 * math.cos(b)) * math.cos(a + spin)
                        y = r2 * math.sin(b)
                        z = (r1 + r2 * math.cos(b)) * math.sin(a + spin)
                        f = 320 / (420 + z)
                        pts.append((cx + x * f, cy + y * f * 1.6))
                    d.line(pts, fill=rgb255(tuple(c * 0.85 for c in acc)), width=1)

            sy = cy - R + ((t * 2) % 1.0) * (2 * R)
            d.line([cx - R, sy, cx + R, sy], fill=rgb255(tuple(min(1, c + 0.35) for c in acc)), width=2)
            d.text((12, 12), label, font=font, fill=rgb255(tuple(c * 0.9 for c in acc)))
            d.text((12, H - 26), f'SYNC {int(t * 100):02d}%  480x320  IPS', font=font,
                   fill=rgb255(tuple(c * 0.7 for c in acc)))
            d.rectangle([12, H - 40, 192, H - 34], outline=rgb255(tuple(c * 0.6 for c in acc)))
            d.rectangle([13, H - 39, 13 + int(178 * t), H - 35], fill=rgb255(acc))
            frames.append(glow(img, 7, 0.5))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: glitch / VHS
# ----------------------------------------------------------------------------

def glitch(mode='vhs', seed=1984):
    def render():
        rng = random.Random(seed)
        bars = [(rng.random(), rng.uniform(0.01, 0.06), rng.uniform(-26, 26)) for _ in range(9)]
        noise_seed = np.random.default_rng(seed)
        static = noise_seed.random((H, W)).astype(np.float32)
        frames = []
        for t in frange(FRAMES):
            if mode == 'static':
                rolled = np.roll(static, int(t * H * 4) % H, axis=0)
                base = 0.10 + 0.85 * rolled
                rgb = np.stack([base, base, base * 1.05], axis=-1)
                band = np.exp(-(((V - ((t * 1.5) % 1.0)) / 0.05) ** 2))
                rgb += band[:, :, None] * 0.28
            else:
                rgb = np.zeros((H, W, 3), dtype=np.float32)
                palette = [(1, 1, 1), (0.95, 0.9, 0.2), (0.2, 0.9, 0.95), (0.2, 0.85, 0.3),
                           (0.9, 0.25, 0.85), (0.9, 0.2, 0.25), (0.2, 0.25, 0.85), (0.08, 0.08, 0.1)]
                shift = (t * len(palette)) % len(palette)
                for c in range(len(palette)):
                    x0 = int(W * c / len(palette))
                    x1 = int(W * (c + 1) / len(palette))
                    rgb[:, x0:x1] = np.array(palette[int(c + shift) % len(palette)], np.float32)
                rgb *= (0.35 + 0.4 * V)[:, :, None]
                for (by, bh, amt) in bars:
                    y0 = int(((by + t * 0.8) % 1.0) * H)
                    y1 = min(H, y0 + max(2, int(bh * H)))
                    rgb[y0:y1] = np.roll(rgb[y0:y1], int(amt * (0.5 + math.sin(TAU * t))), axis=1)
                rgb += (np.roll(static, int(t * 97) % H, axis=0)[:, :, None] - 0.5) * 0.12

            shift_px = 3 if mode == 'vhs' else 7
            rgb[:, :, 0] = np.roll(rgb[:, :, 0], shift_px, axis=1)
            rgb[:, :, 2] = np.roll(rgb[:, :, 2], -shift_px, axis=1)
            rgb *= (0.78 + 0.22 * ((YY % 3) != 0))[:, :, None]
            frames.append(to_img(np.clip(rgb, 0, 1)))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: fogo / lava
# ----------------------------------------------------------------------------

def fire(mode='fireplace', hot='#ffb43c', seed=66):
    hot_c = hexc(hot)

    def render():
        rng = random.Random(seed)
        embers = [(rng.random(), rng.random(), rng.uniform(0.5, 1.5), rng.uniform(1, 3))
                  for _ in range(60)]
        frames = []
        for t in frange(FRAMES):
            flame = np.zeros((H, W), dtype=np.float32)
            for k, (fx, sp, amp) in enumerate([(3, 1, 1.0), (5, -2, 0.5), (9, 3, 0.28)]):
                flame += amp * np.sin(TAU * (U * fx + sp * t + k * 0.2))
            flame = flame / 1.78
            height = 0.30 + 0.16 * flame + 0.05 * math.sin(TAU * t * 2)
            if mode == 'lava':
                height = height * 0.5 + 0.12
            body = np.clip((V - (1 - height)) / np.maximum(height, 1e-3), 0, 1) ** 0.65
            rgb = np.stack([
                body * (0.9 + hot_c[0] * 0.4),
                body ** 1.9 * (0.35 + hot_c[1] * 0.6),
                body ** 4.5 * (0.15 + hot_c[2] * 0.6),
            ], axis=-1)
            rgb += np.array([0.05, 0.012, 0.02], np.float32)[None, None, :]
            img = to_img(np.clip(rgb, 0, 1))
            d = ImageDraw.Draw(img)
            if mode != 'lava':
                for (ex, ey, sp, sz) in embers:
                    y = (1 - ((ey + t * sp) % 1.0)) * H
                    x = (ex * W + 18 * math.sin(TAU * (t * sp + ex))) % W
                    fade = max(0.0, y / H)
                    d.ellipse([x - sz, y - sz, x + sz, y + sz],
                              fill=(255, int(150 * fade + 60), int(40 * fade)))
            frames.append(glow(img, 9, 0.4))
        return frames
    return render


def metaballs(pal=('#ff5a1f', '#ffd21e'), bg='#160404', count=7, seed=9):
    ca, cb = hexc(pal[0]), hexc(pal[1])
    bgc = hexc(bg)

    def render():
        rng = random.Random(seed)
        balls = [(rng.uniform(0.15, 0.85), rng.uniform(0.15, 0.85),
                  rng.choice([1, 2]), rng.choice([1, 2]), rng.uniform(0.06, 0.13), rng.random())
                 for _ in range(count)]
        frames = []
        for t in frange(FRAMES):
            field = np.zeros((H, W), np.float32)
            for (bx, by, fx, fy, r, ph) in balls:
                cx = bx + 0.18 * math.sin(TAU * (fx * t + ph))
                cy = by + 0.16 * math.cos(TAU * (fy * t + ph))
                dist2 = ((U - cx) * (W / H)) ** 2 + (V - cy) ** 2
                field += (r ** 2) / (dist2 + 1e-4)
            v = np.clip(field / 2.6, 0, 1)
            edge = np.clip((v - 0.45) * 6, 0, 1)
            rgb = (np.array(bgc, np.float32)[None, None, :]
                   + edge[:, :, None] * np.array(ca, np.float32)
                   + (v ** 3)[:, :, None] * np.array(cb, np.float32) * 0.8)
            frames.append(glow(to_img(np.clip(rgb, 0, 1)), 8, 0.35))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: particulas
# ----------------------------------------------------------------------------

def particles(mode='swarm', accent='#38bdf8', bg=('#04070f', '#0a1020'), count=140, seed=13):
    acc = hexc(accent)
    b0, b1 = hexc(bg[0]), hexc(bg[1])

    def render():
        rng = random.Random(seed)
        pts = [(rng.random(), rng.random(), rng.uniform(0.4, 1.6), rng.uniform(1, 3.4), rng.random())
               for _ in range(count)]
        frames = []
        for t in frange(FRAMES):
            img = to_img(vgrad(b0, b1))
            d = ImageDraw.Draw(img)
            placed = []
            for (px, py, sp, sz, ph) in pts:
                if mode == 'bubbles':
                    y = (1 - ((py + t * sp * 0.6) % 1.0)) * H
                    x = (px * W + 20 * math.sin(TAU * (t + ph))) % W
                    d.ellipse([x - sz * 2, y - sz * 2, x + sz * 2, y + sz * 2],
                              outline=rgb255(acc), width=1)
                elif mode == 'firefly':
                    x = (px * W + 40 * math.sin(TAU * (t + ph))) % W
                    y = (py * H + 30 * math.cos(TAU * (t * 2 + ph))) % H
                    tw = max(0.0, math.sin(TAU * (t * 2 + ph)))
                    d.ellipse([x - sz, y - sz, x + sz, y + sz],
                              fill=rgb255(tuple(c * tw for c in acc)))
                else:  # swarm com linhas de conexao
                    x = (px * W + 60 * math.sin(TAU * (t + ph))) % W
                    y = (py * H + 45 * math.cos(TAU * (t + ph * 2))) % H
                    placed.append((x, y))
                    d.ellipse([x - sz * 0.6, y - sz * 0.6, x + sz * 0.6, y + sz * 0.6], fill=rgb255(acc))
            if mode == 'swarm':
                for i in range(0, len(placed), 3):
                    x0, y0 = placed[i]
                    for (x1, y1) in placed[i + 1:i + 5]:
                        if abs(x0 - x1) < 70 and abs(y0 - y1) < 70:
                            d.line([x0, y0, x1, y1], fill=rgb255(tuple(c * 0.3 for c in acc)), width=1)
            frames.append(glow(img, 5, 0.35))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: geometria (caleidoscopio, mandala, grade hexagonal, voronoi)
# ----------------------------------------------------------------------------

def kaleidoscope(pal=('#00f0ff', '#ff3ca0', '#ffd21e'), slices=8):
    cols = [hexc(c) for c in pal]

    def render():
        dx, dy = (U - 0.5) * (W / H), (V - 0.5)
        r = np.sqrt(dx ** 2 + dy ** 2)
        ang = np.arctan2(dy, dx)
        frames = []
        for t in frange(FRAMES):
            a = np.abs(((ang + TAU * t) * slices / TAU) % 2 - 1)
            f = 0.5 + 0.5 * np.sin(TAU * (a * 2 + r * 6 - t))
            g = 0.5 + 0.5 * np.sin(TAU * (a * 3 - r * 9 + t))
            fade = np.exp(-(r / 0.65) ** 2)
            rgb = (f[:, :, None] * np.array(cols[0], np.float32)
                   + g[:, :, None] * np.array(cols[1], np.float32)
                   + (f * g)[:, :, None] * np.array(cols[2], np.float32)) * fade[:, :, None]
            frames.append(glow(to_img(np.clip(rgb, 0, 1)), 5, 0.4))
        return frames
    return render


def mandala(accent='#a855f7', petals=12, rings=5):
    acc = hexc(accent)

    def render():
        cx, cy = W / 2, H / 2
        frames = []
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), (5, 3, 12))
            d = ImageDraw.Draw(img)
            for ring in range(rings):
                rr = 26 + ring * 26
                spin = TAU * (t * (1 if ring % 2 == 0 else -1) + ring / rings)
                for k in range(petals):
                    ang = spin + TAU * k / petals
                    x = cx + math.cos(ang) * rr
                    y = cy + math.sin(ang) * rr
                    sz = 6 + ring * 2
                    shade = 0.35 + 0.65 * (ring + 1) / rings
                    d.ellipse([x - sz, y - sz, x + sz, y + sz],
                              outline=rgb255(tuple(c * shade for c in acc)), width=2)
            frames.append(glow(img, 7, 0.5))
        return frames
    return render


def hexgrid(accent='#00ff8c', bg=(3, 8, 6), size=34):
    acc = hexc(accent)

    def render():
        cells = []
        dy = size * 0.86
        for row in range(int(H / dy) + 2):
            for col in range(int(W / (size * 1.5)) + 2):
                cx = col * size * 1.5
                cy = row * dy + (size * 0.43 if col % 2 else 0)
                cells.append((cx, cy))
        frames = []
        for t in frange(FRAMES):
            img = Image.new('RGB', (W, H), bg)
            d = ImageDraw.Draw(img)
            for (cx, cy) in cells:
                phase = (cx / W + cy / H) * 2
                pulse = 0.5 + 0.5 * math.sin(TAU * (t * 2 - phase))
                col = rgb255(tuple(c * (0.15 + 0.85 * pulse) for c in acc))
                pts = [(cx + size * 0.5 * math.cos(TAU * k / 6),
                        cy + size * 0.5 * math.sin(TAU * k / 6)) for k in range(6)]
                d.polygon(pts, outline=col)
            frames.append(glow(img, 5, 0.4))
        return frames
    return render


def voronoi(pal=('#0ea5e9', '#a855f7'), count=22, seed=17):
    ca, cb = hexc(pal[0]), hexc(pal[1])

    def render():
        rng = random.Random(seed)
        seeds = [(rng.random(), rng.random(), rng.choice([1, 2]), rng.random()) for _ in range(count)]
        frames = []
        for t in frange(FRAMES):
            best = np.full((H, W), 1e6, np.float32)
            second = np.full((H, W), 1e6, np.float32)
            idx = np.zeros((H, W), np.float32)
            for i, (sx, sy, sp, ph) in enumerate(seeds):
                x = sx + 0.08 * math.sin(TAU * (sp * t + ph))
                y = sy + 0.08 * math.cos(TAU * (sp * t + ph))
                dist = np.sqrt(((U - x) * (W / H)) ** 2 + (V - y) ** 2)
                closer = dist < best
                second = np.where(closer, best, np.minimum(second, dist))
                idx = np.where(closer, i / count, idx)
                best = np.where(closer, dist, best)
            edge = np.clip(1 - (second - best) * 22, 0, 1)
            body = 0.18 + 0.35 * idx
            rgb = (body[:, :, None] * np.array(ca, np.float32)
                   + edge[:, :, None] * np.array(cb, np.float32))
            frames.append(glow(to_img(np.clip(rgb, 0, 1)), 4, 0.3))
        return frames
    return render


# ----------------------------------------------------------------------------
# familia: minimal / respiro (leve para a telinha)
# ----------------------------------------------------------------------------

def breathe(pal=('#0b1220', '#1e3a5f'), accent='#38bdf8', mode='gradient'):
    p0, p1 = hexc(pal[0]), hexc(pal[1])
    acc = hexc(accent)

    def render():
        frames = []
        for t in frange(FRAMES):
            pulse = 0.5 + 0.5 * math.sin(TAU * t)
            if mode == 'gradient':
                top = tuple(p0[i] + (p1[i] - p0[i]) * pulse * 0.6 for i in range(3))
                rgb = vgrad(top, p0)
                d = np.sqrt(((U - 0.5) * (W / H)) ** 2 + (V - 0.5) ** 2)
                rgb += (np.exp(-(d / (0.30 + 0.05 * pulse)) ** 2) * 0.35)[:, :, None] \
                    * np.array(acc, np.float32)
                frames.append(to_img(np.clip(rgb, 0, 1)))
            elif mode == 'dots':
                img = to_img(vgrad(p0, p1))
                d = ImageDraw.Draw(img)
                step = 24
                for gy in range(step // 2, H, step):
                    for gx in range(step // 2, W, step):
                        ph = (gx / W + gy / H)
                        v = 0.5 + 0.5 * math.sin(TAU * (t * 2 - ph * 2))
                        r = 1 + 2.5 * v
                        d.ellipse([gx - r, gy - r, gx + r, gy + r],
                                  fill=rgb255(tuple(c * (0.25 + 0.75 * v) for c in acc)))
                frames.append(glow(img, 4, 0.25))
            else:  # linha de varredura
                img = to_img(vgrad(p0, p1))
                d = ImageDraw.Draw(img)
                y = ((t * 1.0) % 1.0) * H
                for k in range(26):
                    fade = 1 - k / 26
                    d.line([0, y - k * 2, W, y - k * 2],
                           fill=rgb255(tuple(c * fade * 0.8 for c in acc)))
                for gy in range(0, H, 8):
                    d.line([0, gy, W, gy], fill=(255, 255, 255) if False else (16, 22, 34))
                frames.append(glow(img, 5, 0.3))
        return frames
    return render


def clouds(pal=('#0b1a2b', '#2a4a6b'), accent='#cbd5e1', speed=1):
    p0, p1 = hexc(pal[0]), hexc(pal[1])
    acc = hexc(accent)

    def render():
        frames = []
        for t in frange(FRAMES):
            f = np.zeros((H, W), np.float32)
            amp = 1.0
            for k, (fx, fy) in enumerate([(2, 1), (4, 3), (7, 5), (11, 9)]):
                f += amp * np.sin(TAU * (U * fx + speed * t * (k + 1) / 2)) \
                    * np.sin(TAU * (V * fy - speed * t * (k + 1) / 3))
                amp *= 0.55
            f = (f / 2.1 + 1) / 2
            rgb = vgrad(p0, p1) + (f ** 2)[:, :, None] * np.array(acc, np.float32) * 0.55
            frames.append(to_img(np.clip(rgb, 0, 1)))
        return frames
    return render


# ----------------------------------------------------------------------------
# CATALOGO — 50 cenas (id, titulo, categoria, hud sugerido, cor de destaque)
# ----------------------------------------------------------------------------

SCENES = [
    # --- Cyberpunk -----------------------------------------------------------
    ('cyber-city', 'Cidade Cyberpunk Neon', 'Cyberpunk', 'cyber', '#00ff8c', city()),
    ('tokyo-night', 'Tóquio à Noite', 'Cyberpunk', 'neon', '#ff3ca0',
     city(sky=('#12002b', '#4b0f6b'), neon=('#ff3ca0', '#00e5ff'))),
    ('matrix-rain', 'Chuva de Código Matrix', 'Cyberpunk', 'cyber', '#00ff41', coderain()),
    ('data-rain-blue', 'Fluxo de Dados Azul', 'Cyberpunk', 'minimal', '#38bdf8',
     coderain(head='#e0f2ff', trail='#38bdf8', bg=(1, 5, 12), glyphs='01<>[]{}/\\|=+*#')),
    ('binary-flow', 'Fluxo Binário Âmbar', 'Cyberpunk', 'retro', '#fbbf24',
     coderain(head='#fff7d6', trail='#fbbf24', bg=(8, 5, 0), glyphs='01')),

    # --- Tecnologia ----------------------------------------------------------
    ('reactor-core', 'Núcleo do Reator Sci-Fi', 'Tecnologia', 'cyber', '#00f0ff', reactor()),
    ('arc-reactor-gold', 'Reator Arc Dourado', 'Tecnologia', 'retro', '#fbbf24',
     reactor(rings=('#fbbf24', '#f59e0b', '#fde68a', '#d97706'), core='#fff3c4')),
    ('circuit-pulse', 'Placa de Circuito Pulsante', 'Tecnologia', 'minimal', '#78ffc6', circuit()),
    ('pcb-blue', 'Trilhas de PCB Azul', 'Tecnologia', 'minimal', '#38bdf8',
     circuit(trace='#0b3350', node='#0e5580', pulse='#7dd3fc', bg=(2, 6, 12))),
    ('hologram-globe', 'Globo Holográfico Orbital', 'Tecnologia', 'minimal', '#00c8ff', hologram('globe')),
    ('holo-cube', 'Cubo Holográfico', 'Tecnologia', 'minimal', '#22d3ee',
     hologram('cube', accent='#22d3ee', label='TURZX // CUBE RENDER')),
    ('dna-helix', 'Hélice de DNA', 'Tecnologia', 'neon', '#34d399',
     hologram('helix', accent='#34d399', label='TURZX // BIO SCAN')),
    ('radar-sweep', 'Varredura de Radar', 'Tecnologia', 'cyber', '#00ff8c', radar('sweep')),
    ('oscilloscope', 'Osciloscópio', 'Tecnologia', 'cyber', '#00f0ff', scope('wave')),
    ('spectrum-analyzer', 'Analisador de Espectro', 'Tecnologia', 'neon', '#a855f7',
     scope('spectrum', accent='#a855f7', grid='#241a3d')),
    ('heartbeat-ekg', 'Monitor Cardíaco EKG', 'Tecnologia', 'cyber', '#22c55e',
     scope('ekg', accent='#22c55e', grid='#0d2f18')),
    ('data-stream-bars', 'Fluxo de Pacotes', 'Tecnologia', 'minimal', '#38bdf8',
     scope('flow', accent='#38bdf8', grid='#12283a')),

    # --- Retro ---------------------------------------------------------------
    ('synthwave-grid', 'Grade Synthwave 80s', 'Retro', 'retro', '#ff71ce', synthwave()),
    ('outrun-mountains', 'Outrun Montanhas', 'Retro', 'retro', '#01cdfe',
     synthwave(sky=('#1b0140', '#c2185b'), grid='#01cdfe', sun=('#ff3d81', '#ffd21e'), mountains=True)),
    ('vhs-glitch', 'Glitch VHS Tracking', 'Retro', 'retro', '#01cdfe', glitch('vhs')),
    ('static-noise', 'Chuvisco de TV', 'Retro', 'minimal', '#94a3b8', glitch('static')),
    ('arcade-kaleido', 'Caleidoscópio Arcade', 'Retro', 'retro', '#ff71ce',
     kaleidoscope(pal=('#ff71ce', '#01cdfe', '#ffd21e'), slices=6)),

    # --- Espaço --------------------------------------------------------------
    ('deep-space', 'Nebulosa do Espaço Profundo', 'Espaço', 'neon', '#7c3aed', starfield('nebula')),
    ('warp-speed', 'Salto para Velocidade Warp', 'Espaço', 'cyber', '#e0f2fe',
     starfield('warp', accent='#e0f2fe', seed=33)),
    ('galaxy-spiral', 'Galáxia Espiral', 'Espaço', 'neon', '#c084fc',
     starfield('spiral', accent='#c084fc', seed=8)),
    ('meteor-shower', 'Chuva de Meteoros', 'Espaço', 'minimal', '#93c5fd',
     starfield('meteor', accent='#1e3a8a', seed=12)),

    # --- Abstrato ------------------------------------------------------------
    ('neon-tunnel', 'Túnel Neon Infinito', 'Abstrato', 'neon', '#a855f7', tunnel('ellipse')),
    ('hex-tunnel', 'Túnel Hexagonal', 'Abstrato', 'cyber', '#00ffbe',
     tunnel('hex', pal=('#00ffbe', '#0ea5e9'))),
    ('vortex-spiral', 'Vórtice Hipnótico', 'Abstrato', 'neon', '#a855f7', vortex()),
    ('plasma-flow', 'Plasma Fluido', 'Abstrato', 'neon', '#ec4899',
     plasma('#ec4899', '#7c3aed', '#00f0ff')),
    ('plasma-magma', 'Plasma Magma', 'Abstrato', 'retro', '#f97316',
     plasma('#f97316', '#dc2626', '#fbbf24', warp=1.4)),
    ('liquid-metal', 'Metal Líquido', 'Abstrato', 'minimal', '#94a3b8',
     metaballs(pal=('#64748b', '#e2e8f0'), bg='#05080f')),
    ('lava-lamp', 'Lava Lamp', 'Abstrato', 'retro', '#ff5a1f', metaballs()),
    ('voronoi-cells', 'Células Voronoi', 'Abstrato', 'minimal', '#0ea5e9', voronoi()),
    ('hex-grid-pulse', 'Grade Hexagonal Pulsante', 'Abstrato', 'cyber', '#00ff8c', hexgrid()),
    ('mandala-spin', 'Mandala Giratória', 'Abstrato', 'neon', '#a855f7', mandala()),
    ('particle-swarm', 'Enxame de Partículas', 'Abstrato', 'minimal', '#38bdf8', particles('swarm')),

    # --- Natureza ------------------------------------------------------------
    ('aurora-borealis', 'Aurora Boreal', 'Natureza', 'minimal', '#2dd4bf',
     aurora(('#26f29e', '#598cfa', '#bf59f2'))),
    ('ocean-waves', 'Pôr do Sol no Oceano', 'Natureza', 'minimal', '#f97316',
     ocean('#1a0838', '#fa731f', '#e6591f', '#051742', '#ffd25a', '#ffc773')),
    ('ocean-night', 'Oceano sob a Lua', 'Natureza', 'minimal', '#93c5fd',
     ocean('#020617', '#0f2a4d', '#0b2a4a', '#01050f', '#e2e8f0', '#93c5fd')),
    ('snowfall', 'Nevasca Silenciosa', 'Natureza', 'minimal', '#e0f2fe', falling('snow')),
    ('sakura-petals', 'Pétalas de Sakura', 'Natureza', 'neon', '#f9a8d4',
     falling('petal', bg=('#1a0a14', '#2d1220'), tint='#f9a8d4', count=140, seed=23)),
    ('firefly-night', 'Vaga-lumes na Mata', 'Natureza', 'nature', '#a3e635',
     particles('firefly', accent='#a3e635', bg=('#04120a', '#0a2416'), count=90)),
    ('cloud-drift', 'Nuvens em Movimento', 'Natureza', 'minimal', '#cbd5e1', clouds()),

    # --- Relaxamento ---------------------------------------------------------
    ('lofi-rain', 'Chuva Lo-Fi na Janela', 'Relaxamento', 'minimal', '#38bdf8', rainwindow()),
    ('fireplace', 'Lareira Aconchegante', 'Relaxamento', 'retro', '#ff8a3d', fire()),
    ('ember-glow', 'Brasas Quentes', 'Relaxamento', 'retro', '#f97316',
     fire(mode='lava', hot='#ff6b1f', seed=44)),
    ('bubbles-rise', 'Bolhas Subindo', 'Relaxamento', 'minimal', '#7dd3fc',
     particles('bubbles', accent='#7dd3fc', bg=('#031a2b', '#062f4a'), count=90)),
    ('breathe-dark', 'Respiro Escuro', 'Relaxamento', 'minimal', '#38bdf8', breathe()),
    ('dot-matrix', 'Matriz de Pontos', 'Relaxamento', 'minimal', '#22d3ee',
     breathe(pal=('#04080f', '#0b1a2b'), accent='#22d3ee', mode='dots')),
]

# Sanidade: ids unicos.
assert len(SCENES) == len({s[0] for s in SCENES}), 'ids duplicados no catalogo de cenas'
