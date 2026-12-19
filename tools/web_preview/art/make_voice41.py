"""Round 41: the narrator's voice. Reads the lines (combat_data.json `intro.lines`, `narrator.keys.*.lines`), speaks
each with Kokoro (an open text-to-speech model, voice bm_george: an older British man), slows and deepens it a little,
gives it a little room (a short echo), evens the loudness, and writes them small (Opus, 28 kbit/s) into
data/voice41.json as {id: base64}. Lines already made with the same words are kept as they are.

    pip install kokoro-onnx soundfile
    (the model: kokoro-v1.0.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0)
    python3 tools/web_preview/art/make_voice41.py <folder with the model files> [--again]
"""
import base64, hashlib, json, pathlib, subprocess, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent.parent
OUT = HERE / 'data' / 'voice41.json'
VOICE, SPEED = 'bm_george', 0.84
# deeper (formants kept, so it stays a voice), a warmer low end, a little presence, even, a small hall, -16 LUFS
CHAIN = ('rubberband=pitch=0.89:formant=preserved,highpass=f=55,equalizer=f=150:t=q:w=1:g=3,'
         'equalizer=f=3000:t=q:w=1.4:g=2,acompressor=threshold=-22dB:ratio=3:attack=8:release=180,'
         'apad=pad_dur=0.6,aecho=0.85:0.5:60|125:0.14|0.07,loudnorm=I=-16:TP=-1.5:LRA=9')


def lines():
    D = json.loads((HERE / 'combat_data.json').read_text())
    out = dict(D['intro']['lines'])
    for k in D['narrator']['keys'].values():
        out.update(k['lines'])
    return out


def main():
    model = pathlib.Path(sys.argv[1])
    again = '--again' in sys.argv
    from kokoro_onnx import Kokoro
    import soundfile as sf
    k = Kokoro(str(model / 'kokoro-v1.0.onnx'), str(model / 'voices-v1.0.bin'))
    have = json.loads(OUT.read_text()) if OUT.exists() and not again else {}
    out, made = {'_': have.get('_', {})}, 0
    for id_, text in lines().items():
        key = hashlib.sha1(f'{VOICE}|{SPEED}|{CHAIN}|{text}'.encode()).hexdigest()[:12]
        if have.get(id_) and out['_'].get(id_) == key:
            out[id_] = have[id_]
            continue
        samples, sr = k.create(text, voice=VOICE, speed=SPEED, lang='en-gb')
        with tempfile.TemporaryDirectory() as td:
            raw, ogg = pathlib.Path(td) / 'raw.wav', pathlib.Path(td) / 'line.ogg'
            sf.write(raw, samples, sr)
            subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', str(raw), '-af', CHAIN,
                            '-ar', '24000', '-ac', '1', '-c:a', 'libopus', '-b:a', '28k', str(ogg)], check=True)
            out[id_] = base64.b64encode(ogg.read_bytes()).decode()
        out['_'][id_] = key
        made += 1
        print(f'{id_}: {len(samples) / sr:.1f} s, {len(out[id_]) * 3 // 4 // 1024} KB')
    OUT.write_text(json.dumps(out, separators=(',', ':')))
    print(f'{OUT.name}: {len(out) - 1} lines ({made} made), {OUT.stat().st_size // 1024} KB')


if __name__ == '__main__':
    main()
