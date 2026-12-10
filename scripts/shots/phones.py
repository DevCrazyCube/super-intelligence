#!/usr/bin/env python3
"""Lays pictures of SI on the phone side by side for the README, framed like the desktop pictures (finish.py): each
screen with rounded corners, a hairline border and a soft shadow, on a transparent background.

    python3 scripts/shots/phones.py <out.webp> <screen.png>...

The screens come from scripts/shots/phone.sh, which renders the phone's page at 390×844, 3×.
"""
import importlib.util, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

spec = importlib.util.spec_from_file_location('finish', Path(__file__).with_name('finish.py'))
finish = importlib.util.module_from_spec(spec); spec.loader.exec_module(finish)

H = 1500       # height of each screen before the whole is scaled to finish.WIDTH
GAP = 72       # between screens
MARGIN = 84    # room for the shadows, as in finish.py
RADIUS = 66    # a phone's rounded screen


def main(out, shots):
    screens = [Image.open(p).convert('RGBA') for p in shots]
    screens = [s.resize((round(s.width * H / s.height), H), Image.LANCZOS) for s in screens]
    W = sum(s.width for s in screens) + GAP * (len(screens) - 1) + 2 * MARGIN
    im = Image.new('RGBA', (W, H + 2 * MARGIN), (0, 0, 0, 0))
    shadow = Image.new('L', im.size, 0); d = ImageDraw.Draw(shadow); x = MARGIN
    for s in screens:
        d.rounded_rectangle((x, MARGIN + 26, x + s.width, MARGIN + H + 26), RADIUS, fill=120); x += s.width + GAP
    im.putalpha(shadow.filter(ImageFilter.GaussianBlur(34)))
    x = MARGIN
    for s in screens:
        w, h = s.size
        ring = ImageChops.subtract(finish.rounded((w, h), RADIUS), finish.rounded((w, h), RADIUS - 2, 2))
        s.alpha_composite(Image.composite(Image.new('RGBA', (w, h), (255, 255, 255, 34)), Image.new('RGBA', (w, h), (0, 0, 0, 0)), ring))
        s.putalpha(finish.rounded((w, h), RADIUS))
        im.alpha_composite(s, (x, MARGIN)); x += w + GAP
    finish.save(im, out)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
