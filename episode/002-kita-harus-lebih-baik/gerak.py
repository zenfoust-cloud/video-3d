"""Akting: seluruh gerak tubuh, tatapan, emosi, dan lip sync kedua karakter, dihitung dari jadwal dialog."""
import json
import numpy as np, soundfile as sf
from scipy.ndimage import gaussian_filter1d
from naskah import FPS, FRAME
from pose import A, nrm, RZ, Pemain

ss = lambda a, b, x: (lambda t: t * t * t * (t * (6 * t - 15) + 10))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, w: a + (b - a) * w
T = np.arange(FRAME) / FPS

# ---------- tata panggung (meter, dunia) ----------
BANGKU = A(2.15, 0.6, 0); YAW_BANGKU = -90
def dari_bangku(x, y, z=0): return BANGKU + RZ(YAW_BANGKU) @ A(x, y, z)
DUDUK = {"boby": (-.37, .06, 26), "pandu": (.37, .06, -26)}
TURUN = -.325

# ---------- pose tangan (sisi kiri; kanan dicerminkan) ----------
def P_(pos, F, N, jari, kutub=(1, .5, -.6), ikut=0., renggang=.5):
    return dict(pos=A(*pos), F=nrm(A(*F)), N=nrm(A(*N)), jari=A(*(jari if hasattr(jari, "__len__") else [jari * .6] + [jari] * 4)), kutub=nrm(A(*kutub)), ikut=ikut, renggang=renggang)
TANGAN = {
    "samping": P_((.262, -.03, .815), (.0, -.10, -1), (1, -.25, 0), .32, (.35, 1, 0), .6),
    "paha": P_((.135, -.235, 1.005), (-.22, -1, -.20), (.12, -.15, 1), (.1, .18, .2, .24, .28), (1, .5, -.1)),
    "genggam": P_((.052, -.335, 1.012), (-.72, -.62, -.25), (.55, -.60, .60), (.25, .55, .58, .6, .62), (1, .35, -.25)),
    "buka": P_((.235, -.300, 1.130), (.30, -.90, .30), (.45, .30, -.85), (.05, .10, .16, .22, .26), (1, .35, -.9), .9, .9),
    "buka_rendah": P_((.20, -.300, 1.06), (.12, -1, .08), (.62, .15, -.75), (.05, .14, .2, .26, .30), (1, .35, -.8), .7, .8),
    "dada": P_((.120, -.190, 1.170), (-.86, -.10, .42), (-.20, -1, .05), (.1, .12, .14, .18, .22), (1, -.1, -.6), 1.),
    "tunjuk": P_((.185, -.330, 1.190), (-.05, -.62, .78), (.96, -.1, .1), (.55, .05, .85, .92, .95), (1, .3, -.9), .9),
    "kepal": P_((.175, -.290, 1.170), (-.12, -.55, .82), (.75, -.62, -.25), (.75, .97, 1, 1, 1), (1, .3, -.9), .9),
    "hitung": P_((.10, -.310, 1.150), (-.45, -.55, .70), (.25, -.85, -.35), (.2, .25, .35, .45, .5), (1, .3, -.9), .9),
    "lambai": P_((.330, -.150, 1.470), (.08, -.12, 1), (.05, 1, .1), (.0, .03, .03, .05, .08), (1, .3, -.6), .3, 1.1),
    "nol": P_((.150, -.330, 1.190), (-.35, -.62, .70), (.80, -.45, .1), (.50, .62, .60, .60, .62), (1, .3, -.9), .9),
}

# ---------- jalur kunci ----------
class Jalur:
    """Kunci (waktu mulai, nilai, lama transisi) dengan perpindahan min-jerk."""
    def __init__(self, *kunci): self.k = sorted(kunci, key=lambda q: q[0])
    def __call__(self, t, campur=None, ambil=lambda v: v):
        v = ambil(self.k[0][1])
        for t0, n, d in self.k[1:]:
            if t <= t0: break
            w = float(ss(t0, t0 + d, t)); v = (campur or mix)(v, ambil(n), w) if w < 1 else ambil(n)
        return v
def campur_tangan(a, b, w):
    o = {k: mix(a[k], b[k], w) for k in a}; o["F"], o["N"], o["kutub"] = nrm(o["F"]), nrm(o["N"]), nrm(o["kutub"])
    o["pos"] = o["pos"] + A(.03, -.045, .02) * np.sin(np.pi * w) * min(1, np.linalg.norm(a["pos"] - b["pos"]) * 3); return o
def campur_wajah(a, b, w): return {k: mix(a.get(k, 0), b.get(k, 0), w) for k in {*a, *b}}

EMOSI = {
    "netral": dict(senyum=.18), "ramah": dict(senyum=.62, alisnaik=.15, picing=.35), "girang": dict(senyum=1.0, alisnaik=.5, picing=.6),
    "bangga": dict(senyum=.72, alissedih=.28, picing=.4), "tanya": dict(senyum=.25, alisnaik=.65), "peduli": dict(senyum=.06, alissedih=.65, alisnaik=.1),
    "sedih": dict(sedih=.62, alissedih=.95), "pilu": dict(sedih=.85, alissedih=1.1, picing=.2), "teguh": dict(senyum=.22, alisturun=.45, picing=.15),
    "hangat": dict(senyum=.50, alissedih=.35, picing=.3), "lega": dict(senyum=.50, alissedih=.45, picing=.2), "harap": dict(senyum=.48, alisnaik=.45),
    "serius": dict(alisturun=.25, alissedih=.25),
}

# ---------- lip sync ----------
VIS = {}
for s, d in {"aɑɐ": dict(rahang=.80, lebar=.12), "iɪj": dict(rahang=.20, lebar=.75), "uʊ": dict(rahang=.22, bulat=.95), "eɛ": dict(rahang=.46, lebar=.50),
             "ə": dict(rahang=.34), "oɔ": dict(rahang=.52, bulat=.72), "mbp": dict(rapat=1.0), "fv": dict(gigit=1.0, rahang=.08), "w": dict(bulat=.85, rahang=.14),
             "szʃʒ": dict(rahang=.08, lebar=.38), "tdnlrɲɾ": dict(rahang=.20, lebar=.10), "kɡgŋhʔx": dict(rahang=.28)}.items():
    for c in s: VIS[c] = d
MULUT = ("rahang", "lebar", "bulat", "rapat", "gigit")

def lipsync(jadwal, kerja, siapa):
    """(mulut per frame, energi halus per frame) untuk satu karakter."""
    HZ = 240; n = int(FRAME / FPS * HZ); X = np.zeros((n, len(MULUT))); E = np.zeros(n); tt = np.arange(n) / HZ
    for b in jadwal:
        if b["siapa"] != siapa: continue
        y, sr = sf.read(f'{kerja}/dialog/{b["id"]:02d}.wav'); h = sr // HZ; m = len(y) // h; r = np.sqrt((y[:m * h].reshape(m, h) ** 2).mean(1)); r = gaussian_filter1d(r, 4)
        i0 = int(b["mulai"] * HZ); E[i0:i0 + m] = (r / np.percentile(r, 92))[:max(0, n - i0)]
        # token jeda Piper di antara fonem bukan mulut tertutup: tiap fonem bertahan sampai fonem berikutnya
        F = [x for x in b["fonem"] if x[0] in VIS]; akhir = [q[1] for q in F[1:]] + [b["durasi"]]
        for (f, a, z), z2 in zip(F, akhir):
            z = max(z, min(z2, z + .16))
            if z > a:
                w = (tt >= b["mulai"] + a - .035) & (tt < b["mulai"] + z - .035)
                if f in "mbp" and z - a < .07: w = np.abs(tt - b["mulai"] - (a + z) / 2 + .035) < .035
                X[w] = [VIS[f].get(k, 0) for k in MULUT]
    keras = np.clip(E, 0, 1.15); X[:, :3] *= (.62 + .50 * np.minimum(1, gaussian_filter1d(keras, 8)))[:, None] * (gaussian_filter1d((keras > .06).astype(float), 5) > .2)[:, None]
    H = np.stack([gaussian_filter1d(X[:, i], (.024 if i < 3 else .016) * HZ) for i in range(len(MULUT))], 1)
    H[:, 0] *= 1 - .92 * np.clip(H[:, 3] * 1.3, 0, 1); ix = (T * HZ).astype(int)
    return H[ix], gaussian_filter1d(E, .05 * HZ)[ix], gaussian_filter1d(E, .22 * HZ)[ix]

# ---------- jalan kaki ----------
SIKLUS = 1.26
def kaki_jalan(jarak, fase0, tegak=0.):
    """Posisi bola kaki relatif badan (arah maju = -Y) dari jarak tempuh; telapak tertanam saat menapak."""
    o = {}
    for s, f in (("L", 0), ("R", .5)):
        p = (jarak / SIKLUS + fase0 + f) % 1; st = .60; A0 = st * SIKLUS / 2
        if p < st: maju = A0 * (1 - 2 * p / st); z = 0; pit = mix(-20, 0, ss(0, .09, p)) + 38 * ss(.40, st, p) ** 1.3
        else:
            u = (p - st) / (1 - st); maju = mix(-A0, A0, ss(-.12, 1.0, u) if u < 1 else 1); z = .075 * np.sin(np.pi * u) ** 1.2; pit = mix(38, -20, ss(0, .75, u))
        m = 1 if s == "L" else -1
        o[s] = dict(bola=A(.085 * m, -.06 - maju * (1 - tegak) + 0, .03 + z * (1 - tegak)), pitch=pit * (1 - tegak), yaw=m * 5)
    return o
def badan_jalan(jarak, fase0, k=1.):
    a = 2 * np.pi * (jarak / SIKLUS + fase0)
    return dict(geser=A(.014 * np.cos(a - .9), 0, -.030 + .016 * np.cos(2 * a + 2.6)) * k, pinggul=A(2, -7 * np.cos(a), 2.2 * np.sin(a)) * k, punggung=A(1.5, 11 * np.cos(a), -2.0 * np.sin(a)) * k, ayun=np.cos(a) * k)

def kedip(seed, tambahan):
    rng = np.random.default_rng(seed); t = .8; W = list(tambahan)
    while t < 90: W.append(t); t += rng.uniform(2.2, 4.6)
    B = np.zeros(FRAME)
    for w in W: d = T - w; B = np.maximum(B, np.where(d < 0, 0, np.where(d < .07, d / .07, np.where(d < .11, 1, np.clip(1 - (d - .11) / .13, 0, 1)))))
    return B
def derau(seed, skala): return gaussian_filter1d(np.random.default_rng(seed).normal(size=(FRAME + 200, 3)), skala * FPS, axis=0)[100:-100] * np.sqrt(skala * FPS * 3.5)

def babak(J):
    """(saat bersalaman, mulai duduk di bangku, mulai berdiri, mulai berjalan bersama)"""
    return J[1]["mulai"] - .15, J[1]["selesai"] + .28, J[14]["selesai"] + .30, J[16]["selesai"] + .48
FASE = {"temu": dict(boby=.12, pandu=.55), "jalan": dict(boby=0., pandu=.04)}
LAJU_JALAN = .92
def sisa_temu(n, t, sapa):
    """Jarak tersisa sampai titik temu; melambat halus di 0,8 detik terakhir."""
    stop = sapa - .25; v = 1.18 if n == "boby" else 1.10; tr = .8
    return (stop - tr - t) * v + v * tr / 2 if t < stop - tr else v * max(0, stop - t) ** 2 / (2 * tr)

class Film:
    def __init__(self, K, kerja):
        self.J = json.load(open(kerja + "/jadwal.json")); m = [b["mulai"] for b in self.J]; e = [b["selesai"] for b in self.J]; self.m, self.e = m, e
        self.p = {n: Pemain(k) for n, k in K.items()}; self.lip = {n: lipsync(self.J, kerja, n) for n in K}
        self.sapa, self.B_DUDUK, self.B_BERDIRI, self.B_JALAN = babak(self.J)
        self.noise = {n: [derau(s, k) for s, k in ((i * 10 + 1, .9), (i * 10 + 2, .45), (i * 10 + 3, 1.6))] for i, n in enumerate(K)}
        self._naskah_gerak(); self._pandangan()

    def _naskah_gerak(self):
        m, e, D, Bd, Jl = self.m, self.e, self.B_DUDUK, self.B_BERDIRI, self.B_JALAN; J = Jalur
        self.H = {
            "boby": {"R": J((0, "samping", 0), (m[0] - .55, "lambai", .45), (m[0] + 1.25, "samping", .5), (self.sapa - .75, "jabat", .6), (self.sapa + 1.1, "samping", .6), (D, "paha", .01),
                            (m[2] + .5, "buka", .5), (e[2] - .5, "genggam", .8), (m[6] + .45, "buka_rendah", .6), (m[6] + 2.1, "dada", .7), (e[6] + .1, "genggam", .8), (m[8] + 1.2, "kepal", .6), (e[8] + .1, "paha", .7),
                            (m[9] + .35, "buka", .5), (e[9], "genggam", .7), (m[12] + .15, "dada", .5), (m[12] + 1.3, "nol", .5), (m[12] + 2.5, "buka", .5), (m[12] + 5.0, "kepal", .5), (e[12] + .15, "paha", .7),
                            (Bd + .1, "samping", .9), (m[15] + 1.2, "buka", .5), (e[15] - .3, "samping", .7), (e[16] - .62, "tos", .42), (Jl, "samping", .01)),
                     "L": J((0, "samping", 0), (D, "paha", .01), (e[2] - .5, "genggam", .8), (m[8] + .2, "buka_rendah", .5), (e[8] + .15, "paha", .8), (e[9], "genggam", .7), (m[12] + 2.6, "hitung", .6), (m[12] + 3.9, "buka", .5), (e[12] + .1, "paha", .8),
                            (Bd + .1, "samping", .9), (m[15] + 1.7, "dada", .5), (e[15], "samping", .7), (Jl, "samping", .01), (e[17] + .6, "rangkul", 1.0))},
            "pandu": {"R": J((0, "samping", 0), (self.sapa - .75, "jabat", .6), (self.sapa + 1.1, "samping", .6), (D, "paha", .01), (m[3] + .2, "dada", .6), (m[3] + 2.0, "buka_rendah", .6), (e[3] - 1.0, "dada", .6), (e[3] + .3, "paha", .8),
                             (m[7] - .15, "bahu", .7), (e[7] + .2, "paha", .9), (m[10] + .15, "buka", .5), (m[10] + 1.6, "kepal", .5), (e[10] - .9, "dada", .6), (e[10] + .1, "buka_rendah", .5), (e[11] + .1, "paha", .8),
                             (m[14] + 1.3, "tunjuk", .5), (m[14] + 2.8, "buka", .6), (e[14] - .5, "paha", .8), (Bd + .1, "samping", .9), (m[16] + .15, "buka", .5), (e[16] - .72, "tos", .48), (Jl, "samping", .01), (m[18] + .5, "buka", .6), (m[18] + 2.2, "kepal", .5), (e[18] - .1, "samping", .9)),
                      "L": J((0, "samping", 0), (D, "paha", .01), (m[3] + 2.1, "buka_rendah", .6), (e[3] + .2, "paha", .8), (m[7] + 2.9, "buka_rendah", .6), (e[7] + .1, "paha", .8), (m[10] + 1.0, "hitung", .6), (e[10] - .8, "buka", .5), (e[11], "genggam", .8), (m[14], "buka", .5), (m[14] + 1.1, "paha", .7),
                             (m[14] + 2.9, "buka_rendah", .6), (e[14] - .4, "paha", .8), (Bd + .1, "samping", .9), (m[16] + .9, "buka_rendah", .6), (e[16] - .9, "samping", .7), (Jl, "samping", .01))}}
        self.EM = {
            "boby": J((0, "ramah", 0), (m[0] - .5, "girang", .4), (m[1] + .5, "ramah", .7), (D, "ramah", .01), (m[2], "tanya", .4), (e[2], "ramah", .5), (m[3] + 2.5, "hangat", .8), (e[3], "netral", .8), (m[4] - .4, "serius", .5), (m[4] + 1.0, "sedih", .8), (m[6], "sedih", .3), (m[6] + 2.0, "pilu", .9),
                      (m[7] + 1.6, "sedih", .8), (m[7] + 3.4, "peduli", .9), (m[8] - .2, "lega", .7), (m[8] + 2.0, "harap", .6), (m[9], "tanya", .4), (e[9], "ramah", .5), (m[11], "harap", .4), (m[12] + .2, "teguh", .5), (m[12] + 2.4, "harap", .6), (m[12] + 5.0, "teguh", .5), (e[12] - .6, "girang", .6),
                      (m[13] - .4, "peduli", .5), (m[14] + 2.5, "hangat", .8), (Bd, "ramah", .3), (m[15] + 1.8, "hangat", .6), (m[16], "ramah", .5), (e[16] - 1, "girang", .5), (Jl, "harap", .3), (m[18], "ramah", .5)),
            "pandu": J((0, "ramah", 0), (m[1] - 1.2, "girang", .5), (m[1] + 1.0, "ramah", .6), (m[2] + 1, "netral", .5), (m[3] - .3, "ramah", .4), (m[3] + 1.5, "bangga", .7), (m[4], "ramah", .6), (m[4] + 1.5, "peduli", .8), (m[7], "hangat", .6), (m[7] + 2.8, "teguh", .5), (e[7] - 1, "hangat", .6), (m[8] + 1, "ramah", .6),
                       (m[10] - .3, "harap", .4), (m[10] + 2.2, "bangga", .6), (m[11], "tanya", .3), (m[12], "ramah", .6), (e[12] - .8, "girang", .6), (m[13], "netral", .5), (m[14], "serius", .3), (m[14] + 1.2, "teguh", .5), (e[14] - 1.5, "hangat", .7), (Bd, "ramah", .3), (m[16], "hangat", .4), (e[16] - 1, "girang", .5), (Jl, "ramah", .3), (m[18] + .5, "harap", .5), (m[18] + 2, "teguh", .5), (e[18] - .6, "girang", .6))}
        # condong badan (pitch, yaw, roll)
        self.BD = {
            "boby": J((0, A(0, 0, 0), 0), (D, A(4, 6, 0), .01), (m[3], A(8, 10, 0), .9), (m[4] - .2, A(15, 2, 0), .9), (m[6], A(19, -2, 0), .9), (m[7] + 1.2, A(13, 5, 0), 1.2), (m[8], A(5, 9, 0), .9), (m[9], A(8, 12, 0), .7), (m[10], A(4, 9, -2), .9), (m[12], A(2, 6, 0), .7), (m[12] + 4.5, A(-1, 8, 0), .7), (m[13] - .2, A(9, 12, 0), .6), (m[14] + 2.5, A(5, 9, 0), 1), (Bd + 1.4, A(0, 0, 0), .8)),
            "pandu": J((0, A(0, 0, 0), 0), (D, A(3, -7, 0), .01), (m[3], A(1, -4, 0), .7), (m[4] + .5, A(7, -10, 0), 1), (m[6] + 1, A(11, -10, 0), 1), (m[7], A(8, -16, 0), .7), (e[7] + .2, A(3, -8, 0), .9), (m[10], A(1, -3, 0), .7), (m[11], A(6, -10, 0), .6), (m[13], A(3, -6, 0), .6), (m[14] + 1, A(6, -8, 0), .8), (Bd + 1.4, A(0, 0, 0), .8))}
        # anggukan / gelengan: (waktu, jenis, kekuatan)
        self.ANG = {"boby": [(m[3] + 2.0, "ya", 5), (m[3] + 4.0, "ya", 6), (e[4] - 1.2, "tidak", 5), (m[7] + 2.4, "ya", 5), (m[8] + .1, "ya", 9), (e[10] - .8, "ya", 7), (e[12] - .6, "ya", 7), (m[14] + .9, "ya", 4), (m[16] + 1.2, "ya", 7), (m[18] + .2, "ya", 6), (e[18] - .6, "ya", 8)],
                    "pandu": [(m[1], "ya", 7), (e[2] - .2, "ya", 4), (m[6] + 1.6, "ya", 4), (m[6] + 3.6, "ya", 5), (m[7] + .5, "tidak", 6), (e[7] - .7, "ya", 7), (m[8] + .8, "ya", 7), (e[8] - .3, "ya", 7), (m[12] + 2.0, "ya", 5), (m[12] + 4.2, "ya", 6), (e[12], "ya", 9), (m[14] + .1, "ya", 8), (e[14] - .9, "tidak", 6), (e[15] - .5, "ya", 6), (m[16] + .1, "ya", 8), (m[18] + .05, "ya", 9), (e[18] - .9, "ya", 7)]}
        # arah pandang
        K = {"teman": None, "bawah": "bawah", "jauh": "jauh", "langit": "langit"}
        self.PD = {"boby": [(0, "teman"), (D, "teman"), (m[4] - .5, "bawah"), (m[4] + 1.5, "jauh"), (e[4] - .6, "teman"), (m[6], "jauh"), (m[6] + 1.5, "bawah"), (e[6] - .8, "jauh"), (m[7] + .4, "teman"), (m[8] + 1.6, "jauh"), (e[8] - 1.0, "teman"), (m[12] + .9, "langit"), (m[12] + 2.4, "teman"), (m[12] + 3.9, "jauh"), (m[12] + 5.2, "teman"),
                             (Bd, "jauh"), (Bd + .9, "teman"), (Jl, "jauh"), (m[17] + 1.5, "teman"), (e[17], "jauh"), (m[18] + .3, "teman"), (e[18] - .6, "jauh")],
                   "pandu": [(0, "teman"), (m[3] + .8, "bawah"), (m[3] + 2.0, "jauh"), (m[3] + 3.6, "teman"), (m[10] + .4, "langit"), (m[10] + 1.9, "teman"), (m[14] + .3, "jauh"), (m[14] + 1.3, "teman"), (m[14] + 3.0, "jauh"), (e[14] - 1.0, "teman"), (Bd, "jauh"), (Bd + 1.0, "teman"), (Jl, "jauh"), (m[17] + 1.0, "teman"), (m[18] + .9, "jauh"), (m[18] + 1.8, "teman"), (e[18] - .5, "jauh")]}

    # ---------- posisi akar dan kaki ----------
    def _akar(self, n, t):
        bb = n == "boby"; q = dict(napas=.9 * np.sin(2 * np.pi * t / 3.6 + (0 if bb else 1.9))); tangan_ayun = 0
        if t < self.B_DUDUK:  # berjalan saling menghampiri, berhenti, bersalaman
            stop = self.sapa - .25; sisa = sisa_temu(n, t, self.sapa)
            arah = 1 if bb else -1; y = .385 * arah + sisa * arah; g = np.clip((stop - t) / .45, 0, 1); g = ss(0, 1, g)
            f0 = FASE["temu"][n]; q.update(pos=A(.07 * arah, y, 0), yaw=0 if bb else 180); K = kaki_jalan(-sisa, f0, 1 - g); b = badan_jalan(-sisa, f0, g)
            tangan_ayun = b.pop("ayun"); q.update(b); q["geser"] = q["geser"] + A(.008 * np.sin(t * .9), 0, -.006) * (1 - g); q["kaki"] = K
        elif t < self.B_BERDIRI or t < self.B_JALAN:  # bangku: duduk, lalu berdiri
            x, y, yw = DUDUK[n]; jd = .18 if bb else 0.; duduk = ss(self.B_DUDUK - .55 + jd, self.B_DUDUK + .75 + jd, t) * (1 - ss(self.B_BERDIRI + .05 + jd, self.B_BERDIRI + 1.25 + jd, t)); br = ss(self.B_BERDIRI + .6, self.B_BERDIRI + 1.7, t)
            ang = np.sin(np.pi * duduk) * 30; w = dari_bangku(x, y); q.update(pos=w, yaw=YAW_BANGKU + yw + (22 if bb else -22) * br)
            maju = -.36 * (1 - duduk); R = RZ(-(yw + (22 if bb else -22) * br)); luar = -.05 if bb else .05; q["geser"] = A(luar * (1 - duduk), maju, TURUN * duduk - .008) + A(.010, 0, 0) * np.sin(t * .8 + bb) * (1 - duduk); q["geser"][:2] = (R @ q["geser"])[:2]
            q["pinggul"] = A(ang * .7 - 6 * duduk, 0, 0); q["punggung"] = A(ang * .5 + 3 * duduk, 0, 0)
            kk = {}
            for s, m in (("L", 1), ("R", -1)):
                d = mix(A(.105 * m + luar, -.42, .03), A(.125 * m + luar * .8, -.50 + .05 * m * (1 if bb else -1), .03), duduk); kk[s] = dict(bola=R @ d, pitch=0, yaw=m * 9, kutub=nrm(R @ A(.18 * m, -1, .25)))
            q["kaki"] = kk; q["duduk"] = duduk
        else:  # berjalan bersama menuju matahari terbenam
            d = (t - self.B_JALAN) * LAJU_JALAN; q.update(pos=A(.285 if bb else -.285, -3.0 + d, 0), yaw=180); f0 = FASE["jalan"][n]; q["kaki"] = kaki_jalan(d, f0); b = badan_jalan(d, f0, .95); tangan_ayun = b.pop("ayun"); q.update(b)
        q["ayun"] = tangan_ayun; return q

    def _sasaran(self, jenis, n, lain, t):
        if jenis == "teman": return lain + (dari_bangku(0, -.24) - dari_bangku(0, 0) if self.B_DUDUK <= t < self.B_JALAN else A(0, .30, 0) if t >= self.B_JALAN else 0)
        maju = RZ(self.p[n].yaw) @ A(0, -1, 0); samping = RZ(self.p[n].yaw) @ A(1 if n == "boby" else -1, 0, 0); k = self.p[n].ke_dunia(A(0, 0, 1.56) + A(0, 0, self.p[n].geser[2]))
        return k + {"bawah": maju * .9 + A(0, 0, -.62) + samping * .05, "jauh": maju * 5 + samping * 1.0 + A(0, 0, -.25), "langit": maju * 5 + samping * 1.8 + A(0, 0, 1.25)}[jenis]

    def _pandangan(self):
        """Pra-hitung toleh kepala dan lirikan mata; kepala menyusul mata."""
        raw = {n: np.zeros((FRAME, 2)) for n in self.p}
        for i, t in enumerate(T):
            for n, p in self.p.items():
                q = self._akar(n, t); q["punggung"] = q["punggung"] + self.BD[n](t); p.badan(q)
            kp = {n: p.ke_dunia(p.P["dada"] + p.D["dada"] @ A(0, -.05, .43)) for n, p in self.p.items()}
            for n, p in self.p.items():
                j = [x for a, x in self.PD[n] if a <= t][-1]; raw[n][i] = p.sudut_ke(self._sasaran(j, n, kp["pandu" if n == "boby" else "boby"], t))
        self.kepala, self.mata, self.kd = {}, {}, {}
        ptg = [0, int(np.ceil(self.B_DUDUK * FPS)), int(np.ceil(self.B_JALAN * FPS)), FRAME]
        for ix, n in enumerate(self.p):
            r = np.clip(raw[n], [-75, -25], [75, 32]); H = np.zeros_like(r)
            for a, b in zip(ptg[:-1], ptg[1:]):  # pegas teredam kritis, diulang tiap babak
                x = r[a].copy() * .9; v = np.zeros(2); w = 7.5
                for i in range(a, b): acc = w * w * (r[i] * A(.90, .82) - x) - 2 * w * v; v += acc / FPS; x += v / FPS; H[i] = x
            self.kepala[n] = H; G = np.zeros_like(r)
            for a, b in zip(ptg[:-1], ptg[1:]): G[a:b] = gaussian_filter1d(r[a:b], 1.0, axis=0, mode="nearest")
            self.mata[n] = np.clip(G - H, [-19, -14], [19, 14]); self.kd[n] = kedip(ix + 3, [a + .03 for a, _ in self.PD[n][1:] if min(abs(a - x) for x in (self.B_DUDUK, self.B_JALAN)) > .1])

    # ---------- satu frame ----------
    def _tangan(self, n, s, t, q):
        p = self.p[n]; m = 1 if s == "L" else -1; M = A(m, 1, 1); lain = self.p["pandu" if n == "boby" else "boby"]; R = RZ(-p.yaw)
        def dunia(w, F, N, jari, kutub): return dict(pos=p.ke_lokal(w) * M, F=(R @ A(*F)) * M, N=(R @ A(*N)) * M, jari=A(*jari), kutub=nrm(A(*kutub)), renggang=.3, ikut=0.)
        def ambil(nama):
            if nama == "jabat":
                g = .028 * np.sin(2 * np.pi * 2.3 * (t - self.sapa)) * ss(self.sapa, self.sapa + .15, t) * (1 - ss(self.sapa + .75, self.sapa + 1.1, t)); a = 1 if n == "boby" else -1
                return dunia(A(-.020 * a, .088 * a, 1.07 + g), (0.06 * a, -a, .10), (-a, 0, .12), (.3, .42, .45, .48, .5), (.8, .8, -.7))
            if nama == "tos":
                a = -1 if n == "boby" else 1; c = (p0 := dari_bangku(0, -.50, 1.20)); sp = dari_bangku(a, 0, 0) - dari_bangku(0, 0, 0); rc = .035 * np.exp(-max(0, t - self.e[16] + .2) * 9) * (t > self.e[16] - .2)
                return dunia(c + sp * (.108 + rc), -sp + A(0, 0, .12), (0, 0, 1), (.8, .98, 1, 1, 1), (1, .2, -.8))
            if nama == "bahu":
                tp = .020 * max(0, np.sin(2 * np.pi * 1.9 * (t - self.m[7] - .5))) * ss(self.m[7] + .45, self.m[7] + .6, t) * (1 - ss(self.m[7] + 1.55, self.m[7] + 1.7, t))
                w = lain.titik("lenganL", BAHU_ATAS); return dunia(w + dari_bangku(.055, .03, .047 + tp) - dari_bangku(0, 0, 0), dari_bangku(-1, -.10, -.22) - dari_bangku(0, 0, 0), (0, 0, 1), (.15, .30, .32, .34, .36), (1, .5, -.7))
            if nama == "rangkul":
                w = lain.titik("dada", A(-.02, .125, 1.345)); return dunia(w + A(0, 0, .035), (-1, .10, -.28), (0, -.55, 1), (.1, .30, .32, .34, .36), (1, .8, -.3))
            h = TANGAN[nama]; d, c = p.D["dada"], h["ikut"]; x = h["pos"] * M; ch = p.P["dada"] + d @ (x - p.h["dada"]); dk = d @ (h["F"] * M), d @ (h["N"] * M)
            pos = mix(x + p.geser, ch, c)
            if nama == "samping": pos = pos + A(0, -.17 * q["ayun"] * m * 1.0, .035 * abs(q["ayun"]))
            if nama == "lambai": a = 15 * np.sin(2 * np.pi * 2.6 * t); pos = pos + A(.035 * np.sin(2 * np.pi * 2.6 * t), 0, 0); dk = RY_(a) @ dk[0], RY_(a) @ dk[1]
            o = dict(h); o["pos"] = pos * M; o["F"] = nrm(mix(h["F"] * M, dk[0], c)) * M; o["N"] = nrm(mix(h["N"] * M, dk[1], c)) * M; return o
        h = dict(self.H[n][s](t, campur_tangan, ambil)); i = min(FRAME - 1, int(round(t * FPS))); E1, E2 = self.lip[n][1][i], self.lip[n][2][i]
        bebas = ss(1.03, 1.12, h["pos"][2] - p.geser[2]) * (h["ikut"] > .3); nz = self.noise[n][1][i]
        h["pos"] = h["pos"] + bebas * (A(.010, -.014, .030) * (E1 - .6 * E2) + nz * .008) + self.noise[n][0][i] * .002; h["F"] = nrm(h["F"] + bebas * (A(0, -.12, .22) * (E1 - E2) + nz[::-1] * .06))
        h["jari"] = np.clip(h["jari"] + bebas * nz[0] * .05, 0, 1)
        for k in ("pos", "F", "N", "kutub"): h[k] = h[k] * M
        return h

    def terapkan(self, f):
        t = f / FPS; i = f; qs = {}
        for n, p in self.p.items():
            q = self._akar(n, t); E1, E2 = self.lip[n][1][i], self.lip[n][2][i]; nz = self.noise[n]
            q["punggung"] = q["punggung"] + self.BD[n](t) + A(1.6 * (E2 - .3 * E1), 0, 0) + nz[2][i] * A(.5, .7, .5); p.badan(q); qs[n] = q
        for n, p in self.p.items():
            q = qs[n]; E1, E2 = self.lip[n][1][i], self.lip[n][2][i]; nz = self.noise[n]; hy, hp = self.kepala[n][i]; a = A(0, 0, 0)
            for w, j, k in self.ANG[n]:
                d = t - w
                if 0 < d < .95: g = np.sin(np.pi * d / .95); a += A(k * g * np.sin(2 * np.pi * d / .48), 0, 0) if j == "ya" else A(0, k * 1.2 * g * np.sin(2 * np.pi * d / .5), 0)
            em = self.EM[n](t, campur_wajah, EMOSI.get); miring = (-3.5 if n == "boby" else 3.5) * (em.get("alissedih", 0) + .4 * em.get("alisnaik", 0))
            q["kepala"] = A(hp, hy, miring) + a + A(5.5 * (E1 - E2), 0, 0) * 1.0 + nz[0][i] * A(.9, 1.1, 1.0) + A(0, 1.5, 1.2) * nz[1][i] * min(1, E2)
            q["mata"] = self.mata[n][i] + np.round(nz[1][i][:2] * 1.2) * .7 - a[[1, 0]] * .5; q["kedip"] = self.kd[n][i]; q["picing"] = em.get("picing", 0); q["belalak"] = em.get("alisnaik", 0) * .6; p.kepala(q)
            L = dict(zip(MULUT, self.lip[n][0][i])); bic = min(1, E2 * 1.4); w = {k: v for k, v in em.items() if k not in ("picing", "belalak")}
            w["senyum"] = w.get("senyum", 0) * (1 - .45 * bic) * (1 - .6 * L["bulat"]); w["sedih"] = w.get("sedih", 0) * (1 - .4 * bic); w["alisnaik"] = w.get("alisnaik", 0) + .35 * max(0, E1 - E2); w.update({k: w.get(k, 0) + v for k, v in L.items()})
            if n == "boby" or n == "pandu": q["wajah"] = w
        for n, p in self.p.items():
            for s in "LR": p.lengan(s, self._tangan(n, s, t, qs[n])); p.kaki(s, qs[n]["kaki"][s])
        for n, p in self.p.items(): p.tulis(qs[n]["wajah"])

from pose import RY as RY_
from karakter import BAHU
BAHU_ATAS = BAHU + A(-.01, 0, .062)
