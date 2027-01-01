"""Musik latar, ambience, dan efek suara (semua disintesis), lalu mixing akhir dengan dialog.

Pakai:  python audio.py <kerja>   ->  <kerja>/mix.wav (48 kHz stereo, 90 detik)
"""
import json, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.ndimage import gaussian_filter1d
from naskah import DURASI, FPS, FRAME
from gerak import babak, sisa_temu, SIKLUS, FASE, LAJU_JALAN

SR = 48000; N = int(DURASI * SR); rng = np.random.default_rng(3); tt = np.arange(N) / SR
def saring(x, lo=None, hi=None, o=2):
    if lo and hi: s = butter(o, [lo, hi], "bandpass", fs=SR, output="sos")
    elif lo: s = butter(o, lo, "highpass", fs=SR, output="sos")
    else: s = butter(o, hi, "lowpass", fs=SR, output="sos")
    return sosfilt(s, x, axis=0)
def tambah(buf, t, x, pan=0., g=1.):
    i = int(t * SR)
    if i >= N or i < 0: return
    x = x[:N - i]; a = (pan + 1) * np.pi / 4; buf[i:i + len(x), 0] += x * np.cos(a) * g; buf[i:i + len(x), 1] += x * np.sin(a) * g
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def kurva(*k): return np.interp(tt, [a for a, _ in k], [b for _, b in k])
def gema(x, lama, campur, gelap=4500):
    n = int(lama * 1.6 * SR); e = np.exp(-6.9 * np.arange(n) / SR / lama)[:, None]; ir = saring(rng.normal(size=(n, 2)) * e, None, gelap); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
    return x + campur * np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1)

# ---------- musik: 72 ketukan/menit, 27 birama = tepat 90 detik ----------
BIRAMA = 90 / 27; KETUK = BIRAMA / 4
AKOR = {"D": (38, 57, 62, 66), "A/C#": (37, 57, 61, 64), "Bm": (35, 54, 59, 62), "G": (31, 55, 59, 62), "Em": (40, 55, 59, 64), "A": (33, 57, 61, 64), "F#m": (30, 54, 57, 61), "Gmaj": (31, 54, 59, 62), "Asus": (33, 57, 62, 64), "D/F#": (30, 57, 62, 66)}
URUT = "D A/C# Bm G D G | Bm Gmaj Em | Bm D/F# G A | D A/C# Bm G D Em | Asus A | D A/C# Bm G D D".replace("|", "").split()

def piano(m, kuat, lama=4.):
    n = int(lama * SR); t = np.arange(n) / SR; f = hz(m); y = np.zeros(n)
    for k in range(1, 11):
        fk = f * k * np.sqrt(1 + .00035 * k * k)
        if fk > 9000: break
        y += np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28)) * (kuat ** (.25 * k)) / k ** 1.35 * (.7 * np.exp(-t * (1.1 + .55 * k) * (f / 260) ** .5) + .3 * np.exp(-t * .55 * (f / 260) ** .5 * (1 + .2 * k)))
    pukul = saring(rng.normal(size=n), 200, 1600) * np.exp(-t * 90) * .05
    return (y + pukul) * np.minimum(1, t / .004) * np.minimum(1, (lama - t) / .3) * kuat
def gesek(m, lama, cerah=1400):
    n = int((lama + 1.4) * SR); t = np.arange(n) / SR; y = np.zeros((n, 2))
    for c in (0, 1):
        for d in (-.07, .0, .08): ph = 2 * np.pi * np.cumsum(hz(m + d + .05 * np.sin(2 * np.pi * (4.6 + d * 3) * t + rng.uniform(0, 6)))) / SR + rng.uniform(0, 6.28); y[:, c] += sum(np.sin(k * ph) / k for k in range(1, 9))
    return saring(y, None, cerah) * (np.clip(t / 1.1, 0, 1) ** 1.5 * np.clip((lama + 1.4 - t) / 1.4, 0, 1) ** 1.5)[:, None] * .1

def musik():
    P, G = np.zeros((N, 2)), np.zeros((N, 2)); R = np.zeros((N, 2))
    for b, nama in enumerate(URUT):
        bas, *ak = AKOR[nama]; t0 = b * BIRAMA; sedih = 6 <= b < 9; akhir = b >= 21; inten = .42 if sedih else .5 if b < 13 else .58 if b < 21 else .72
        h = lambda: rng.normal(0, .010) + .012
        tambah(P, t0 + h(), piano(bas, inten * .95, 4.5), -.15); tambah(P, t0 + h(), piano(bas + 12, inten * .6, 4), -.1)
        pola = [(1, 0), (2, 1), (3, 2)] if sedih else [(.5, 0), (1, 1), (1.5, 2), (2, 1), (2.5, 2), (3, 0), (3.5, 1)]
        if b == 26: pola = [(.5, 0), (1, 1), (1.5, 2), (2, 3)]
        for q, i in pola: tambah(P, t0 + q * KETUK + h(), piano((ak + [ak[0] + 12])[i] + 12, inten * rng.uniform(.55, .8)), rng.uniform(-.1, .35))
        for i, m in enumerate(ak): s = gesek(m, BIRAMA, 900 if sedih else 1300 if not akhir else 1900); i0 = int(t0 * SR); s = s[:N - i0]; G[i0:i0 + len(s)] += s * (.50 if b < 2 else .8 if b < 13 else 1. if not akhir else 1.5)
        s = gesek(bas + 12, BIRAMA, 420)[:N - int(t0 * SR)]; G[int(t0 * SR):int(t0 * SR) + len(s)] += s * (1.0 if b > 2 else .4)
        if b >= 21:  # denyut ringan di babak harapan
            for q in range(4):
                n = int(.35 * SR); t = np.arange(n) / SR
                if q % 2 == 0: tambah(R, t0 + q * KETUK, np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 30)) / 3)) * np.exp(-t * 11), 0, .32)
                for z in (0, .5): tambah(R, t0 + (q + z) * KETUK, saring(rng.normal(size=int(.09 * SR)), 6000) * np.exp(-np.arange(int(.09 * SR)) / SR * 55), .3, .045 if z else .03)
    # melodi: muncul di pembuka, jeda, dan babak akhir
    mel = [(0, 1, 78, 1), (0, 2, 76, 1), (0, 3, 74, 1), (1, 0, 73, 2), (1, 2.5, 76, 1.5), (9, 1, 74, 1), (9, 2, 78, 2), (10, 1, 81, 3), (19, 2, 76, 2), (20, 0, 73, 1), (20, 1, 76, 1), (20, 2, 81, 2), (21, 0, 78, 1.5), (21, 2, 81, 2), (22, 0, 76, 2), (22, 2.5, 73, 1.5), (23, 0, 74, 1), (23, 1, 78, 1), (23, 2, 83, 2), (24, 0, 81, 2), (24, 2, 79, 2), (25, 0, 78, 1), (25, 1, 81, 1), (25, 2, 86, 2), (26, 0, 81, 1)]
    for b, q, m, l in mel:
        t0 = b * BIRAMA + q * KETUK; tambah(P, t0 + .012, piano(m, .55 if b < 21 else .66, 4), .2)
        if b >= 21: s = gesek(m - 12, l * KETUK, 2400) * 1.5; i0 = int(t0 * SR); s = s[:max(0, N - i0)]; G[i0:i0 + len(s)] += s
    return gema(P * .55, 2.4, .30) + gema(G * .62, 2.8, .45, 3500) + R

def ambience(B):
    _, D, Bd, J = B; x = np.stack([saring(rng.normal(size=N), 180, 900, 1) for _ in "LR"], 1); gust = gaussian_filter1d(rng.normal(size=(int(DURASI * 20), 2)), 18, axis=0) * 8; g = np.stack([np.interp(tt, np.arange(len(gust)) / 20, gust[:, c]) for c in (0, 1)], 1)
    A = x * (.030 + .014 * np.clip(g, -1.5, 3)); A += saring(np.stack([rng.normal(size=N) for _ in "LR"], 1), 2500, 7000, 1) * (.006 + .005 * np.clip(g, -1, 3)) + saring(rng.normal(size=(N, 2)), None, 130) * .05
    t = 0.4
    while t < 60:  # burung: siulan pendek, makin jarang menjelang senja
        f, pan, v = rng.uniform(2600, 4600), rng.uniform(-.9, .9), rng.uniform(.3, 1) * np.interp(t, [0, 35, 60], [1, .7, .15])
        for k in range(rng.integers(2, 6)): n = int(rng.uniform(.05, .13) * SR); u = np.arange(n) / n; ff = f * (1 + rng.uniform(-.25, .25) * u + .06 * np.sin(u * 18)); tambah(A, t + k * rng.uniform(.11, .17), np.sin(2 * np.pi * np.cumsum(ff) / SR) * np.sin(np.pi * u) ** 1.5, pan, .020 * v)
        t += rng.uniform(.7, 2.4) * np.interp(t, [0, 60], [1, 2.2])
    for f, pan, r in ((4300, -.6, 15.3), (4750, .7, 13.8), (3900, .1, 17.1)):  # jangkrik senja
        am = np.clip(np.sin(2 * np.pi * r * tt), 0, 1) ** 2 * (np.sin(2 * np.pi * tt * rng.uniform(.45, .75) + rng.uniform(0, 6)) > -.35); y = np.sin(2 * np.pi * f * tt) * gaussian_filter1d(am.astype(float), 120) * kurva((0, 0), (50, 0), (70, .012), (90, .020)); A[:, 0] += y * (1 - pan) / 2; A[:, 1] += y * (1 + pan) / 2
    return A

def efek(J, B):
    sapa, D, Bd, Jl = B; X = np.zeros((N, 2)); fr = np.arange(FRAME) / FPS
    def langkah(t, pan, g):
        n = int(.16 * SR); u = np.arange(n) / SR; s = rng.uniform(.85, 1.15); y = np.sin(2 * np.pi * 78 * s * u) * np.exp(-u * 48) * .8 + saring(rng.normal(size=n), 500 * s, 3200) * np.exp(-u * 60) * .55; n2 = int(.07 * SR); z = saring(rng.normal(size=n2), 1500, 6000) * np.hanning(n2) * .22
        tambah(X, t, y, pan, g); tambah(X, t + .075, z, pan, g)
    for n in ("boby", "pandu"):
        for nama, a, b in (("temu", 0, sapa - .3), ("jalan", Jl, DURASI)):
            d = np.array([-sisa_temu(n, t, sapa) if nama == "temu" else (t - Jl) * LAJU_JALAN for t in fr]); ph = np.floor((d / SIKLUS + FASE[nama][n]) * 2); k = np.flatnonzero((np.diff(ph) > 0) & (fr[1:] >= a) & (fr[1:] < b))
            for i in k: t = fr[i + 1]; langkah(t, (-.25 if n == "boby" else .25), .16 * (np.interp(t, [0, sapa], [.45, 1]) if nama == "temu" else np.interp(t, [84, 90], [.8, .3])))
    def tepuk(t, g, f=900): n = int(.14 * SR); u = np.arange(n) / SR; tambah(X, t, saring(rng.normal(size=n), f * .5, f * 3) * np.exp(-u * 55) + .7 * np.sin(2 * np.pi * 130 * u) * np.exp(-u * 40), 0, g)
    def kain(t, l, g, pan=0): n = int(l * SR); tambah(X, t, saring(rng.normal(size=n), 900, 5200) * np.hanning(n) * (1 + .6 * gaussian_filter1d(rng.normal(size=n), 900) * 40), pan, g)
    tepuk(sapa - .12, .22, 1300); kain(sapa - .7, .5, .03); m7 = J[7]["mulai"]
    for k in range(2): tepuk(m7 + .5 + (.5 + k) / 1.9 * 1.0 + .13, .10, 500)
    kain(m7 - .1, .6, .035, .2); tepuk(J[16]["selesai"] - .2, .26, 800)
    for t, p in ((D + .15, .2), (D + .35, -.2), (Bd + .25, .2), (Bd + .45, -.2)): kain(t, .8, .05, p)
    n = int(.12 * SR); u = np.arange(n) / SR
    for t in (D + .62, D + .82): tambah(X, t, np.sin(2 * np.pi * 95 * u) * np.exp(-u * 35) + saring(rng.normal(size=n), 200, 900) * np.exp(-u * 50), 0, .12)  # bangku kayu
    for b in J[3:17]:
        if rng.uniform() < .5: kain(b["mulai"] + .2, .45, .014, -.2 if b["siapa"] == "boby" else .2)
    return gema(X, .5, .12)

def main(kerja):
    J = json.load(open(kerja + "/jadwal.json")); B = babak(J); D = np.zeros((N, 2)); env = np.zeros(N)
    for b in J:
        y, _ = sf.read(f'{kerja}/dialog/{b["id"]:02d}.wav'); y = y / (np.sqrt((y[np.abs(y) > .02] ** 2).mean()) + 1e-9) * .125; tambah(D, b["mulai"], y, -.12 if b["siapa"] == "boby" else .12, 1.0); env[int(b["mulai"] * SR):int(b["selesai"] * SR)] = 1
    D = gema(D, .35, .05, 6000); ek = np.repeat(gaussian_filter1d(env[::480], 22, mode="nearest"), 480)[:N][:, None]; ek = np.clip(ek, 0, 1)
    M = musik(); M /= np.sqrt((M ** 2).mean()); aut = kurva((0, 1.0), (2.2, .9), (B[3] - 1, .95), (B[3] + .5, 1.15), (84.6, 1.3), (87.6, 1.25), (90, .0))[:, None]
    M = M * .070 * aut * (1 - .50 * ek); A = ambience(B) * kurva((0, 0), (.8, 1), (88, 1), (90, 0))[:, None] * (1 - .25 * ek); E = efek(J, B)
    for n, x in (("dialog", D), ("musik", M), ("ambience", A), ("efek", E)): print(f"{n:9} rms {20 * np.log10(np.sqrt((x ** 2).mean())):.1f} dB  puncak {np.abs(x).max():.2f}"); sf.write(f"{kerja}/stem_{n}.wav", x.astype(np.float32), SR)
    X = D + M + A + E; sf.write(kerja + "/mix_mentah.wav", X.astype(np.float32), SR, subtype="FLOAT")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", kerja + "/mix_mentah.wav", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000,apad,atrim=0:90", "-c:a", "pcm_s24le", kerja + "/mix.wav"], check=True)

if __name__ == "__main__": main(sys.argv[1])
