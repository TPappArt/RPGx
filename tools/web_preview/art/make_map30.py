"""Round 30 (owner, 2026-12-01: "show on map cities, travel stones, dungeons and quests you already took, and where to go.
put fog of war on the map"): the world map's picture, painted clean from the land itself: the kinds of land, woods,
heights and snow, the water by its depth (a light shore, the deep water dark, the line where it gets too deep), rivers,
roads and the regions' borders. No names and no marks: the page draws those over it (app.js drawWorldMap), only for the
places you have found, and the fog of war over the land you have not seen.

    python3 tools/web_preview/art/make_map30.py     (after content/water30.js; writes art/map30.webp and puts it in
                                                      data/world.json as frontier.map, replacing the old painted map)
"""
import base64, json, pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = pathlib.Path(__file__).resolve().parent
WJ = HERE.parent / 'data' / 'world.json'
W = json.load(open(WJ))
CD = json.load(open(HERE.parent / 'combat_data.json'))
F = W['frontier']; T = F['terrain']; FM = CD['world']['frontier']
nx, nz, cell = T['nx'], T['nz'], T['cell']
x0, z0 = T['x0'] + F['offset'][0], T['z0'] + F['offset'][1]
shape = (nz + 1, nx + 1)
b = lambda s: np.frombuffer(base64.b64decode(s), dtype=np.uint8)
h = np.frombuffer(base64.b64decode(T['h']), dtype='<i2').astype(np.float32).reshape(shape) / 10
bsr = b(T['bs']).reshape(shape)
bs = bsr & 15
seg = bsr >> 4
lake = b(T['lake']).reshape(shape)
flags = b(T['flags']).reshape(shape)
depth_dm = b(T['depth']).reshape(shape).astype(np.float32) if 'depth' in T else None
sea = T['sea']

S = 1680 / (nx + 1)                                   # pixels per grid corner (as the loading screen's picture)
OW, OH = int(round((nx + 1) * S)), int(round((nz + 1) * S))
MPP = cell / S                                        # metres a pixel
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
rng = np.random.default_rng(30)
def noise(scale, amp):
    n = rng.standard_normal((max(2, OH // scale), max(2, OW // scale))).astype(np.float32)
    return np.asarray(Image.fromarray(n, 'F').resize((OW, OH), Image.BICUBIC), dtype=np.float32) * amp

H = up(h)
# ---- the land (as the loading screen's picture, a touch flatter and lighter: a map to read, not a painting)
pal = np.array([bm['colour'] for bm in T['biomes']], np.float32)
col = pal[bs]
col = np.stack([up(col[..., c], Image.BILINEAR) for c in range(3)], -1)
col = np.stack([blur(col[..., c], 7) for c in range(3)], -1)
grove = up((flags & 4 > 0).astype(np.float32), Image.BILINEAR)
foul = up((flags & 16 > 0).astype(np.float32), Image.BILINEAR)
salt = up((flags & 32 > 0).astype(np.float32), Image.BILINEAR)
wash = noise(90, 0.06) + noise(28, 0.04) + noise(6, 0.03)
col = col * (1 + wash[..., None])
col = col * (1 - 0.3 * grove[..., None]) + np.array([20, 44, 18], np.float32) * 0.3 * grove[..., None]
dapple = np.clip(noise(3, 1.0), -1, 1)
col = col * (1 + 0.10 * grove[..., None] * dapple[..., None])
col = col * (1 - 0.42 * foul[..., None]) + np.array([96, 70, 120], np.float32) * 0.42 * foul[..., None]
col = col * (1 - 0.38 * salt[..., None]) + np.array([236, 228, 206], np.float32) * 0.38 * salt[..., None]
hi = np.clip((H - 55) / 60, 0, 1)
col = col * (1 - 0.45 * hi[..., None]) + np.array([140, 134, 128], np.float32) * 0.45 * hi[..., None]
Hs = blur(H, 1.5)
dz_, dx_ = np.gradient(Hs * 2.8, MPP)
nrm = np.sqrt(dx_ * dx_ + dz_ * dz_ + 1)
L = np.array([-0.55, -0.55, 0.63]); L = L / np.linalg.norm(L)
shade = (-dx_ * L[0] - dz_ * L[1] + L[2]) / nrm
light = 0.62 + 0.62 * np.clip(shade, 0, 1.3)
col = col * light[..., None]
snow = np.clip((H - 128) / 34, 0, 1) * np.clip(0.75 + 0.6 * blur(noise(14, 1.0), 6), 0, 1) * np.clip(0.55 + 0.6 * shade, 0, 1)
col = col * (1 - 0.7 * snow[..., None]) + np.array([234, 238, 242], np.float32) * 0.7 * snow[..., None]

# ---- water by its depth: the shore light, the deep water dark, a fine line where it gets too deep
wetc = (lake > 0).astype(np.float32)
hub = F.get('hub')
if hub:
    jj, ii = np.mgrid[0:nz + 1, 0:nx + 1]
    wetc[np.hypot(x0 + ii * cell - hub[0], z0 + jj * cell - hub[1]) < hub[2] + cell] = 0
if depth_dm is None:
    dep = np.where(wetc > 0, 1.0, 0.0).astype(np.float32)
else:
    dep = depth_dm / 10
D = up(dep, Image.BILINEAR)
wet = blur(up(wetc, Image.BILINEAR), 2.2)
m = np.clip((wet - 0.5) * 6, 0, 1)                   # 1 in the water
t_sh = np.clip((D - 0.25) / 0.9, 0, 1)                # the shore: light to mid
t_dp = np.clip((D - 1.25) / 2.0, 0, 1)                # past the wading depth: mid to dark
shore_c, mid_c, deep_c = np.array([96, 168, 160], np.float32), np.array([52, 118, 130], np.float32), np.array([20, 56, 82], np.float32)
wcol = shore_c * (1 - t_sh[..., None]) + mid_c * t_sh[..., None]
wcol = wcol * (1 - t_dp[..., None]) + deep_c * t_dp[..., None]
wcol = wcol * (1 + 0.035 * noise(40, 1.0)[..., None])
img = col * (1 - m[..., None]) + wcol * m[..., None]
# the line where it gets too deep: a faint pale dotted contour
deepm = (D > 1.25).astype(np.uint8) * 255
dl = np.asarray(Image.fromarray(deepm).filter(ImageFilter.FIND_EDGES), np.float32) / 255
yy, xx = np.mgrid[0:OH, 0:OW]
dots = ((xx + yy) % 5 < 3).astype(np.float32)
dl = np.clip(dl * dots, 0, 1) * m
img = img * (1 - 0.35 * dl[..., None]) + np.array([200, 232, 236], np.float32) * 0.35 * dl[..., None]
# the coast: a dark line, and a pale band of surf just off it
edge = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(0.9)), np.float32) / 255
inner = np.clip(np.asarray(Image.fromarray(((1 - m) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)), np.float32) / 255, 0, 1) * m
img = img + np.array([210, 236, 226], np.float32) * (0.14 * inner)[..., None]
img = img * (1 - 0.42 * np.clip(edge * 3, 0, 1))[..., None]

# ---- rivers, roads and the regions' borders, drawn at twice the size and shrunk (smooth edges)
SS = 2
over = Image.new('RGBA', (OW * SS, OH * SS), (0, 0, 0, 0))
dr = ImageDraw.Draw(over)
P = lambda x, z: ((x - x0) / MPP * SS, (z - z0) / MPP * SS)
for r in FM.get('rivers', []):
    pts = [P(x, z) for x, z in r['points']]
    dr.line(pts, fill=(30, 70, 84, 150), width=max(6, int(r.get('width', 2.5) / MPP * SS * 1.8)) + 2, joint='curve')
    dr.line(pts, fill=(78, 158, 186, 245), width=max(5, int(r.get('width', 2.5) / MPP * SS * 1.8)), joint='curve')
for r in FM.get('roads', []):
    pts = [P(x, z) for x, z in (r['points'] if isinstance(r, dict) else r)]
    trail = isinstance(r, dict) and r.get('kind') == 'trail'
    dr.line(pts, fill=(48, 34, 18, 120), width=(4 if trail else 6) * SS // 2 + 2, joint='curve')
for r in FM.get('roads', []):
    pts = [P(x, z) for x, z in (r['points'] if isinstance(r, dict) else r)]
    trail = isinstance(r, dict) and r.get('kind') == 'trail'
    dr.line(pts, fill=(222, 200, 150, 200) if trail else (238, 218, 168, 235), width=(2 if trail else 3) * SS // 2 + 1, joint='curve')
over = over.resize((OW, OH), Image.LANCZOS)
ov = np.asarray(over, np.float32)
a = ov[..., 3:4] / 255
img = img * (1 - a) + ov[..., :3] * a
# borders: where the region changes from one corner to the next (on land), as a pale dotted line with a dark edge
segu = np.asarray(Image.fromarray(seg.astype(np.uint8)).resize((OW, OH), Image.NEAREST))
segu = np.asarray(Image.fromarray(segu).filter(ImageFilter.ModeFilter(9)))
bd = np.zeros((OH, OW), bool)
land = segu != 15
bd[:, 1:] |= (segu[:, 1:] != segu[:, :-1]) & land[:, 1:] & land[:, :-1]          # (two regions meet: not the coast)
bd[1:, :] |= (segu[1:, :] != segu[:-1, :]) & land[1:, :] & land[:-1, :]
bd &= np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) < 60
bdf = np.asarray(Image.fromarray(bd.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.6)), np.float32) / 255
dash = (((xx // 4) + (yy // 4)) % 3 != 0).astype(np.float32)
halo = np.asarray(Image.fromarray((bdf * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
img = img * (1 - 0.22 * halo[..., None])
img = img * (1 - 0.6 * (bdf * dash)[..., None]) + np.array([246, 238, 220], np.float32) * 0.6 * (bdf * dash)[..., None]

# ---- the open sea darkens a little toward the picture's edge
v = np.clip(np.hypot((xx / OW - 0.5) / 0.7, (yy / OH - 0.5) / 0.68), 0, 1.4)
vig = np.clip(1.08 - v ** 2.6 * 0.5, 0.55, 1)
img = img * (1 - (1 - vig) * m)[..., None]
img = np.clip(img, 0, 255).astype(np.uint8)
im = Image.fromarray(img, 'RGB').filter(ImageFilter.SMOOTH)
out = HERE / 'map30.webp'
im.save(out, 'WEBP', quality=84, method=6)
# (put it in the file's text as it is: the rest of world.json stays byte for byte as the content scripts wrote it)
import re
text = WJ.read_text()
new = '"map":"data:image/webp;base64,' + base64.b64encode(out.read_bytes()).decode() + '"'
text, n = re.subn(r'"map":"data:image/[a-z]+;base64,[A-Za-z0-9+/=]*"', lambda _m: new, text)
assert n == 1, n
WJ.write_text(text)
print('map30.webp', OW, 'x', OH, out.stat().st_size // 1024, 'KB')
