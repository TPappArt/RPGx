"""Round 30 (the regions in a loop, the story following it): the loading screen's story road and its pins, drawn again in
the story's new order, and its region labels with the regions' levels as they are now (combat_data.json).

    python3 tools/web_preview/art/make_route30.py     (after content/loop30.js; edits page.html's #loading in place)

The road runs through the story's stops in order (a smooth curve through them); each pin pops up as the drawn line
reaches it (the line draws over 9 s with the page's easing, 2600 units of dash).
"""
import json, pathlib, re

HERE = pathlib.Path(__file__).resolve().parent
PAGE = HERE.parent / 'page.html'
CD = json.load(open(HERE.parent / 'combat_data.json'))
V = json.load(open(HERE / 'vista.json'))
W = CD['world']
PLACES = {p['id']: p for p in W['home'] + W['places']}
def at(pid):
    if pid in CD['dungeons']:
        m = CD['dungeons'][pid]['mouth']['enter']; x, z = m[0], m[2]
    else:
        x, z = PLACES[pid]['pos']
    return ((x - V['x0']) / (V['x1'] - V['x0']) * 1000, (z - V['z0']) / (V['z1'] - V['z0']) * 695.2)

# the story's stops, in its order now: [place, pin label or None, pin kind]
STOPS = [('dig_camp', 'The Dig Camp', 'start'), ('hollow_city', None, ''), ('stillwater', 'Stillwater', ''),
         ('fr_tidemark', 'Tidemark', 'crown'), ('fr_bellkite_crags_ancient_site_1', 'The Crags', ''), ('cinderhold', 'Cinderhold', ''),
         ('sunthread_caravan', 'The Caravan', ''), ('fr_brightwater', 'Brightwater', 'crown'), ('fr_sunken_sands_ancient_site_1', 'The Sands', ''),
         ('fr_ashen_marches_ancient_site_1', 'The Black Stone', ''), ('the_rift', 'The Sealed Rift', 'rift')]
P = [at(s[0]) for s in STOPS]
# a smooth curve through them (Catmull-Rom as cubic Beziers)
segs, d = [], f'M{P[0][0]:.1f} {P[0][1]:.1f}'
for i in range(len(P) - 1):
    p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
    c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
    c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
    segs.append((p1, c1, c2, p2))
    d += f' C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
def bez(s, t):
    a, b, c, e = s
    return tuple((1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * e[k] for k in range(2))
# the length along the road to each stop
lens, total = [0.0], 0.0
for s in segs:
    prev, L = s[0], 0.0
    for k in range(1, 61):
        q = bez(s, k / 60); L += ((q[0] - prev[0]) ** 2 + (q[1] - prev[1]) ** 2) ** 0.5; prev = q
    total += L; lens.append(total)
assert total < 2600, f'the road is {total:.0f} long: more than the 2600 the page draws'
# when the line reaches a point: the page's easing cubic-bezier(.45,.05,.3,1) over 9 s from 0.4 s, inverted
def ease_y(u): return 3 * (1 - u) ** 2 * u * 0.05 + 3 * (1 - u) * u * u * 1 + u ** 3
def ease_x(u): return 3 * (1 - u) ** 2 * u * 0.45 + 3 * (1 - u) * u * u * 0.3 + u ** 3
def when(frac):
    lo, hi = 0.0, 1.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if ease_y(mid) < frac: lo = mid
        else: hi = mid
    return 0.4 + 9 * ease_x((lo + hi) / 2)
pins = []
for (pid, label, kind), (u, v), L in zip(STOPS, P, lens):
    if not label: continue
    delay = 0.6 if kind == 'start' else when(L / 2600) + 0.1
    cls = 'ld-pin' + (f' {kind}' if kind else '')
    pins.append(f'      <span class="{cls}" style="left:{u / 10:.1f}%;top:{v / 6.952:.1f}%;--d:{delay:.1f}s"><i></i><b>{label}</b></span>')

html = PAGE.read_text()
n = 0
def road(m):
    global n; n += 1
    return f'{m.group(1)}{d}"'
html = re.sub(r'(<path class="ld-road (?:dots|glow|line)" d=")[^"]*"', road, html)
assert n == 3, n
html, k = re.subn(r'(      <span class="ld-pin[^"]*" style="[^"]*"><i></i><b>[^<]*</b></span>\n)+', '\n'.join(pins) + '\n', html, count=1)
assert k == 1
# the region labels' levels
AREAS = {a['name']: a['levels'] for a in W['areas']}
def lab(m):
    lv = AREAS.get(m.group(2))
    return m.group(0) if not lv else f'{m.group(1)}{m.group(2)}<small>levels {lv[0]}-{lv[1]}</small>'
html = re.sub(r'(<span class="ld-region"[^>]*>)([^<]+)<small>levels \d+-\d+</small>', lab, html)
PAGE.write_text(html)
print(f'the story road: {len(STOPS)} stops, {total:.0f} long; {len(pins)} pins; region levels from the data')
