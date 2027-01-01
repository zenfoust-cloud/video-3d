"""Uji dialog dengan pengenal suara Whisper: python qc_suara.py <folder-whisper> <folder-kerja>"""
import difflib, glob, json, re, sys
import sherpa_onnx as so, soundfile as sf
w, k = sys.argv[1:3]; g = lambda n: glob.glob(f"{w}/{n}")[0]
rec = so.OfflineRecognizer.from_whisper(encoder=g("*encoder.int8.onnx"), decoder=g("*decoder.int8.onnx"), tokens=g("*tokens.txt"), language="id", num_threads=4)
n = lambda s: re.sub(r"[^a-z0-9 ]", "", s.lower().replace("-", " "))
for b in json.load(open(k + "/jadwal.json")):
    y, sr = sf.read(f'{k}/dialog/{b["id"]:02d}.wav', dtype="float32")
    s = rec.create_stream(); s.accept_waveform(sr, y); rec.decode_stream(s)
    print(f'{difflib.SequenceMatcher(None, n(b["teks"]), n(s.result.text)).ratio():.2f} {b["id"]:2d} {s.result.text.strip()}')
