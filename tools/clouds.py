# Bakes the cumulus cloud sprites (xr/assets/tex/cumulus0-5.png): billowy fractal density with flat bases,
# lit from above with self-shadowing (light marched through the density), soft wispy edges.
import numpy as np, cv2, sys
N = 768
rng = np.random.default_rng(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N

def fbm(seed, octaves=6, base=4):
    r = np.random.default_rng(seed); acc = np.zeros((N, N), np.float32); amp = 1.0; tot = 0
    for o in range(octaves):
        s = base * 2 ** o
        g = r.random((s + 1, s + 1)).astype(np.float32)
        acc += amp * cv2.resize(g, (N, N), interpolation=cv2.INTER_CUBIC); tot += amp; amp *= 0.55
    return acc / tot

def cloud(i):
    r = np.random.default_rng(100 + i)
    d = np.zeros((N, N), np.float32)
    base_y = 0.72 + r.random() * 0.03
    width = 0.2 + r.random() * 0.07
    tall = 0.2 + r.random() * 0.16
    # many cauliflower puffs on a dome: big in the middle, smaller to the sides, sitting on a flat base
    for k in range(70 + r.integers(0, 30)):
        u = float(np.clip(r.normal(0, 0.6), -1.6, 1.6))
        cx = 0.5 + u * width
        hmax = max(0.0, 1 - (u / 1.7) ** 2) ** 0.7 * tall
        rad = 0.025 + r.random() * 0.04 + hmax * 0.12
        cy = base_y - rad * 0.6 - hmax * r.random() ** 0.7
        d += np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (rad * rad)) * 2.6) * (0.7 + 0.5 * r.random())
    n1 = fbm(10 + i * 7, octaves=4, base=6)
    n2 = np.abs(fbm(30 + i * 3, octaves=5, base=10) - 0.5) * 2      # billows
    d = np.clip(d, 0, 1.5) * (0.65 + 0.6 * n1) - 0.42 + 0.22 * (1 - n2)
    d *= 1 - np.clip((yy - base_y) / 0.018, 0, 1)                       # flat underside
    d = np.clip(d, 0, None)
    edge = np.clip(np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)) / 0.08, 0, 1)
    d *= edge
    dens = d * 7.0
    # surface normal from the blurred density: lambert light from above-left gives the cauliflower shading
    b = cv2.GaussianBlur(dens, (0, 0), 9)
    gx = cv2.Sobel(b, cv2.CV_32F, 1, 0, ksize=5); gy = cv2.Sobel(b, cv2.CV_32F, 0, 1, ksize=5)
    nz = np.full_like(gx, 7.0); L = np.sqrt(gx * gx + gy * gy + nz * nz)
    nx, ny, nz = -gx / L, -gy / L, nz / L
    lx, ly, lz = -0.35, -0.8, 0.48
    lam = np.clip(nx * lx + ny * ly + nz * lz, 0, 1)
    # self-shadowing: march the density towards the light
    depth = np.zeros_like(d); sh = dens.copy()
    for s_ in range(1, 45):
        sh = np.roll(sh, (4, 2), axis=(0, 1)); sh[:4, :] = 0; sh[:, :2] = 0
        depth += sh * 0.006
    shadow_t = np.exp(-depth * 0.9)
    vert = np.clip((base_y - yy) / max(0.05, tall + 0.08), 0, 1) ** 0.6     # tops in sun, bases in shade
    light = np.clip(0.06 + 0.5 * lam ** 1.5 * shadow_t + 0.55 * vert * (0.4 + 0.6 * shadow_t), 0, 1)
    alpha = (1 - np.exp(-dens * 0.75)) * 1.04
    hl = light[..., None]
    dark = np.array([0.47, 0.52, 0.62], np.float32); lit = np.array([1.0, 0.99, 0.96], np.float32)
    col = dark * (1 - hl) + lit * hl
    belly = np.clip((yy - (base_y - 0.12)) / 0.12, 0, 1)[..., None]
    col = col * (1 - 0.18 * belly)
    col = np.clip(col, 0, 1)
    a = np.clip(cv2.GaussianBlur(alpha, (0, 0), 1.0), 0, 1)
    out = np.dstack([col[..., 2], col[..., 1], col[..., 0], a])
    cv2.imwrite(f'xr/assets/tex/skycloud{i}.png', (out * 255).astype(np.uint8))

for i in range(6): cloud(i)
print('ok')
