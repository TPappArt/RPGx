"""Round 27 (owner, 2026-11-30: "loading screen needs to be a nice map and animation"): a painted picture of the Frontier
from the land itself (heights, water, kinds of land, woods, roads), for the loading screen and the start menu.

    python3 tools/web_preview/art/make_vista.py      -> art/vista.webp (and vista.json: the picture's edges in metres)

The page puts the names, the story's route, the capitals and the Rift over it (page.html, #loading).
"""
import base64, json, pathlib
import numpy as np
from PIL import Image, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
W = json.load(open(HERE.parent / 'data' / 'world.json'))
F = W['frontier']; T = F['terrain']
nx, nz, cell = T['nx'], T['nz'], T['cell']
x0, z0 = T['x0'] + F['offset'][0], T['z0'] + F['offset'][1]
shape = (nz + 1, nx + 1)
b = lambda s: np.frombuffer(base64.b64decode(s), dtype=np.uint8)
h = np.frombuffer(base64.b64decode(T['h']), dtype='<i2').astype(np.float32).reshape(shape) / 10
bs = (b(T['bs']) & 15).reshape(shape)
lake = b(T['lake']).reshape(shape)
flags = b(T['flags']).reshape(shape)
levels = T['lakes']; sea = T['sea']
wl = np.full(shape, np.nan, np.float32)
wl[lake == 255] = sea
for i, lv in enumerate(levels):
    wl[lake == i + 1] = lv

S = 1680 / (nx + 1)                                   # pixels per grid corner
OW, OH = int(round((nx + 1) * S)), int(round((nz + 1) * S))
def up(a, mode=Image.BICUBIC):
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((OW, OH), mode), dtype=np.float32)


def _box(a, r, axis):
    if r < 1: return a
    pad = [(0, 0)] * a.ndim; pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis); lo = np.take(c, np.arange(0, n), axis=axis)
    return ((hi - lo) / (2 * r + 1)).astype(np.float32)
def blur(a, sigma):
    r = max(1, int(round(sigma * 0.95)))
    for _ in range(3):
        a = _box(_box(a, r, 0), r, 1)
    return a

rng = np.random.default_rng(27)
def noise(scale, amp):
    n = rng.standard_normal((max(2, OH // scale), max(2, OW // scale))).astype(np.float32)
    return up_any(n, OW, OH) * amp
def up_any(a, w, hh):
    return np.asarray(Image.fromarray(a, 'F').resize((w, hh), Image.BICUBIC), dtype=np.float32)

H = up(h)
# the colour of the land: each corner its kind's colour, warmed and deepened, blended smoothly
pal = np.array([bm['colour'] for bm in T['biomes']], np.float32)
col = pal[bs]                                                         # (nz+1, nx+1, 3)
col = np.stack([up(col[..., c], Image.BILINEAR) for c in range(3)], -1)
col = np.stack([blur(col[..., c], 9) for c in range(3)], -1)
grove = up((flags & 4 > 0).astype(np.float32), Image.BILINEAR)
foul = up((flags & 16 > 0).astype(np.float32), Image.BILINEAR)
salt = up((flags & 32 > 0).astype(np.float32), Image.BILINEAR)
road = up((flags & 2 > 0).astype(np.float32), Image.BILINEAR)
# painterly variety: broad washes and a fine grain
wash = noise(90, 0.07) + noise(28, 0.05) + noise(6, 0.035)
col = col * (1 + wash[..., None])
col = col * (1 - 0.32 * grove[..., None]) + np.array([18, 40, 16], np.float32) * 0.32 * grove[..., None]
dapple = np.clip(noise(3, 1.0), -1, 1)
col = col * (1 + 0.10 * grove[..., None] * dapple[..., None])
col = col * (1 - 0.45 * foul[..., None]) + np.array([96, 70, 120], np.float32) * 0.45 * foul[..., None]
col = col * (1 - 0.4 * salt[..., None]) + np.array([236, 228, 206], np.float32) * 0.4 * salt[..., None]
# high ground goes grey and pale, the peaks to snow
hi = np.clip((H - 55) / 60, 0, 1)
col = col * (1 - 0.5 * hi[..., None]) + np.array([138, 132, 126], np.float32) * 0.5 * hi[..., None]
# light from the north-west (north is up: rows grow southward), the heights exaggerated
Hs = blur(H, 1.5)
dz_, dx_ = np.gradient(Hs * 3.2, cell / S)
nrm = np.sqrt(dx_ * dx_ + dz_ * dz_ + 1)
L = np.array([-0.55, -0.55, 0.63]); L = L / np.linalg.norm(L)
shade = (-dx_ * L[0] - dz_ * L[1] + L[2]) / nrm
light = 0.55 + 0.75 * np.clip(shade, 0, 1.3)
col = col * light[..., None]
snow = np.clip((H - 128) / 34, 0, 1) * np.clip(0.75 + 0.6 * blur(noise(14, 1.0), 6), 0, 1) * np.clip(0.55 + 0.6 * shade, 0, 1)
col = col * (1 - 0.7 * snow[..., None]) + np.array([232, 236, 240], np.float32) * 0.7 * snow[..., None]
# water: shallow teal to deep blue, the coast dark with a pale ring of surf
WLv = up(np.nan_to_num(wl, nan=-999), Image.BILINEAR)
wet = up((~np.isnan(wl)).astype(np.float32), Image.BILINEAR)
depth = np.clip((np.where(WLv > -900, WLv, sea) - H) / 9, 0, 1)
shallow, deep = np.array([58, 126, 132], np.float32), np.array([18, 52, 72], np.float32)
wcol = shallow * (1 - depth[..., None]) + deep * depth[..., None]
wcol = wcol * (1 + 0.04 * noise(40, 1.0)[..., None])
wet = blur(wet, 3.5)
m = np.clip((wet - 0.5) * 5, 0, 1)
img = col * (1 - m[..., None]) + wcol * m[..., None]
edge = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(1.2)), np.float32) / 255
surf = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7)), np.float32) / 255
ring = np.clip(surf - m, 0, 1) * 0                      # (land side: none)
seaRing = np.clip(m - np.asarray(Image.fromarray(((1 - m) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), np.float32) / 255 * 0, 0, 1)
inner = np.clip(np.asarray(Image.fromarray(((1 - m) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32) / 255, 0, 1) * m
img = img + np.array([200, 230, 220], np.float32) * (0.16 * inner)[..., None]
img = img * (1 - 0.38 * np.clip(edge * 3, 0, 1))[..., None]
# roads: faint pale tracks
img = img * (1 - 0.18 * road[..., None]) + np.array([228, 206, 160], np.float32) * 0.18 * road[..., None]
# the open sea fades to night at the edges (the picture sits in the dark of the loading screen)
yy, xx = np.mgrid[0:OH, 0:OW].astype(np.float32)
v = np.clip(np.hypot((xx / OW - 0.5) / 0.62, (yy / OH - 0.5) / 0.6), 0, 1.4)
vig = np.clip(1.15 - v ** 2.2 * 0.85, 0.12, 1)
img = img * vig[..., None]
img = img + np.array([6, 16, 18], np.float32) * (1 - vig[..., None])
img = np.clip(img, 0, 255).astype(np.uint8)
im = Image.fromarray(img, 'RGB').filter(ImageFilter.SMOOTH_MORE)
im.save(HERE / 'vista.webp', 'WEBP', quality=78, method=6)
x1, z1 = x0 + nx * cell, z0 + nz * cell
json.dump({'x0': round(x0, 2), 'z0': round(z0, 2), 'x1': round(x1, 2), 'z1': round(z1, 2), 'w': OW, 'h': OH}, open(HERE / 'vista.json', 'w'))
print('vista.webp', OW, 'x', OH, (HERE / 'vista.webp').stat().st_size // 1024, 'KB')
