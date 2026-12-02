"""Store covers and key art from the in-engine hero stills.

Usage (from the project folder):
    python3 tools/cover-art.py STILLS_DIR
STILLS_DIR holds <clip>/f0000.jpg for bay, himalaya, canyon, arctic and alpine, rendered at 2560x1440
(node tools/hero-clips.mjs still, with W=2560 H=1440). Writes store/art/cover-*.png, hero, mini banner
and assets/renders/key-*.jpg (the hero posters).
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

src = Path(sys.argv[1])
art, renders = Path('store/art'), Path('assets/renders')
logo = Image.open(art / 'logo-transparent.png').convert('RGBA')
INK = (8, 19, 28)


def fit(im, w, h, cx=0.5, cy=0.5):
    """Cover-crop to w x h around a focal point (cx, cy as fractions)."""
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = min(max(0, round(im.width * cx - w / 2)), im.width - w)
    y = min(max(0, round(im.height * cy - h / 2)), im.height - h)
    return im.crop((x, y, x + w, y + h))


def grade(im):
    """Gentle cinematic grade: a touch of contrast and warmth, darker edges."""
    im = im.convert('RGB')
    lut = [min(255, max(0, round(((i / 255) ** 0.96 - 0.5) * 1.08 * 255 + 128))) for i in range(256)]
    r, g, b = im.split()
    im = Image.merge('RGB', (r.point([min(255, v + 4) for v in lut]), g.point(lut), b.point([max(0, v - 3) for v in lut])))
    w, h = im.size
    v = Image.new('L', (w, h), 0); d = ImageDraw.Draw(v)
    d.ellipse((-w * 0.25, -h * 0.3, w * 1.25, h * 1.3), fill=255)
    v = v.filter(ImageFilter.GaussianBlur(min(w, h) * 0.18))
    return Image.composite(im, Image.blend(im, Image.new('RGB', im.size, INK), 0.45), v)


def shade(im, side='bottom', strength=0.85, reach=0.55):
    """Ink gradient so the logo reads on any background."""
    w, h = im.size
    m = Image.new('L', (w, h), 0); px = m.load()
    for i in range(h if side == 'bottom' else w):
        t = 1 - i / ((h if side == 'bottom' else w) * reach)
        a = round(255 * strength * max(0, t) ** 1.6)
        if side == 'bottom':
            for x in range(w): px[x, h - 1 - i] = a
        else:
            for y in range(h): px[i, y] = a
    return Image.composite(Image.new('RGB', (w, h), INK), im, m)


def brand(im, logo_w, pad, where='bl'):
    l = logo.resize((logo_w, round(logo.height * logo_w / logo.width)), Image.LANCZOS)
    x = pad if where in ('bl', 'ml') else im.width - l.width - pad if where == 'mr' else (im.width - l.width) // 2
    y = im.height - l.height - pad if where in ('bl', 'bc') else (im.height - l.height) // 2
    out = im.convert('RGBA'); out.alpha_composite(l, (x, y)); return out.convert('RGB')


stills = {k: grade(Image.open(src / k / 'f0000.jpg')) for k in ['bay', 'himalaya', 'canyon', 'arctic', 'alpine']}

# hero posters (also the thumbnails in the hero strip)
for k, im in stills.items():
    fit(im, 1920, 1080).save(renders / f'key-{k}.jpg', quality=84, optimize=True, progressive=True)

# store covers
bay, him, can = stills['bay'], stills['himalaya'], stills['canyon']
brand(shade(fit(bay, 2560, 1440, 0.42)), 1350, 90).save(art / 'cover-landscape-2560x1440.png', optimize=True)
brand(shade(fit(him, 1440, 1440, 0.4), reach=0.6), 1200, 70).save(art / 'cover-square-1440x1440.png', optimize=True)
brand(shade(fit(can, 1008, 1440, 0.55), reach=0.5), 900, 54, 'bc').save(art / 'cover-portrait-1008x1440.png', optimize=True)
brand(shade(fit(bay, 3000, 900, 0.45, 0.55).transpose(Image.FLIP_LEFT_RIGHT), 'left', 0.9, 0.5).transpose(Image.FLIP_LEFT_RIGHT), 1300, 110, 'mr').save(art / 'hero-3000x900.png', optimize=True)
brand(shade(fit(him, 1080, 360, 0.45).transpose(Image.FLIP_LEFT_RIGHT), 'left', 0.9, 0.6).transpose(Image.FLIP_LEFT_RIGHT), 560, 30, 'mr').save(art / 'mini-landscape-1080x360.png', optimize=True)


# link preview / gallery card (1200x630)
brand(shade(fit(bay, 1200, 630, 0.42)), 640, 40).save(renders / 'og-cover.jpg', quality=86, optimize=True)
print('ok')
