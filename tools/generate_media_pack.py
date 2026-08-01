"""
Gera o pacote nativo de midia da Telinha Turzx 3.5" IPS (480x320).

Cada uma das 50 cenas de tools/media_scenes.py e renderizada UMA vez e sai em
tres formatos, para o painel ter GIF, video e imagem estatica do mesmo tema:

  public/gifs/<id>.gif    animado, loop perfeito   (compatibilidade universal)
  public/videos/<id>.mp4  H.264, bem mais leve     (fundo suave no navegador)
  public/images/<id>.jpg  frame estatico           (custo zero de CPU)

O MP4 exige ffmpeg no PATH; sem ele o script segue e grava so GIF + JPG.

Uso:
  python tools/generate_media_pack.py                  # tudo
  python tools/generate_media_pack.py --only gif       # so os GIFs
  python tools/generate_media_pack.py --scenes cyber-city,matrix-rain
  python tools/generate_media_pack.py --gif-colors 48  # pacote mais leve
"""

import argparse
import os
import shutil
import subprocess
import sys
import time

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from media_scenes import FRAMES, H, SCENES, W  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GIF_DIR = os.path.join(ROOT, 'public', 'gifs')
VIDEO_DIR = os.path.join(ROOT, 'public', 'videos')
IMAGE_DIR = os.path.join(ROOT, 'public', 'images')

FPS = 24                 # 48 frames -> loop de 2.0 s
GIF_STEP = 2             # 1 frame de GIF a cada 2 renderizados (24 quadros)
GIF_COLORS = 64
JPEG_QUALITY = 88


def human(nbytes):
    return f'{nbytes / 1024:7.1f} KB' if nbytes < 1024 * 1024 else f'{nbytes / 1024 / 1024:6.2f} MB'


def save_gif(path, frames, colors, step):
    picked = frames[::step]
    quantized = [
        f.convert('RGB').quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG)
        for f in picked
    ]
    quantized[0].save(
        path,
        save_all=True,
        append_images=quantized[1:],
        duration=int(1000 * step / FPS),
        loop=0,
        optimize=True,
        disposal=2,
    )
    return os.path.getsize(path)


def save_mp4(path, frames, ffmpeg):
    """Encoda direto do pipe: nenhum PNG temporario vai para o disco."""
    cmd = [
        ffmpeg, '-y', '-loglevel', 'error',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
        '-i', 'pipe:0',
        '-an',
        '-c:v', 'libx264', '-profile:v', 'baseline', '-level', '3.0',
        '-pix_fmt', 'yuv420p', '-crf', '26', '-preset', 'slow',
        '-movflags', '+faststart',
        path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    try:
        for frame in frames:
            proc.stdin.write(frame.convert('RGB').tobytes())
        proc.stdin.close()
    except BrokenPipeError:
        pass
    err = proc.stderr.read().decode('utf-8', 'ignore')
    proc.wait()
    if proc.returncode != 0:
        raise RuntimeError(err.strip() or f'ffmpeg saiu com codigo {proc.returncode}')
    return os.path.getsize(path)


def save_jpg(path, frame, quality):
    frame.convert('RGB').save(path, format='JPEG', quality=quality, optimize=True, progressive=True)
    return os.path.getsize(path)


def main():
    ap = argparse.ArgumentParser(description='Gera o pacote de midia 480x320 da telinha Turzx.')
    ap.add_argument('--only', choices=['gif', 'video', 'image'], action='append',
                    help='gera so os formatos indicados (pode repetir)')
    ap.add_argument('--scenes', help='lista de ids separados por virgula')
    ap.add_argument('--gif-colors', type=int, default=GIF_COLORS)
    ap.add_argument('--gif-step', type=int, default=GIF_STEP)
    ap.add_argument('--jpeg-quality', type=int, default=JPEG_QUALITY)
    args = ap.parse_args()

    formats = set(args.only) if args.only else {'gif', 'video', 'image'}
    wanted = set(args.scenes.split(',')) if args.scenes else None
    scenes = [s for s in SCENES if not wanted or s[0] in wanted]

    ffmpeg = shutil.which('ffmpeg')
    if 'video' in formats and not ffmpeg:
        print('! ffmpeg nao encontrado no PATH — os MP4 serao pulados.\n')
        formats.discard('video')

    for d in (GIF_DIR, VIDEO_DIR, IMAGE_DIR):
        os.makedirs(d, exist_ok=True)

    print(f'Gerando {len(scenes)} cenas {W}x{H} · formatos: {", ".join(sorted(formats))}\n')
    totals = {'gif': 0, 'video': 0, 'image': 0}
    started = time.time()

    for index, (scene_id, title, category, hud, accent, render) in enumerate(scenes, 1):
        t0 = time.time()
        frames = render()
        if len(frames) != FRAMES:
            print(f'  ! {scene_id}: esperava {FRAMES} frames, veio {len(frames)}')

        parts = []
        if 'gif' in formats:
            size = save_gif(os.path.join(GIF_DIR, f'{scene_id}.gif'), frames, args.gif_colors, args.gif_step)
            totals['gif'] += size
            parts.append(f'gif {human(size)}')
        if 'video' in formats:
            size = save_mp4(os.path.join(VIDEO_DIR, f'{scene_id}.mp4'), frames, ffmpeg)
            totals['video'] += size
            parts.append(f'mp4 {human(size)}')
        if 'image' in formats:
            size = save_jpg(os.path.join(IMAGE_DIR, f'{scene_id}.jpg'), frames[0], args.jpeg_quality)
            totals['image'] += size
            parts.append(f'jpg {human(size)}')

        print(f'  [{index:2d}/{len(scenes)}] {scene_id:<20} {category:<12} '
              f'{"  ".join(parts)}   {time.time() - t0:4.1f}s')

    grand = sum(totals.values())
    print('\nPacote completo em %.1f min' % ((time.time() - started) / 60))
    for key in ('gif', 'video', 'image'):
        if totals[key]:
            print(f'  {key:<6} {human(totals[key])}')
    print(f'  {"total":<6} {human(grand)}')


if __name__ == '__main__':
    main()
