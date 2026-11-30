"""Round 27: the page's fonts, cut down to the letters a European game needs and kept here, so the page (and the Android
app) needs no font server. From google/fonts (all SIL Open Font License; the licences are beside them).

    python3 tools/web_preview/fonts/make_fonts.py <a checkout of github.com/google/fonts>

Makes cinzel.woff (titles, every weight 400-900), barlow-500/600/700.woff (everything else), mono-500.woff (numbers).
"""
import pathlib, shutil, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

GF = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent
TEXT = ''.join(chr(c) for c in list(range(0x20, 0x7F)) + list(range(0xA0, 0x180))) + '‐‑–—‘’‚“”„•…′″‹›€−×÷→←↑↓·✓✗★☆◆◇▸▾'


def cut(src, dst, wght=None):
    f = TTFont(src)
    if wght is not None and 'fvar' in f:
        f = instancer.instantiateVariableFont(f, {'wght': wght})
    opts = subset.Options()
    opts.flavor = 'woff'
    opts.layout_features = ['kern', 'liga', 'lnum', 'pnum', 'tnum', 'case', 'cpsp']
    opts.name_IDs = ['*']
    s = subset.Subsetter(opts)
    s.populate(text=TEXT)
    s.subset(f)
    f.flavor = 'woff'
    f.save(OUT / dst)
    print(dst, (OUT / dst).stat().st_size // 1024, 'KB')


cut(GF / 'ofl/cinzel/Cinzel[wght].ttf', 'cinzel.woff')
for w, name in [(500, 'Medium'), (600, 'SemiBold'), (700, 'Bold')]:
    cut(GF / f'ofl/barlowsemicondensed/BarlowSemiCondensed-{name}.ttf', f'barlow-{w}.woff')
cut(GF / 'ofl/jetbrainsmono/JetBrainsMono[wght].ttf', 'mono-500.woff', wght=500)
for fam, d in [('cinzel', 'cinzel'), ('barlow', 'barlowsemicondensed'), ('mono', 'jetbrainsmono')]:
    shutil.copy(GF / 'ofl' / d / 'OFL.txt', OUT / f'OFL-{fam}.txt')
