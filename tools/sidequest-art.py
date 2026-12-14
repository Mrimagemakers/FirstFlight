# SideQuest store art from the key-art poster (store/sidequest/poster). Run from the project folder.
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import math
P = Image.open('store/sidequest/poster/first-flight-poster.png').convert('RGB')
W, H = P.size  # 2528 x 1696
OUT = 'store/sidequest/'
FONT = 'cinzel-latin-700-normal.woff2'  # from the @fontsource/cinzel npm package (SIL Open Font License)

# inner picture without the poster's gold frame
inner = P.crop((22, 22, W - 22, H - 22))
iw, ih = inner.size
STRIP = 1265 - 22  # top of the thumbnail strip, in inner coordinates

def cover(im, w, h, cx=0.5, cy=0.5):
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = min(max(0, round(im.width * cx - w / 2)), im.width - w); y = min(max(0, round(im.height * cy - h / 2)), im.height - h)
    return im.crop((x, y, x + w, y + h))

# ---------------------------------------------------------------- 16:9 banner: main scene, sky extended upward
scene = inner.crop((0, 0, iw, STRIP))                      # 2484 x 1243
need = round(iw * 9 / 16)                                  # 1397
canvas = cover(scene, iw, need, 0.5, 0.0).filter(ImageFilter.GaussianBlur(40))
canvas.paste(scene, (0, need - scene.height))
grad = Image.linear_gradient('L').resize((iw, 220))        # soften the seam
top = cover(scene, iw, need, 0.5, 0.0).filter(ImageFilter.GaussianBlur(40)).crop((0, need - scene.height, iw, need - scene.height + 220))
canvas.paste(top, (0, need - scene.height), ImageChops.invert(grad))
banner = canvas.resize((1920, 1080), Image.LANCZOS)
banner.save(OUT + 'banner-1920x1080.jpg', quality=92)

# ---------------------------------------------------------------- wide banners: title band
band = inner.crop((0, 10, iw, 10 + round(iw * 370 / 2048)))
band.resize((2048, 370), Image.LANCZOS).save(OUT + 'banner-2048x370.png', optimize=True)
band = inner.crop((0, 0, iw, round(iw * 500 / 2048)))
band.resize((2048, 500), Image.LANCZOS).save(OUT + 'featured-banner-2048x500.png', optimize=True)

# ---------------------------------------------------------------- square icon: the plane against the coast
ic = inner.crop((800, 330, 800 + 880, 330 + 880)).resize((1024, 1024), Image.LANCZOS)
# a soft vignette and rounded feel stay the store's job; keep it a clean square
ic.save(OUT + 'icon-1024.png', optimize=True)
ic.resize((580, 470)) if False else cover(inner.crop((420, 330, 2140, 1240)), 580, 470).save(OUT + 'icon-580x470.png', optimize=True)

# ---------------------------------------------------------------- title image: transparent "FIRST FLIGHT" in the poster's style
TW, TH = 2400, 640
big, small = ImageFont.truetype(FONT, 300), ImageFont.truetype(FONT, 236)
def text_mask():
    m = Image.new('L', (TW * 2, TH), 0); d = ImageDraw.Draw(m)
    x = 0; base = 400
    for word in ['FIRST', 'FLIGHT']:
        for i, ch in enumerate(word):
            f = big if i == 0 else small
            asc = f.getmetrics()[0]
            d.text((x, base - asc), ch, font=f, fill=255)
            x += d.textlength(ch, font=f) + 6
        x += 90
    bb = m.getbbox(); m = m.crop(bb)
    # italic: shear like the poster's lettering
    k = 0.2
    m = m.transform((m.width + int(m.height * k), m.height), Image.AFFINE, (1, k, -m.height * k, 0, 1, 0), Image.BICUBIC)
    return m
m = text_mask()
scale = (TW - 160) / m.width
m = m.resize((TW - 160, round(m.height * scale)), Image.LANCZOS)
ox, oy = 80, 60
mask = Image.new('L', (TW, TH), 0); mask.paste(m, (ox, oy))
# fill: sky blue at the top of the letters to warm gold at the bottom
fill = Image.new('RGB', (TW, TH))
fd = ImageDraw.Draw(fill)
y0, y1 = oy, oy + m.height
stops = [(0, (150, 225, 255)), (0.38, (205, 235, 245)), (0.55, (255, 214, 120)), (1, (232, 150, 40))]
for y in range(TH):
    t = min(1, max(0, (y - y0) / (y1 - y0)))
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        if a <= t <= b:
            u = (t - a) / (b - a); c = tuple(round(ca[i] + (cb[i] - ca[i]) * u) for i in range(3)); break
    fd.line([(0, y), (TW, y)], fill=c)
# swoosh under the title
sw = Image.new('L', (TW, TH), 0); sd = ImageDraw.Draw(sw)
cx, top, r = TW / 2, oy + m.height + 30, 5200
pts = []
for i in range(201):
    a = -0.21 + 0.42 * i / 200
    pts.append((cx + r * math.sin(a), top + r * (1 - math.cos(a))))
for wdt, val in [(14, 255)]:
    for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
        edge = min(1, (1 - abs((xa - cx) / (r * math.sin(0.21)))) * 3)  # taper the ends
        sd.line([(xa, ya), (xb, yb)], fill=round(val * edge), width=max(2, round(wdt * edge)))
swfill = Image.new('RGB', (TW, TH), (255, 200, 90))
# glow
glow_c = Image.new('RGB', (TW, TH), (255, 170, 60)); glow_b = Image.new('RGB', (TW, TH), (90, 190, 255))
g1 = ImageChops.add(mask, sw).filter(ImageFilter.GaussianBlur(26)).point(lambda v: min(255, v * 1.1))
g2 = mask.filter(ImageFilter.GaussianBlur(9)).point(lambda v: min(255, v * 0.9))
out = Image.new('RGBA', (TW, TH), (0, 0, 0, 0))
out = Image.alpha_composite(out, Image.merge('RGBA', (*glow_c.split(), g1.point(lambda v: v * 0.55))))
out = Image.alpha_composite(out, Image.merge('RGBA', (*glow_b.split(), g2.point(lambda v: v * 0.6))))
edge = mask.filter(ImageFilter.MaxFilter(5))
out = Image.alpha_composite(out, Image.merge('RGBA', (*Image.new('RGB', (TW, TH), (40, 24, 6)).split(), edge.point(lambda v: v * 0.7))))
out = Image.alpha_composite(out, Image.merge('RGBA', (*fill.split(), mask)))
out = Image.alpha_composite(out, Image.merge('RGBA', (*swfill.split(), sw)))
out = out.crop(out.getbbox())
out.save(OUT + 'title-logo.png', optimize=True)

# previews
pv = Image.new('RGB', (1600, 1300), (20, 26, 34)); pd = ImageDraw.Draw(pv)
pv.paste(banner.resize((960, 540)), (0, 0))
pv.paste(Image.open(OUT + 'icon-1024.png').resize((300, 300)), (980, 0))
pv.paste(Image.open(OUT + 'icon-580x470.png').resize((290, 235)), (1300, 0))
t = out.copy(); t.thumbnail((620, 200)); sky = cover(scene, 640, 220, 0.5, 0.45); sky.paste(t, ((640 - t.width) // 2, (220 - t.height) // 2), t); pv.paste(sky, (960, 320))
pv.paste(Image.open(OUT + 'banner-2048x370.png').convert('RGB').resize((1600, 289)), (0, 560))
pv.paste(Image.open(OUT + 'featured-banner-2048x500.png').convert('RGB').resize((1600, 390)), (0, 870))
pv.save('sq-preview.jpg', quality=85)
print('ok', out.size)
