#!/usr/bin/env python3
"""Turns the frames SI saved into the README's pictures.

SI's window is glass: where it's see-through, the frames are transparent. On the desktop the compositor blurs whatever
is behind the window; here that's a generated wallpaper, blurred the same way, so the pictures show what SI looks
like on a desktop with blur on. Each picture gets rounded corners, a hairline border and a soft shadow.

    python3 scripts/shots/finish.py <frames dir> <out dir>
"""
import os, random, shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

WIDTH = 2000          # final width of a picture (the window is drawn at 2x, then scaled down)
RADIUS = 28           # the window's rounding at 2x, as Hyprland's rounding 14
MARGIN = 84           # room for the shadow


def wallpaper(size, theme):
    w, h = size
    base, cols = (('#0b0a17', ['#4c33c9', '#1e4fd8', '#9d2bc0', '#2aa3e0', '#6b2fd6', '#0c7fc0']) if theme == 'dark'
                  else ('#e8ebfa', ['#c3b4fb', '#9cc4fb', '#f1c9fb', '#b6e1fb', '#d9d1fd', '#aab5fb']))
    im = Image.new('RGB', (w // 4, h // 4), base); d = ImageDraw.Draw(im); r = random.Random(11)
    for _ in range(16):
        c = r.choice(cols); x, y = r.uniform(-.1, 1.1) * w / 4, r.uniform(-.1, 1.1) * h / 4; s = r.uniform(.1, .3) * w / 4
        d.ellipse((x - s, y - s * .8, x + s, y + s * .8), fill=c)
    im = im.filter(ImageFilter.GaussianBlur(w / 4 / 12)).resize(size, Image.BICUBIC)
    grain = Image.effect_noise(size, 10).convert('RGB')
    return Image.blend(im, grain, .025)


def rounded(size, radius, inset=0):
    s = 4  # draw big, then shrink: smooth corners
    m = Image.new('L', (size[0] * s, size[1] * s), 0)
    ImageDraw.Draw(m).rounded_rectangle((inset * s, inset * s, size[0] * s - 1 - inset * s, size[1] * s - 1 - inset * s), radius * s, fill=255)
    return m.resize(size, Image.LANCZOS)


def window(frame, theme, walls):
    W, H = frame.size
    if theme not in walls:
        wall = wallpaper((W + 2 * MARGIN, H + 2 * MARGIN), theme)
        walls[theme] = (wall, wall.filter(ImageFilter.GaussianBlur(56)))
    _, blur = walls[theme]
    win = blur.crop((MARGIN, MARGIN, MARGIN + W, MARGIN + H)).convert('RGBA')
    win.alpha_composite(frame)
    # a hairline border, like the compositor's 1 px border at 2x
    edge = Image.new('RGBA', (W, H), (255, 255, 255, 34) if theme == 'dark' else (20, 16, 40, 30))
    ring = ImageChops.subtract(rounded((W, H), RADIUS), rounded((W, H), RADIUS - 2, 2))
    win.alpha_composite(Image.composite(edge, Image.new('RGBA', (W, H), (0, 0, 0, 0)), ring))
    win.putalpha(rounded((W, H), RADIUS))
    out = Image.new('RGBA', (W + 2 * MARGIN, H + 2 * MARGIN), (0, 0, 0, 0))
    sh = Image.new('L', out.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((MARGIN, MARGIN + 26, MARGIN + W, MARGIN + H + 26), RADIUS, fill=120 if theme == 'dark' else 70)
    out.putalpha(sh.filter(ImageFilter.GaussianBlur(34)))
    out.alpha_composite(win, (MARGIN, MARGIN))
    return out


def save(im, path):
    if im.width > WIDTH: im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    im.save(path, 'WEBP', quality=86, method=6)


def recording(folder, out, walls):
    """A folder of recorded frames becomes an animated WebP. The frames are already cut to the box in crop.txt; each
    is laid over the same part of the blurred wallpaper and shown for as long as it was on screen (times.txt)."""
    frames = sorted(folder.glob('*.bgra'))
    if not frames: return
    fw, fh = (int(v) for v in (folder / 'size.txt').read_text().split())
    s = float(os.environ.get('SI_SCALE', '1'))
    W, H = (round(int(v) * s) for v in os.environ.get('SI_SIZE', '1440x900').split('x'))
    x, y, w, h = (int(v) for v in (folder / 'crop.txt').read_text().split()) if (folder / 'crop.txt').exists() else (0, 0, W, H)
    theme = 'light' if folder.name.endswith('-light') else 'dark'
    if (theme, W, H) not in walls: walls[(theme, W, H)] = wallpaper((W, H), theme).filter(ImageFilter.GaussianBlur(56 * W / 2880))
    back = walls[(theme, W, H)].crop((x, y, x + w, y + h)).convert('RGBA')
    times = [int(v) for v in (folder / 'times.txt').read_text().split()] if (folder / 'times.txt').exists() else []
    corners = rounded((w, h), round(14 * s))
    tmp = folder / 'done'; tmp.mkdir(exist_ok=True)
    args = ['img2webp', '-loop', '0', '-lossy', '-q', '82', '-m', '4']
    for i, f in enumerate(frames):
        px = Image.frombuffer('RGBA', (fw, fh), f.read_bytes(), 'raw', 'BGRA', 0, 1)
        im = back.copy(); im.alpha_composite(px.resize((w, h)) if (fw, fh) != (w, h) else px)
        im.putalpha(corners)
        p = tmp / f'{i:04d}.png'; im.save(p)
        d = times[i + 1] - times[i] if i + 1 < len(times) else 900   # the last frame stays a moment before it loops
        args += ['-d', str(max(16, min(d, 2000))), str(p)]
    subprocess.run(args + ['-o', str(out)], check=True, capture_output=True)


if __name__ == '__main__':
    SRC, DST = Path(sys.argv[1]), Path(sys.argv[2])
    DST.mkdir(parents=True, exist_ok=True)
    keep = os.environ.get('SI_SHOTS_KEEP')
    if keep: shutil.copytree(SRC, keep, dirs_exist_ok=True)
    walls = {}
    for p in sorted(SRC.glob('*.png')):
        theme = 'light' if p.stem.endswith('-light') else 'dark'
        save(window(Image.open(p).convert('RGBA'), theme, walls), DST / f'{p.stem}.webp')
        print(DST / f'{p.stem}.webp')
    for d in sorted(x for x in SRC.iterdir() if x.is_dir()):
        recording(d, DST / f'{d.name}.webp', walls); print(DST / f'{d.name}.webp')
