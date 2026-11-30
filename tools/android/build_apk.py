"""Round 27 (owner, 2026-11-30: "also give me an apk for this"): the Lab as an Android app.

    python3 tools/web_preview/build.py --offline          (the game as one page, with nothing to fetch)
    python3 tools/android/build_apk.py <tools folder>     -> tools/android/build/Wakelands-Lab.apk

The app is one screen: a WebView showing the offline page from inside the app (app/: the manifest, the screen in smali,
the name and theme). Built without the Android SDK, with two tools you download into <tools folder> (not kept in git):
  apktool.jar            https://github.com/iBotPeaches/Apktool/releases (2.10.0)
  uber-apk-signer.jar    https://github.com/patrickfav/uber-apk-signer/releases (1.3.0)
It is signed with uber-apk-signer's own debug key: the same key every time, so a newer build installs over an older one
and the save slots on the phone stay. (For a store release it needs a real key, made then and never put in git.)
"""
import pathlib, shutil, subprocess, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent
WEB = HERE.parent / 'web_preview'
TOOLS = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else HERE / 'tools')
OUT = HERE / 'build'
ICONS = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}


def main():
    page = WEB / 'build' / 'RPGx_Lab_offline.html'
    if not page.exists():
        sys.exit('build the offline page first: python3 tools/web_preview/build.py --offline')
    for t in ('apktool.jar', 'uber-apk-signer.jar'):
        if not (TOOLS / t).exists():
            sys.exit(f'{TOOLS / t} is missing (see the top of this file)')
    OUT.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        app = pathlib.Path(tmp) / 'app'
        shutil.copytree(HERE / 'app', app)
        (app / 'assets').mkdir()
        shutil.copy(page, app / 'assets' / 'index.html')
        for d, s in ICONS.items():
            (app / 'res' / f'mipmap-{d}').mkdir(parents=True)
            shutil.copy(WEB / 'art' / f'icon-{s}.png', app / 'res' / f'mipmap-{d}' / 'ic_launcher.png')
        unsigned = pathlib.Path(tmp) / 'wakelands-unsigned.apk'
        subprocess.run(['java', '-jar', str(TOOLS / 'apktool.jar'), 'b', str(app), '-o', str(unsigned), '--use-aapt2'], check=True)
        signed = pathlib.Path(tmp) / 'signed'
        subprocess.run(['java', '-jar', str(TOOLS / 'uber-apk-signer.jar'), '--apks', str(unsigned), '--out', str(signed)], check=True)
        apk = next(signed.glob('*.apk'))
        dst = OUT / 'Wakelands-Lab.apk'
        shutil.copy(apk, dst)
        print(dst, dst.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
