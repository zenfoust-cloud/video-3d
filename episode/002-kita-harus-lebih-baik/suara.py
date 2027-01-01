"""Suara karakter + jadwal dialog + waktu fonem untuk lip sync.

Suara akhir: Supertonic 3 (bahasa Indonesia, dua suara laki-laki). Waktu fonem: Piper id_ID
memberi durasi tiap fonem, lalu dipetakan ke suara akhir dengan DTW.

Pakai:  python suara.py <folder-piper> <folder-supertonic> <folder-kerja>
Hasil:  <kerja>/dialog/NN.wav  dan  <kerja>/jadwal.json
Ingin memakai rekaman manusia? Lihat README: taruh NN.wav di <kerja>/rekaman.
"""
import glob, json, os, re, subprocess, sys
import numpy as np, onnx, onnxruntime as ort, soundfile as sf
from naskah import DIALOG, AWAL_DIALOG, AKHIR_DIALOG

SR = 48000
ANGKA = {"2027": "dua ribu dua puluh tujuh", "2026": "dua ribu dua puluh enam"}
# pelafalan percakapan yang salah ditebak espeak (e pepet, glotal, dsb.)
FONEM = {
    "by": "bˈi", "nggak": "ŋɡˈaʔ", "pengen": "pəŋˈɛn", "kerasa": "kərˈasa", "ngerasa": "ŋərˈasa",
    "banget": "bˈaŋət", "ketemu": "kətˈəmu", "gimana": "ɡimˈana", "bener": "bˈənər", "aja": "ˈadʒa",
    "udah": "ˈudah", "terus": "tərˈus", "pencapaian": "pəntʃapˈaian", "berkesanmu": "bərkəsˈanmu",
    "terbesarmu": "tərbəsˈarmu", "target": "tˈarɡət", "sebenarnya": "səbənˈarɲa", "sepenuhnya": "səpənˈuhɲa",
    "bahagiain": "bahaɡiˈain", "kerja": "kərdʒˈa", "hasil": "hˈasil", "sedikit": "sədˈikit",
    "rencana": "rəntʃˈana", "tertinggal": "tərtˈiŋɡal", "perjalanan": "pərdʒalˈanan", "bertahan": "bərtˈahan",
    "setiap": "sətˈiap", "setidaknya": "sətidˈaʔɲa", "kesempatan": "kəsəmpˈatan", "mencoba": "məntʃˈoba",
    "lebih": "ləbˈih", "sesuatu": "səsuˈatu", "nol": "nˈol", "penghasilan": "pəŋhasˈilan",
    "mengembangkan": "məŋəmbˈaŋkan", "kemampuan": "kəmampˈuan", "membuktikan": "məmbuktˈikan",
    "sukses": "suksˈɛs", "sepuluh": "səpˈuluh", "ternyata": "tərɲˈata", "pernah": "pərnˈah",
    "berhasil": "bərhˈasil", "tenang": "tənˈaŋ", "bareng": "bˈarəŋ", "semoga": "səmˈoɡa",
    "mewujudkannya": "məwudʒudkˈaɲa", "selalu": "səlˈalu", "menang": "mənˈaŋ", "sekarang": "səkˈaraŋ",
    "sendiri": "səndˈiri", "kenapa": "kənˈapa", "kesempatan": "kəsəmpˈatan", "ngomong": "ŋˈomoŋ",
}
# suara Supertonic 3 (sid 5-9 laki-laki) dan warna akhirnya
SUARA = {"boby": dict(sid=5, laju=1.13, eq="equalizer=f=2800:t=q:w=1.2:g=1.5"),
         "pandu": dict(sid=6, laju=1.13, eq="equalizer=f=180:t=q:w=1:g=1.5")}
TARGET_BICARA = 69.5  # detik total ucapan, supaya jeda percakapan terasa wajar


def ke_fonem(teks):
    """Daftar potongan kalimat: [(fonem, tanda baca)]."""
    for a, b in ANGKA.items():
        teks = teks.replace(a, b)
    teks = teks.replace("...", ",").replace("-", " ")
    keluar = ""
    for tok in re.findall(r"[A-Za-z]+|[.,?!]", teks):
        if tok in ".,?!":
            keluar = keluar.rstrip() + tok + " "
            continue
        w = tok.lower()
        ipa = FONEM.get(w)
        if ipa is None:
            ipa = subprocess.run(["espeak-ng", "-v", "id", "--ipa", "-q", w], capture_output=True, text=True).stdout.strip()
        keluar += ipa.replace("\u200d", "") + " "
    return keluar.strip()


class Piper:
    def __init__(self, folder):
        path = glob.glob(folder + "/*.onnx")[0]
        self.cfg = json.load(open(path + ".json"))
        m = onnx.load(path)
        node = next(n for n in m.graph.node if n.op_type == "Ceil")
        m.graph.output.append(onnx.helper.make_tensor_value_info(node.output[0], onnx.TensorProto.FLOAT, None))
        self.sess = ort.InferenceSession(m.SerializeToString(), providers=["CPUExecutionProvider"])
        self.sr = self.cfg["audio"]["sample_rate"]

    def bicara(self, ipa, lambat, seed):
        idm = self.cfg["phoneme_id_map"]
        ids, sym = [1, 0], ["^", "_"]
        for c in ipa:
            if c in idm:
                ids += [idm[c][0], 0]; sym += [c, "_"]
        ids.append(2); sym.append("$")
        ort.set_seed(seed)
        y, w = self.sess.run(None, {"input": np.array([ids], np.int64), "input_lengths": np.array([len(ids)], np.int64),
                                    "scales": np.array([0.6, lambat, 0.7], np.float32)})
        y = y.squeeze(); w = w.squeeze()
        t = np.concatenate([[0], np.cumsum(w)]) * 256 / self.sr
        return y, [(s, float(a), float(b)) for s, a, b in zip(sym, t[:-1], t[1:])]


def f0_median(y, sr):
    """Nada dasar lewat autokorelasi, hanya dari frame bersuara."""
    n = int(.045 * sr); out = []
    for i in range(0, len(y) - n, n // 2):
        x = y[i:i + n] * np.hanning(n)
        if np.sqrt((x ** 2).mean()) < .02: continue
        r = np.fft.irfft(np.abs(np.fft.rfft(x, 2 * n)) ** 2)[:n]
        lo, hi = int(sr / 350), int(sr / 70)
        k = lo + np.argmax(r[lo:hi])
        if r[k] > .5 * r[0]: out.append(sr / k)
    return float(np.median(out)) if out else 0.0


class Supertonic:
    def __init__(self, folder):
        import sherpa_onnx as so
        self.so = so
        g = lambda n: glob.glob(f"{folder}/{n}")[0]
        m = so.OfflineTtsSupertonicModelConfig(
            duration_predictor=g("duration*"), text_encoder=g("text_enc*"), vector_estimator=g("vector*"),
            vocoder=g("vocoder*"), tts_json=g("tts.json"), unicode_indexer=g("unicode*"), voice_style=g("voice*"))
        self.tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=m, num_threads=4)))

    def bicara(self, teks, sid, laju):
        c = self.so.GenerationConfig(); c.sid = sid; c.speed = laju; c.num_steps = 12; c.extra = {"lang": "id"}
        a = self.tts.generate(teks, c)
        return np.array(a.samples, np.float32), a.sample_rate


def teks_tts(teks):
    for a, b in ANGKA.items():
        teks = teks.replace(a, b)
    return re.sub(r"\bBy\b", "Bi", teks).replace("Ngomong-ngomong", "Ngomong ngomong").replace("bareng-bareng", "bareng bareng")


def pangkas(y, sr, ambang=.012):
    e = np.abs(y) > ambang
    return y[max(0, int(np.argmax(e) - .03 * sr)):len(y) - max(0, int(np.argmax(e[::-1]) - .06 * sr))]


def fitur(y, sr, hop=.01):
    """Kepstrum mel ternormalisasi + energi, untuk DTW."""
    n = int(.03 * sr); h = hop * sr; k = int((len(y) - n) / h)
    fr = np.stack([y[int(i * h):int(i * h) + n] * np.hanning(n) for i in range(k)])
    S = np.abs(np.fft.rfft(fr, 2048)) ** 2; f = np.fft.rfftfreq(2048, 1 / sr)
    mel = np.linspace(0, 2595 * np.log10(1 + 7600 / 700), 32); c = 700 * (10 ** (mel / 2595) - 1)
    L = np.log(np.stack([S @ np.interp(f, c[i:i + 3], [0, 1, 0], 0, 0) for i in range(30)], 1) + 1e-6)
    e = L.max(1); e = (e - e.mean()) / e.std()
    L -= L.mean(1, keepdims=True); D = np.cos(np.pi / 30 * np.outer(np.arange(1, 13), np.arange(30) + .5))
    C = L @ D.T; C = (C - C.mean(0)) / (C.std(0) + 1e-6)
    return np.concatenate([C, 2.2 * e[:, None]], 1)


def selaraskan(acuan, sr1, y, sr2):
    """DTW: pemetaan waktu audio acuan (Piper) -> audio akhir (Supertonic)."""
    A, Bb = fitur(acuan, sr1), fitur(y, sr2)
    d = np.sqrt(((A[:, None] - Bb[None]) ** 2).sum(-1)); n, m = d.shape
    D = np.full((n + 1, m + 1), 1e9); D[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            D[i, j] = d[i - 1, j - 1] + min(D[i - 1, j - 1], D[i - 1, j] + .6, D[i, j - 1] + .6)
    i, j, jal = n, m, []
    while i > 0 and j > 0:
        jal.append((i - 1, j - 1)); q = np.argmin([D[i - 1, j - 1], D[i - 1, j], D[i, j - 1]])
        i, j = (i - 1, j - 1) if q == 0 else (i - 1, j) if q == 1 else (i, j - 1)
    jal = np.array(jal[::-1]); u = np.unique(jal[:, 0]); v = [jal[jal[:, 0] == x, 1].mean() for x in u]
    return lambda t: np.interp(t, u * .01 + .015, np.array(v) * .01 + .015)


def main(piper, supertonic, kerja):
    os.makedirs(kerja + "/dialog", exist_ok=True)
    acuan, tts = Piper(piper), Supertonic(supertonic)
    audio = []
    for i, (_, siapa, teks, lambat, _) in enumerate(DIALOG):
        rek = f"{kerja}/rekaman/{i:02d}.wav"
        if os.path.exists(rek):
            y, sr = sf.read(rek, dtype="float32"); y = y if y.ndim == 1 else y.mean(1)
        else:
            y, sr = tts.bicara(teks_tts(teks), SUARA[siapa]["sid"], SUARA[siapa]["laju"] / lambat)
        audio.append((pangkas(y, sr), sr))
    tempo = max(.9, min(1.15, sum(len(y) / sr for y, sr in audio) / TARGET_BICARA))
    baris = []
    for i, (scene, siapa, teks, lambat, jeda) in enumerate(DIALOG):
        raw, wav = f"{kerja}/dialog/{i:02d}_mentah.wav", f"{kerja}/dialog/{i:02d}.wav"
        y, sr = audio[i]; sf.write(raw, y / np.abs(y).max() * .8, sr)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-af",
                        f"aresample=48000,rubberband=tempo={tempo:.4f}:formant=preserved:pitchq=quality,highpass=f=70,"
                        + SUARA[siapa]["eq"] + ",acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,"
                        "loudnorm=I=-17:TP=-2:LRA=7,aresample=48000", "-ac", "1", wav], check=True)
        x, _ = sf.read(wav, dtype="float32")
        a, fon = acuan.bicara(ke_fonem(teks), lambat, 11 + i)
        peta = selaraskan(a, acuan.sr, x, SR)
        fon = [(s, round(float(peta(p)), 3), round(float(peta(q)), 3)) for s, p, q in fon if s not in "_^$"]
        baris.append(dict(id=i, scene=scene, siapa=siapa, teks=teks, durasi=len(x) / SR, jeda=jeda,
                          f0=f0_median(x, SR), fonem=fon))
    bicara = sum(b["durasi"] for b in baris); bobot = sum(b["jeda"] for b in baris)
    satuan = (AKHIR_DIALOG - AWAL_DIALOG - bicara) / bobot
    t = AWAL_DIALOG
    for b in baris:
        t += b["jeda"] * satuan
        b["mulai"] = round(t, 4); t += b["durasi"]; b["selesai"] = round(t, 4)
    json.dump(baris, open(kerja + "/jadwal.json", "w"), ensure_ascii=False, indent=1)
    print(f"bicara {bicara:.1f} dtk (tempo {tempo:.2f}), satuan jeda {satuan:.2f} dtk")
    for b in baris: print(f'{b["mulai"]:6.2f}-{b["selesai"]:6.2f} s{b["scene"]} {b["siapa"]:5} f0={b["f0"]:.0f} {b["teks"][:60]}')


if __name__ == "__main__":
    main(*sys.argv[1:4])
