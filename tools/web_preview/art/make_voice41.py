"""Round 41 (41b): the narrator's voice. Reads the lines (combat_data.json `intro.lines`, `narrator.keys.*.lines`), speaks
each with Kokoro (an open text-to-speech model) and writes them small (Opus, 28 kbit/s) into data/voice41.json as
{id: base64}, with `_` (each line's key: the voice, its settings and the words; a line already made with the same key is
kept) and `_meta` (the settings, for tests/round41.js).

Round 41b (owner, 2026-12-19: "the voice is a biy forced"): no more deepening (the pitch shift made it sound put on);
instead a voice that is low by nature (two of Kokoro's British men mixed: bm_fable 65%, bm_lewis 35%), at an easy pace,
each sentence spoken on its own with a real pause after it (longer after "..."), a gentle compressor and a small room.

    pip install kokoro-onnx soundfile
    (the model: kokoro-v1.0.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0)
    python3 tools/web_preview/art/make_voice41.py <folder with the model files> [--again]
"""
import base64, hashlib, json, pathlib, re, subprocess, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent.parent
OUT = HERE / 'data' / 'voice41.json'
VOICE = 'bm_fable:0.65+bm_lewis:0.35'
SPEED = 0.95
PAUSES = 'sentence:0.36,ellipsis:0.6'
# a little warmth and presence, even but not squeezed, a small room, -17 LUFS
CHAIN = ('highpass=f=60,equalizer=f=160:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1.4:g=1.5,'
         'acompressor=threshold=-20dB:ratio=2:attack=12:release=220,apad=pad_dur=0.4,'
         'aecho=0.8:0.35:38|76:0.1|0.05,loudnorm=I=-17:TP=-1.5:LRA=11')


def lines():
    D = json.loads((HERE / 'combat_data.json').read_text())
    out = dict(D['intro']['lines'])
    for k in D['narrator']['keys'].values():
        out.update(k['lines'])
    return out


def key_of(text):
    return hashlib.sha1(f'{VOICE}|{SPEED}|{PAUSES}|{CHAIN}|{text}'.encode()).hexdigest()[:12]


def parts(text):
    """The line in sentences, each with the pause after it: ('And behind some of those doors.', 0.6), ..."""
    P = dict((k, float(v)) for k, v in (x.split(':') for x in PAUSES.split(',')))
    out = []
    for piece in re.split(r'(?<=\.\.\.)\s+|(?<=[.!?])\s+(?=[A-Z])', text.strip()):
        if not piece:
            continue
        ell = piece.endswith('...')
        say = piece[:-3].rstrip(',;') + '.' if ell else piece
        out.append((say, P['ellipsis'] if ell else P['sentence']))
    out[-1] = (out[-1][0], 0.0)
    return out


def main():
    model = pathlib.Path(sys.argv[1])
    again = '--again' in sys.argv
    from kokoro_onnx import Kokoro
    import numpy as np
    import soundfile as sf
    k = Kokoro(str(model / 'kokoro-v1.0.onnx'), str(model / 'voices-v1.0.bin'))
    style = sum(float(w) * k.get_voice_style(name) for name, w in (x.split(':') for x in VOICE.split('+')))
    have = json.loads(OUT.read_text()) if OUT.exists() and not again else {}
    out, made = {'_': dict(have.get('_', {})), '_meta': {'voice': VOICE, 'speed': SPEED, 'pauses': PAUSES, 'chain': CHAIN}}, 0
    for id_, text in lines().items():
        key = key_of(text)
        if have.get(id_) and out['_'].get(id_) == key:
            out[id_] = have[id_]
            continue
        chunks, sr = [], 24000
        for say, pause in parts(text):
            samples, sr = k.create(say, voice=style, speed=SPEED, lang='en-gb')
            chunks += [samples, np.zeros(int(sr * pause), dtype=samples.dtype)]
        samples = np.concatenate(chunks)
        with tempfile.TemporaryDirectory() as td:
            raw, ogg = pathlib.Path(td) / 'raw.wav', pathlib.Path(td) / 'line.ogg'
            sf.write(raw, samples, sr)
            subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(raw), '-af', CHAIN,
                            '-ar', '24000', '-ac', '1', '-c:a', 'libopus', '-b:a', '28k', str(ogg)], check=True)
            out[id_] = base64.b64encode(ogg.read_bytes()).decode()
        out['_'][id_] = key
        made += 1
        print(f'{id_}: {len(samples) / sr:.1f} s, {len(out[id_]) * 3 // 4 // 1024} KB')
    for id_ in list(out['_']):
        if id_ not in out:
            del out['_'][id_]
    OUT.write_text(json.dumps(out, separators=(',', ':')))
    print(f'{OUT.name}: {len(out) - 2} lines ({made} made), {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
