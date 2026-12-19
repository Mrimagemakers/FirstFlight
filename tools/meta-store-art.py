# Meta Horizon Store art from the key-art poster and the in-game stills. Run from the project folder:
#   python3 tools/meta-store-art.py OUT_DIR STILLS_DIR
# STILLS_DIR holds <clip>/f0000.jpg at 2560x1440 (node tools/hero-clips.mjs still, W=2560 H=1440).
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

out, stills = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
P = cv2.imread('store/sidequest/poster/first-flight-poster.png', cv2.IMREAD_COLOR)
inner = P[22:-22, 22:-22]                     # without the poster's gold frame
title = Image.open('store/sidequest/title-logo.png').convert('RGBA')

def up(img, w, h):
    big = cv2.resize(img, (w, h), interpolation=cv2.INTER_LANCZOS4)
    blur = cv2.GaussianBlur(big, (0, 0), 1.2)
    return cv2.addWeighted(big, 1.35, blur, -0.35, 0)   # light sharpen after the upscale

def crop(x0, y0, w, h):
    return inner[y0:y0 + h, x0:x0 + w]

def with_title(img, width_frac, top_frac, shade_h=0.32):
    im = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB)).convert('RGBA')
    W, H = im.size
    sh = int(H * shade_h)
    a = (np.linspace(1, 0, sh) ** 1.4 * 150).astype(np.uint8)
    band = np.zeros((sh, W, 4), np.uint8); band[..., 0:3] = (10, 24, 44); band[..., 3] = a[:, None]
    im.alpha_composite(Image.fromarray(band, 'RGBA'), (0, 0))
    t = title.resize((int(W * width_frac), int(title.height * W * width_frac / title.width)), Image.LANCZOS)
    im.alpha_composite(t, ((W - t.width) // 2, int(H * top_frac)))
    return im.convert('RGB')

STRIP = 1180  # keep above the poster's bottom panels (inner coordinates)
# landscape 16:9: plane over the coast, title across the top (inside the safe area)
w = 1580; h = round(w * 9 / 16)
with_title(up(crop(470, STRIP - h, w, h), 2560, 1440), 0.58, 0.05).save(out / 'cover-landscape-2560x1440.png')
# hero 10:3
w = 2484; h = round(w * 3 / 10)
with_title(up(crop(0, STRIP - h - 40, w, h), 3000, 900), 0.46, 0.05, 0.4).save(out / 'hero-cover-3000x900.png')
# square
s = 868
with_title(up(crop(860, STRIP - s, s, s), 1440, 1440), 0.80, 0.05, 0.3).save(out / 'cover-square-1440x1440.png')
# portrait 7:10
h = 868; w = round(h * 0.7)
with_title(up(crop(1010, STRIP - h, w, h), 1008, 1440), 0.88, 0.05, 0.28).save(out / 'cover-portrait-1008x1440.png')
# icon 512, solid with square corners
Image.open('store/sidequest/icon-1024.png').convert('RGB').resize((512, 512), Image.LANCZOS).save(out / 'icon-512.png')
# transparent logo
title.save(out / 'logo-transparent.png')
# screenshots: real in-game frames
for i, k in enumerate(['bay', 'himalaya', 'canyon', 'arctic', 'alpine'], 1):
    Image.open(stills / k / 'f0000.jpg').convert('RGB').resize((2560, 1440)).save(out / f'screenshot-{i}-{k}-2560x1440.png')
print('ok')
