"""Karakter 3D Boby dan Pandu: bentuk organik (SDF -> mesh), rig tulang, dan shape key wajah.

Ruang karakter: meter, menghadap -Y, Z ke atas, +X = sisi kiri badan karakter.
"""
import numpy as np, bpy
from skimage.measure import marching_cubes
from mathutils import Matrix

V = lambda *a: np.array(a, np.float32)

# ---------- SDF ----------
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def bola(p, c, r): return np.linalg.norm(p - V(*c), axis=-1) - r
def elips(p, c, r):
    q = (p - V(*c)); r = V(*r); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def kapsul(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; a, b = V(*a), V(*b); d = b - a
    t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)
def profil(p, tabel, e=2.3):
    """Badan berpenampang elips yang berubah menurut ketinggian: [(z, rx, ry, cy)]."""
    T = np.array(tabel, np.float32); z = p[..., 2]
    rx, ry, cy = (np.interp(z, T[:, 0], T[:, i]).astype(np.float32) for i in (1, 2, 3))
    d = ((np.abs(p[..., 0]) / rx) ** e + (np.abs(p[..., 1] - cy) / ry) ** e) ** (1 / e)
    d = (d - 1) * np.minimum(rx, ry)
    return smax(d, np.maximum(T[0, 0] - z, z - T[-1, 0]), .025)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def mesh_sdf(f, lo, hi, vox):
    ax = [np.arange(l, h + vox, vox, dtype=np.float32) for l, h in zip(lo, hi)]
    D = np.empty([len(a) for a in ax], np.float32); yz = np.stack(np.meshgrid(ax[1], ax[2], indexing="ij"), -1)
    for i in range(0, len(ax[0]), 16):
        xs = ax[0][i:i + 16]
        g = np.empty((len(xs),) + yz.shape[:2] + (3,), np.float32); g[..., 0] = xs[:, None, None]; g[..., 1:] = yz
        D[i:i + 16] = f(g)
    kecil = np.abs(D) < .06 * vox; D[kecil] = np.where(D[kecil] < 0, -.06, .06) * vox  # cegah segitiga renik (titik gelap)
    v, t, _, _ = marching_cubes(D, 0, spacing=(vox,) * 3, gradient_direction="ascent")
    return (v + np.array(lo)).astype(np.float32), t[:, ::-1].copy()

# ---------- kerangka ----------
S2 = float(np.sqrt(.5))
LENGAN, LENGAN_BAWAH = .27, .245
DIR_LENGAN = np.array([S2, 0, -S2])
BAHU = np.array([.168, 0, 1.305])
SIKU = BAHU + DIR_LENGAN * LENGAN
TANGAN = SIKU + DIR_LENGAN * LENGAN_BAWAH
MATA = {}
TANGAN_M = np.stack([DIR_LENGAN, [0, -1, 0], [S2, 0, S2]], 1)  # kolom: jari, jempol, punggung tangan (kiri)
JARI = {  # pangkal lokal, arah, panjang ruas, jari-jari
    "jempol": ((.020, .026, -.008), (.72, .66, -.22), (.038, .031, .026), .0118),
    "telunjuk": ((.086, .0285, 0), (1, .05, 0), (.036, .024, .019), .0100),
    "tengah": ((.090, .0095, .002), (1, 0, 0), (.040, .027, .020), .0102),
    "manis": ((.087, -.0095, .001), (1, -.03, 0), (.036, .025, .019), .0098),
    "kelingking": ((.079, -.0275, -.002), (1, -.08, 0), (.029, .019, .016), .0088)}

def daftar_tulang(mata_y):
    """nama -> (induk, pangkal, ujung)"""
    T = {"pinggul": (None, (0, 0, .90), (0, 0, 1.0)), "perut": ("pinggul", (0, 0, 1.0), (0, 0, 1.14)),
         "dada": ("perut", (0, 0, 1.14), (0, 0, 1.345)), "leher": ("dada", (0, .012, 1.345), (0, 0, 1.43)),
         "kepala": ("leher", (0, 0, 1.43), (0, 0, 1.72))}
    for s, m in (("L", 1), ("R", -1)):
        f = lambda p: (p[0] * m, p[1], p[2])
        T["selangka" + s] = ("dada", f((.03, 0, 1.31)), f(BAHU)); T["lengan" + s] = ("selangka" + s, f(BAHU), f(SIKU))
        T["hasta" + s] = ("lengan" + s, f(SIKU), f(TANGAN)); T["tangan" + s] = ("hasta" + s, f(TANGAN), f(TANGAN + DIR_LENGAN * .085))
        for n, (o, d, L, _) in JARI.items():
            o = np.array(o); d = np.array(d) / np.linalg.norm(d); induk = "tangan" + s
            for k, l in enumerate(L):
                T[f"{n}{k+1}{s}"] = (induk, f(TANGAN + TANGAN_M @ o), f(TANGAN + TANGAN_M @ (o + d * l))); o = o + d * l; induk = f"{n}{k+1}{s}"
        T["paha" + s] = ("pinggul", f((.092, 0, .88)), f((.095, 0, .48))); T["betis" + s] = ("paha" + s, f((.095, 0, .48)), f((.095, 0, .09)))
        T["kaki" + s] = ("betis" + s, f((.095, 0, .09)), f((.095, -.12, .03))); T["ujungkaki" + s] = ("kaki" + s, f((.095, -.12, .03)), f((.095, -.2, .03)))
        e = (MATA_X, mata_y, MATA_Z)
        for n in ("mata", "kelopakatas", "kelopakbawah"): T[n + s] = ("kepala", f(e), f((e[0], e[1] - .03, e[2])))
    return T

MATA_X, MATA_Z, MATA_R = .0405, 1.580, .0272
SUDUT_ATAS, SUDUT_BAWAH = 29, -27  # sudut tepi kelopak saat terbuka (derajat)
MULUT_Z, MULUT_W = 1.4915, .0270

CIRI = {
    "boby": dict(skala=1.0, kulit=(.62, .335, .205), pipi=1.0, lebar=1.03, dagu=1.455, rahang=(.088, .088, .094), hidung=.0175,
                 rambut=(.030, .016, .010), iris=(.16, .07, .025)),
    "pandu": dict(skala=1.045, kulit=(.46, .235, .135), pipi=.45, lebar=.965, dagu=1.443, rahang=(.082, .087, .104), hidung=.0160,
                  rambut=(.010, .009, .010), iris=(.07, .032, .015)),
}

# ---------- kepala ----------
def zm(x): return MULUT_Z + .0026 * np.clip(np.abs(x) / MULUT_W, 0, 1.3) ** 2

def sdf_kepala_dasar(p, c):
    p = p.copy(); p[..., 0] = np.abs(p[..., 0]) / c["lebar"]
    d = elips(p, (0, .018, 1.605), (.103, .118, .112))
    d = smin(d, elips(p, (0, -.018, 1.53), c["rahang"]), .045)
    d = smin(d, elips(p, (0, -.083, c["dagu"] + .004), (.034, .026, .023)), .04)
    d = smin(d, bola(p, (.052, -.062, 1.522), .027 + .007 * c["pipi"]), .035)
    d = smin(d, kapsul(p, (0, -.096, 1.612), (.06, -.068, 1.617), .012, .008), .03)
    d = smin(d, elips(p, (0, -.088, MULUT_Z), (.036, .026, .026)), .025)
    hd = kapsul(p, (0, -.095, 1.592), (0, -.124, 1.542), .0085, c["hidung"] * .92)
    hd = smin(hd, bola(p, (.0135, -.110, 1.535), c["hidung"] * .62), .010)
    d = smin(d, hd, .016)
    q = p - V(.103, .018, 1.562); a = .45
    q = np.stack([q[..., 0] * np.cos(a) - q[..., 1] * np.sin(a), q[..., 0] * np.sin(a) + q[..., 1] * np.cos(a), q[..., 2]], -1)
    tl = elips(q, (.004, 0, 0), (.0085, .022, .034)); tl = smax(tl, -elips(q, (.013, -.003, .002), (.008, .014, .024)), .006)
    d = smin(d, tl, .010)
    d = smin(d, kapsul(p, (0, .020, 1.30), (0, .012, 1.49), .053, .050), .028)
    d = smin(d, kapsul(p, (.0, .01, 1.30), (.13, .01, 1.27), .05, .03), .03)
    return d

def permukaan_y(c, x, z):
    ys = np.linspace(-.16, 0, 1601, dtype=np.float32); p = np.stack([np.full_like(ys, x), ys, np.full_like(ys, z)], -1)
    return float(ys[np.argmax(sdf_kepala_dasar(p, c) < 0)])

def buat_kepala(c):
    xs = np.linspace(-MULUT_W * 1.6, MULUT_W * 1.6, 33); ys = np.array([permukaan_y(c, x, float(zm(x))) for x in xs]); c["bibir"] = (xs, ys)
    c["mata_y"] = permukaan_y(c, MATA_X, MATA_Z) + MATA_R * .80
    pts = np.linspace(-1, 1, 15) * MULUT_W; ym = lambda x: np.interp(x, xs, ys)
    def bibir(p, atas):
        d = np.full(p.shape[:-1], 9, np.float32)
        for a, b in zip(pts[:-1], pts[1:]):
            r = lambda x: (.0060 if atas else .0076) * np.sqrt(max(0, 1 - (x / MULUT_W) ** 2)) ** .8 + .0014
            o = lambda x: (x, ym(x) + .0036, zm(x) + (1 if atas else -1) * (r(x) * .82 + .0006) - (.0016 * np.exp(-(x / .005) ** 2) if atas else 0))
            d = np.minimum(d, kapsul(p, o(a), o(b), r(a), r(b)))
        return d
    def f(p):
        d = sdf_kepala_dasar(p, c)
        near = (np.abs(p[..., 2] - MULUT_Z) < .05) & (p[..., 1] < -.02)
        if near.any():
            q = p[near]; e = smin(smin(d[near], bibir(q, True), .004), bibir(q, False), .004)
            y0 = ym(q[:, 0]); celah = np.maximum(np.maximum(np.abs(q[:, 2] - zm(q[:, 0])) - .0022, np.abs(q[:, 0]) - MULUT_W), np.abs(q[:, 1] - y0) - .022)
            e = smax(e, -celah, .0012); e = smax(e, -elips(q, (0, ym(0) + .032, MULUT_Z), (.028, .021, .019)), .002)
            d[near] = e
        m = p.copy(); m[..., 0] = np.abs(m[..., 0])
        return smax(d, -bola(m, (MATA_X, c["mata_y"], MATA_Z), MATA_R * 1.03), .006)
    v, t = mesh_sdf(f, (-.155, -.145, 1.33), (.155, .15, 1.73), .0025)
    # tutup bibir pada pose netral
    dz = v[:, 2] - zm(v[:, 0]); f0 = np.sqrt(np.clip(1 - (v[:, 0] / MULUT_W) ** 2, 0, 1)) ** .5
    dep = v[:, 1] - ym(v[:, 0])
    v[:, 2] -= np.sign(dz) * .0021 * f0 * np.exp(-(np.maximum(0, np.abs(dz) - .0022) / .007) ** 2) * (np.abs(v[:, 0]) < MULUT_W) * (dep < .03)
    # warna
    col = np.tile(V(*c["kulit"]), (len(v), 1)); merah = col * V(1.10, .72, .66)
    def campur(m, w): col[:] = col + (m - col) * np.clip(w, 0, 1)[:, None]
    ax = np.abs(v[:, 0]); g = lambda cx, cy, cz, r: np.exp(-((ax - cx) ** 2 + (v[:, 1] - cy) ** 2 + (v[:, 2] - cz) ** 2) / r ** 2)
    campur(merah, .55 * g(.055, -.075, 1.525, .030) + .5 * g(0, -.125, 1.54, .020) + .5 * g(.11, .03, 1.56, .035))
    dz = v[:, 2] - zm(v[:, 0]); luar = dep < .012
    lebar = np.where(dz > 0, .0098, .0118) * np.sqrt(np.clip(1 - (v[:, 0] / (MULUT_W * 1.05)) ** 2, 0, 1)) + 1e-5
    campur(V(*c["kulit"]) * V(.88, .50, .50), .85 * (1 - ss(lebar * .8, lebar * 1.2, np.abs(dz))) * luar * (1 - ss(.94, 1.06, np.abs(v[:, 0]) / MULUT_W)))
    dalam = (elips(v, (0, ym(0) + .032, MULUT_Z), (.0285, .0215, .0195)) < .0012) | ((np.abs(dz) < .004) & (dep > .009) & (dep < .03) & (np.abs(v[:, 0]) < MULUT_W))
    campur(V(.10, .016, .014), dalam.astype(float))
    return v, t, col

def deform(p, c, k):
    """Posisi titik wajah untuk shape key k (nilai penuh = 1)."""
    p = p.astype(np.float64).copy(); x, y, z = p.T.copy(); ym = np.interp(x, *c["bibir"]); dz = z - zm(x); ax = np.abs(x) / MULUT_W
    depan = 1 - ss(-.045, .0, y); f0 = np.sqrt(np.clip(1 - ax ** 2, 0, 1)); sg = np.tanh(x / .007)
    if k == "rahang":
        g = 1 - (1 - f0) * np.exp(-np.abs(dz) / .022); w = np.where(dz < 0, .5 + .5 * g, .5 - .5 * g)
        w = w * depan * ss(1.395, 1.445, z) * np.where(dz > 0, 1 - ss(0, .03, dz), 1)
        a = np.radians(13.0) * w; cy, cz = .012, 1.535; Y, Z = y - cy, z - cz
        p[:, 1] = cy + Y * np.cos(a) - Z * np.sin(a) * -1 * -1; p[:, 2] = cz + Z * np.cos(a) + Y * np.sin(a)
        return p
    cor = np.exp(-(((np.abs(x) - MULUT_W) / .019) ** 2 + (dz / .019) ** 2)) * depan
    if k == "senyum":
        p[:, 0] += sg * .0085 * cor; p[:, 2] += .0095 * cor; p[:, 1] += .0055 * cor
        ch = np.exp(-(((np.abs(x) - .052) / .022) ** 2 + ((z - 1.526) / .020) ** 2)) * depan; p[:, 2] += .0055 * ch; p[:, 1] -= .0035 * ch; p[:, 0] += sg * .002 * ch
    elif k == "sedih":
        p[:, 2] -= .0078 * cor; p[:, 0] -= sg * .001 * cor; t = np.exp(-((x / .02) ** 2 + ((dz + .010) / .012) ** 2)) * depan; p[:, 2] += .0025 * t
    elif k == "lebar":
        p[:, 0] += sg * .0065 * cor; p[:, 1] += .004 * cor; u = np.exp(-((x / .024) ** 2 + (dz / .016) ** 2)) * depan * f0; p[:, 2] += np.sign(dz) * .0022 * u
    elif k == "bulat":
        r = np.exp(-((x / .036) ** 2 + (dz / .024) ** 2)) * depan; p[:, 0] -= x * .46 * r; p[:, 1] -= .0095 * r
    elif k == "rapat":
        r = np.exp(-((x / .030) ** 2 + (dz / .012) ** 2)) * depan * f0; p[:, 2] -= dz * .30 * r; p[:, 1] += .0016 * r
    elif k == "gigit":  # f/v: bibir bawah naik ke gigi atas
        r = np.exp(-((x / .024) ** 2 + ((dz + .006) / .010) ** 2)) * depan * f0 * (dz < 0); p[:, 2] += .0025 * r; p[:, 1] += .005 * r
        u = np.exp(-((x / .024) ** 2 + ((dz - .005) / .010) ** 2)) * depan * f0 * (dz > 0); p[:, 2] += .0035 * u
    elif k in ("alisnaik", "alissedih", "alisturun"):
        m = np.exp(-((z - 1.628) / .024) ** 2) * (1 - ss(-.05, -.01, y)); dalam = 1 - ss(.012, .060, np.abs(x))
        if k == "alisnaik": p[:, 2] += .0095 * m
        elif k == "alissedih": p[:, 2] += (.0105 * dalam - .0035 * (1 - dalam)) * m; p[:, 0] -= sg * .0025 * dalam * m
        else: p[:, 2] -= .0055 * m * (.5 + .5 * dalam); p[:, 0] -= sg * .003 * dalam * m
    return p
KUNCI = ["rahang", "senyum", "sedih", "lebar", "bulat", "rapat", "gigit", "alisnaik", "alissedih", "alisturun"]

# ---------- rambut, alis ----------
def helai(jalur, lebar, tebal, normal, nsisi=7):
    """Tabung pipih meruncing sepanjang jalur."""
    P = np.array(jalur, np.float64); n = len(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    N = np.array(normal, np.float64); N = np.broadcast_to(N, P.shape) - (np.broadcast_to(N, P.shape) * T).sum(1, keepdims=True) * T
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; B = np.cross(T, N); u = np.linspace(0, 1, n)
    r = np.clip(np.minimum(.55 + 2.2 * u, 1) * (1 - u ** 2.6), .03, 1); a = np.arange(nsisi) * 2 * np.pi / nsisi
    v = (P[:, None] + (np.cos(a)[None, :, None] * B[:, None] * lebar + np.sin(a)[None, :, None] * N[:, None] * tebal) * r[:, None, None]).reshape(-1, 3)
    q = [(i * nsisi + j, i * nsisi + (j + 1) % nsisi, (i + 1) * nsisi + (j + 1) % nsisi, (i + 1) * nsisi + j) for i in range(n - 1) for j in range(nsisi)]
    uv = np.stack([np.tile(a / 6.283, n), np.repeat(u, nsisi)], 1)
    return v, q, uv

def gabung(bagian):
    v, q, uv, o = [], [], [], 0
    for a, b, c in bagian: v.append(a); q += [tuple(i + o for i in f) for f in b]; uv.append(c); o += len(a)
    return np.concatenate(v), q, np.concatenate(uv)

def buat_rambut(nama, c, vk):
    rng = np.random.default_rng(5); C = np.array([0, .018, 1.605]); R = np.array([.103 * c["lebar"], .118, .112])
    d = (vk - C) / R; ax = np.abs(vk[:, 0])
    # garis rambut: depan tinggi, turun di belakang telinga sampai tengkuk
    batas = np.interp(vk[:, 1], [-.10, -.075, -.045, -.01, .035, .06, .13], [1.667, 1.660, 1.632, 1.590, 1.585, 1.535, 1.500])
    mask = (vk[:, 2] > batas) & (np.linalg.norm(d, axis=1) > .93) & (np.linalg.norm(d, axis=1) < 1.12)
    idx = np.flatnonzero(mask); akar = []
    for i in rng.permutation(idx):  # sebaran merata (poisson)
        if all(((vk[i] - a) ** 2).sum() > .0125 ** 2 for a in akar): akar.append(vk[i])
        if len(akar) > 460: break
    bagian = []
    for a in akar:
        n = (a - C) / R ** 2; n /= np.linalg.norm(n); atas = ss(1.64, 1.69, a[2]); depan = 1 - ss(-.06, .02, a[1])
        if nama == "boby":  # tebal, berantakan, poni naik ke samping
            arah = np.array([.55 + .35 * np.sin(a[0] * 60), -.75 + 1.1 * (a[1] > .03) * (1 - atas * .5), .0]) * atas + np.array([.0, .35, -.95]) * (1 - atas)
            arah = arah + rng.normal(0, .34 * atas + .10, 3); L = (.062 + .030 * depan * atas + rng.uniform(-.008, .014)) * atas + .034 * (1 - atas)
            angkat = .62 * atas + .22; gravitasi = .20; w, t = .0105, .0060
        else:  # belah samping, rapi
            sisi = 1 if a[0] > .032 else -1
            arah = np.array([sisi * 1.0, -.25 + .8 * (a[1] > .03), .0]) * atas + np.array([.0, .45, -.95]) * (1 - atas)
            arah = arah + rng.normal(0, .09, 3); L = (.064 + .012 * depan) * atas + .026 * (1 - atas)
            angkat = .38 * atas + .12 + .25 * depan * atas; gravitasi = .12; w, t = .0108, .0048
        arah -= (arah @ n) * n; arah /= np.linalg.norm(arah); h = arah * (1 - angkat) + n * angkat; p = a - n * .002; J = [p]; m = 11
        for _ in range(m):
            h = h / np.linalg.norm(h); p = p + h * L / m; e = (p - C) / (R + .004); r = np.linalg.norm(e)
            nn = e / R; nn /= np.linalg.norm(nn)
            if r < 1.02: p = C + e / r * 1.02 * (R + .004); h = h - min(0, h @ nn) * nn
            g = arah - (arah @ nn) * nn; h = h * .80 + .20 * g - np.array([0, 0, gravitasi * .22]); J.append(p)
        s = rng.uniform(.8, 1.2); bagian.append(helai(J, w * s, t * s, n))
    return gabung(bagian), mask

def buat_alis(nama, c):
    rng = np.random.default_rng(2); bagian = []; tebal = 1.25 if nama == "boby" else 1.0
    for s in (1, -1):
        for i in range(46):
            u = rng.uniform(0, 1); x = .0155 + .050 * u; z = 1.6215 + (.0085 * np.sin(u * 2.3) if nama == "boby" else .0045 * np.sin(u * 2.0) + .002) + rng.normal(0, .0016) * (1 - .5 * u)
            f = lambda xx, zz: np.array([xx * s, permukaan_y(c, xx, zz) - .0012, zz]); a = f(x, z); b = f(x + .006, z + .0022 - .0035 * u); e = f(x + .011, z + .0022 - .0075 * u)
            bagian.append(helai([a, (a + b) / 2, b, (b + e) / 2, e], .0019 * tebal, .0012, (0, -1, 0), 5))
    return gabung(bagian)

# ---------- pakaian & tangan ----------
def lipatan(p, c, r, f=70, a=.0035):
    w = np.exp(-((p - V(*c)) ** 2).sum(-1) / r ** 2); return a * w * np.sin(f * (p[..., 2] + .5 * p[..., 0]) + 2.5 * np.sin(23 * p[..., 0]) + 3 * np.sin(19 * p[..., 1]))

def lengan(p, ra, rs, rw, ujung=.97):
    a, b, e = BAHU - np.array([.035, 0, .012]), SIKU, SIKU + (TANGAN - SIKU) * ujung
    return smin(kapsul(p, a, b, ra, rs), kapsul(p, b, e, rs, rw), .01) - lipatan(p, SIKU, .09) - lipatan(p, e, .05, 110, .003) - lipatan(p, BAHU - np.array([.02, 0, .09]), .07, 60, .004)

def baju_boby(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = profil(q, [(.805, .150, .118, 0), (.84, .160, .128, 0), (.87, .176, .140, -.003), (1.0, .172, .136, -.004), (1.16, .178, .130, 0), (1.26, .172, .116, .002), (1.33, .110, .088, .006), (1.385, .066, .066, .012)])
    d = smin(d, lengan(q, .066, .057, .048), .045)
    d = d - lipatan(p, (0, -.05, .92), .17, 55, .0045)
    d = np.where(q[..., 2] < .853, d + .004, d)
    # tudung di punggung dan kerah
    t = kapsul(q, (0, .088, 1.335), (.065, .050, 1.368), .040, .034); t = smin(t, kapsul(q, (.065, .050, 1.368), (.056, -.052, 1.345), .030, .017), .02)
    t = smin(t, elips(q, (0, .105, 1.285), (.078, .038, .070)), .03)
    return smin(d, t, .012)

def luaran_pandu(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = profil(q, [(.815, .184, .150, 0), (.88, .180, .146, -.002), (1.0, .160, .128, -.002), (1.16, .170, .126, 0), (1.26, .166, .112, .002), (1.33, .108, .086, .006), (1.37, .066, .068, .012)])
    d = smin(d, lengan(q, .061, .052, .046), .04) - lipatan(p, (0, 0, .95), .18, 48, .0045)
    k = smin(kapsul(q, (0, .070, 1.385), (.058, .020, 1.380), .015), kapsul(q, (.058, .020, 1.380), (.068, -.075, 1.315), .015, .012), .01)
    d = smin(d, k, .008)
    lebar = np.interp(q[..., 2], [.79, 1.1, 1.3, 1.40], [.070, .050, .052, .062])
    bukaan = np.maximum(q[..., 0] - lebar, q[..., 1] + .01); return smax(d, -bukaan, .008)

def kaos_pandu(p):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = profil(q, [(.815, .160, .142, 0), (.90, .156, .136, 0), (1.0, .146, .118, -.002), (1.16, .156, .113, 0), (1.26, .150, .100, .002), (1.33, .096, .078, .006), (1.375, .062, .062, .012)])
    d = d - lipatan(p, (0, -.1, .95), .14, 60, .003)
    a = np.arctan2(p[..., 1] - .008, p[..., 0]); r = np.hypot(p[..., 0], p[..., 1] - .008)
    d = smin(d, np.hypot(r - .062, p[..., 2] - 1.372 - .012 * np.sin(a)) - .0075, .006)
    return smax(smax(d, p[..., 1] - .012, .006), q[..., 0] - .088, .006)  # hanya bagian yang terlihat di bukaan luaran

def celana(p, longgar):
    q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    d = profil(q, [(.80, .140, .104, .004), (.88, .134, .098, .004), (.96, .118, .085, 0)])
    k = smin(kapsul(q, (.088, .004, .835), (.096, 0, .48), .082, .064 * longgar), kapsul(q, (.096, 0, .48), (.096, .004, .085), .064 * longgar, .056 * longgar), .02)
    k = k - lipatan(q, (.096, 0, .48), .10, 75, .004) - lipatan(q, (.096, 0, .12), .07, 95, .0045)
    d = smin(d, k, .03); return np.maximum(np.maximum(d, .072 - q[..., 2]), q[..., 2] - .90)

def sepatu(p):
    sol = elips(p, (.097, -.065, .018), (.052, .142, .9)); sol = smax(smax(sol, p[..., 2] - .030, .006), .002 - p[..., 2], .004)
    a = smin(elips(p, (.097, -.125, .036), (.045, .074, .040)), elips(p, (.096, -.005, .055), (.043, .070, .060)), .04)
    a = smin(a, kapsul(p, (.096, .008, .07), (.096, .010, .115), .042), .03); a = smax(a, .026 - p[..., 2], .004)
    tali = np.minimum.reduce([kapsul(p, (.078, y, z), (.116, y - .004, z), .0045) for y, z in ((-.095, .078), (-.075, .088), (-.055, .099))])
    return smin(np.minimum(sol, a), tali, .003)

def tangan_lokal(p):
    d = elips(p, (.048, 0, 0), (.056, .041, .0165)); d = smin(d, kapsul(p, (-.026, 0, 0), (.02, 0, 0), .0235, .0235), .03)
    for y, x in ((.0285, .083), (.0095, .088), (-.0095, .085), (-.0275, .076)): d = smin(d, kapsul(p, (.03, y * .8, 0), (x, y, 0), .0125, .0108), .010)
    d = smin(d, kapsul(p, (.018, .016, -.010), (.042, .034, -.012), .0165, .0125), .014)
    F = None
    for n, (o, a, L, r) in JARI.items():
        o = np.array(o); a = np.array(a) / np.linalg.norm(a); f = None
        for i, l in enumerate(L):
            e = o + a * l * (1 if i < 2 else .75); k = kapsul(p, o, e, r * (1 - .07 * i), r * (.93 - .07 * i)); f = k if f is None else smin(f, k, .003); o = o + a * l
        F = f if F is None else np.minimum(F, f)
    return smin(d, F, .0055)

# ---------- bobot tulang ----------
def dseg(p, a, b):
    a, b = np.array(a), np.array(b); d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1)

def bobot_badan(v, T):
    """Badan + lengan: perpaduan halus menurut ketinggian dan jarak ke lengan."""
    z = v[:, 2]; W = {}
    a = ss(.90, 1.02, z); b = ss(1.06, 1.20, z); W["pinggul"] = 1 - a; W["perut"] = a * (1 - b); W["dada"] = a * b
    lh = ss(1.335, 1.40, z) * (np.abs(v[:, 0]) < .1) * .6; W["leher"] = W["dada"] * lh; W["dada"] = W["dada"] * (1 - lh)
    for s, m in (("L", 1), ("R", -1)):
        q = v * np.array([m, 1, 1]); u = (q - BAHU) @ DIR_LENGAN; perp = np.linalg.norm(q - BAHU - u[:, None] * DIR_LENGAN, axis=1)
        arm = ss(-.045, .055, u) * (1 - ss(.085, .13, perp)); sel = ss(.05, .15, q[:, 0]) * ss(1.17, 1.27, z) * .55
        siku = ss(LENGAN - .045, LENGAN + .045, u)
        for k in list(W):
            if not k.startswith(("lengan", "hasta")): W[k] = W[k] * (1 - arm) * (1 - (sel * (1 - arm) if k == "dada" else 0))
        W["selangka" + s] = sel * (1 - arm); W["lengan" + s] = arm * (1 - siku); W["hasta" + s] = arm * siku
    return W

def bobot_kaki(v):
    W = {}; z = v[:, 2]; kiri = ss(-.02, .02, v[:, 0])
    pg = ss(.80, .93, z)
    W["pinggul"] = pg; lt = 1 - ss(.43, .53, z); kk = 1 - ss(.07, .12, z)
    for s, w in (("L", kiri), ("R", 1 - kiri)):
        W["paha" + s] = (1 - pg) * (1 - lt) * w; W["betis" + s] = (1 - pg) * lt * w * (1 - .5 * kk); W["kaki" + s] = (1 - pg) * lt * w * .5 * kk
    return W

def bobot_tangan(v, T, s):
    nama = ["hasta" + s, "tangan" + s] + [f"{n}{k}{s}" for n in JARI for k in (1, 2, 3)]
    D = np.stack([dseg(v, T[n][1], T[n][2]) for n in nama], 1); D[:, 1] -= .014
    w = np.exp(-np.maximum(D - D.min(1, keepdims=True), 0) / .0032); w[w < .03] = 0; w /= w.sum(1, keepdims=True)
    return {n: w[:, i] for i, n in enumerate(nama)}

# ---------- Blender ----------
def material(nama, warna=None, kasar=.6, atribut=None, sss=0, bump=None, kilau=.35, sheen=0, coat=0, garis=False):
    m = bpy.data.materials.new(nama); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
    b.inputs["Roughness"].default_value = kasar; b.inputs["Specular IOR Level"].default_value = kilau; b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .03
    if sheen: b.inputs["Sheen Weight"].default_value = sheen; b.inputs["Sheen Roughness"].default_value = .5
    if warna: b.inputs["Base Color"].default_value = (*warna, 1)
    if atribut: a = N.new("ShaderNodeAttribute"); a.attribute_name = atribut; L.new(a.outputs["Color"], b.inputs["Base Color"])
    if sss: b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (1, .32, .16); b.inputs["Subsurface Scale"].default_value = .012
    if bump:
        sk, kuat = bump; c = N.new("ShaderNodeTexCoord"); t = N.new("ShaderNodeTexNoise"); t.inputs["Scale"].default_value = sk; t.inputs["Detail"].default_value = 2
        if garis: mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = garis; L.new(c.outputs["UV"], mp.inputs[0]); L.new(mp.outputs[0], t.inputs["Vector"])
        else: L.new(c.outputs["Generated"], t.inputs["Vector"])
        u = N.new("ShaderNodeBump"); u.inputs["Strength"].default_value = kuat; u.inputs["Distance"].default_value = .002; L.new(t.outputs["Fac"], u.inputs["Height"]); L.new(u.outputs[0], b.inputs["Normal"])
    return m

def objek(nama, v, f, mat, rig, bobot, warna=None, uv=None, kunci=None, skala_dq=False):
    me = bpy.data.meshes.new(nama); me.from_pydata(np.asarray(v, float).tolist(), [], [tuple(map(int, t)) for t in f]); me.update()
    me.shade_smooth(); me.materials.append(mat); o = bpy.data.objects.new(nama, me); bpy.context.scene.collection.objects.link(o)
    if warna is not None:
        a = me.color_attributes.new("warna", "FLOAT_COLOR", "POINT"); a.data.foreach_set("color", np.concatenate([warna, np.ones((len(v), 1))], 1).astype(np.float32).ravel())
    if uv is not None:
        l = me.uv_layers.new(name="UV"); ix = np.empty(len(me.loops), np.int32); me.loops.foreach_get("vertex_index", ix); l.data.foreach_set("uv", uv[ix].astype(np.float32).ravel())
    tot = sum(bobot.values()) if not isinstance(bobot, str) else 1
    for n, w in ({bobot: None} if isinstance(bobot, str) else bobot).items():
        g = o.vertex_groups.new(name=n)
        if w is None: g.add(list(range(len(v))), 1.0, "REPLACE"); continue
        w = np.round(w / np.maximum(tot, 1e-6), 2)
        for val in np.unique(w[w > .004]): g.add(np.flatnonzero(w == val).tolist(), float(val), "REPLACE")
    if kunci:
        o.shape_key_add(name="Dasar")
        for k, pos in kunci.items():
            if np.abs(pos - v).max() < 1e-5: continue
            kb = o.shape_key_add(name=k); kb.data.foreach_set("co", pos.astype(np.float32).ravel()); kb.slider_max = 2; kb.slider_min = -1; kb.value = 0
    md = o.modifiers.new("Rig", "ARMATURE"); md.object = rig; md.use_deform_preserve_volume = skala_dq; o.parent = rig
    return o

def bola_mesh(c, r, nu=48, nv=32, th=(0, np.pi)):
    """Bola dengan kutub di arah depan (-Y)."""
    a = np.linspace(*th, nv); b = np.arange(nu) * 2 * np.pi / nu
    v = np.stack([np.sin(a)[:, None] * np.cos(b), -np.cos(a)[:, None] * np.ones(nu), np.sin(a)[:, None] * np.sin(b)], -1).reshape(-1, 3) * r + np.array(c)
    f = [(i * nu + j, (i + 1) * nu + j, (i + 1) * nu + (j + 1) % nu, i * nu + (j + 1) % nu) for i in range(nv - 1) for j in range(nu)]
    return v, f, np.repeat(a, nu)

def kelopak(c, r, t0, t1, nu=40, nv=24):
    """Cangkang kelopak: pita bola berkutub di sumbu X, dari sudut t0 (tepi) ke t1; tepinya melipat ke dalam."""
    a = np.linspace(.10, np.pi - .10, nu); t = np.concatenate([[t0], np.linspace(t0, t1, nv)]); rr = np.concatenate([[r * .955], np.full(nv, r)])
    v = np.stack([np.cos(a) * np.ones(nv + 1)[:, None] * rr[:, None], -np.sin(a) * np.cos(t)[:, None] * rr[:, None], np.sin(a) * np.sin(t)[:, None] * rr[:, None]], -1).reshape(-1, 3) + np.array(c)
    f = [(i * nu + j, i * nu + j + 1, (i + 1) * nu + j + 1, (i + 1) * nu + j) for i in range(nv) for j in range(nu - 1)]
    return v, f, np.repeat(np.abs(t - t0), nu)

def buat_karakter(nama):
    c = dict(CIRI[nama]); vk, tk, ck = buat_kepala(c); T = daftar_tulang(c["mata_y"])
    # rig
    arm = bpy.data.armatures.new("Rig_" + nama); rig = bpy.data.objects.new("Rig_" + nama, arm); bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode="EDIT")
    for n, (ind, a, b) in T.items():
        e = arm.edit_bones.new(n); e.head, e.tail = a, b
        if ind: e.parent = arm.edit_bones[ind]
    bpy.ops.object.mode_set(mode="OBJECT"); rig.scale = (c["skala"],) * 3
    for pb in rig.pose.bones: pb.rotation_mode = "QUATERNION"
    kulit_kelopak = material("Kelopak_" + nama, atribut="warna", kasar=.5, kilau=.3)
    mulut = lambda p: {k: deform(p, c, k) for k in KUNCI}
    # wajah
    (rv, rf, ruv), mask = buat_rambut(nama, c, vk); rb = V(*c["rambut"])
    ck[mask] = ck[mask] * .1 + rb * .9
    hw = ss(1.37, 1.455, vk[:, 2] - .25 * vk[:, 1]); db = 1 - ss(1.335, 1.39, vk[:, 2])
    kulit = material("Kulit_" + nama, atribut="warna", kasar=.47, sss=.22, bump=(320, .06), kilau=.42)
    O = [objek("Kepala_" + nama, vk, tk, kulit, rig, {"kepala": hw, "leher": (1 - hw) * (1 - db), "dada": (1 - hw) * db}, ck, kunci=mulut(vk))]
    mr = material("Rambut_" + nama, c["rambut"], .38, bump=(1, .55), kilau=.55, garis=(14, 1.2, 1)); O.append(objek("Rambut_" + nama, rv, rf, mr, rig, "kepala", uv=ruv))
    av, af, auv = buat_alis(nama, c); O.append(objek("Alis_" + nama, av, af, material("Alis_" + nama, c["rambut"], .6), rig, "kepala", kunci=mulut(av)))
    mm = material("Mata", atribut="warna", kasar=.12, kilau=.6, coat=1.0)
    for s, m in (("L", 1), ("R", -1)):
        e = np.array([MATA_X * m, c["mata_y"], MATA_Z]); v, f, a = bola_mesh(e, MATA_R)
        iris, pupil = .47, .215; col = np.tile(V(.86, .84, .81), (len(v), 1)); w = ss(iris + .03, iris - .03, a) if False else 1 - ss(iris - .025, iris + .03, a)
        ic = V(*c["iris"])[None] * (1.9 - 1.5 * (np.abs(a - .36) / .2)[:, None] ** 2).clip(.35, 2); col = col * (1 - w[:, None]) + ic * w[:, None]; w = 1 - ss(pupil - .02, pupil + .03, a); col = col * (1 - w[:, None]) + .004 * w[:, None]
        O.append(objek(f"Mata{s}_" + nama, v, f, mm, rig, "mata" + s, col))
        for n, t0, t1 in (("kelopakatas", np.radians(SUDUT_ATAS), np.radians(160)), ("kelopakbawah", np.radians(SUDUT_BAWAH), np.radians(-160))):
            v, f, a = kelopak(e, MATA_R * (1.115 if "atas" in n else 1.095), t0, t1); f = f if t0 > 0 else [q[::-1] for q in f]
            col = np.tile(V(*c["kulit"]) * V(1.06, 1.0, .97), (len(v), 1)); w = (1 - ss(.02, .12 if t0 > 0 else .05, a))[:, None] * (.93 if t0 > 0 else .5); col = col * (1 - w) + V(.02, .011, .008) * w
            O.append(objek(f"{n}{s}_" + nama, v, f, kulit_kelopak, rig, n + s, col))
    # gigi dan lidah
    y0 = float(np.interp(0, *c["bibir"])); mg = material("Gigi", (.80, .76, .68), .25, kilau=.5)
    def gigi(p, atas):
        q = p - V(0, y0 + .036, MULUT_Z + (.0078 if atas else -.0085)); r = np.hypot(q[..., 0] / .0235, q[..., 1] / .0225); th = np.arctan2(q[..., 0], -q[..., 1])
        d = np.maximum(np.abs(r - .93) * .023 - .0022, np.abs(q[..., 2]) - (.0058 if atas else .0048)); d = np.maximum(d, q[..., 1]); return d - .0009 + .0005 * (np.abs(np.sin(th * 5.2)) < .12)
    for at in (True, False):
        v, f = mesh_sdf(lambda p: gigi(p, at), (-.03, y0 + .005, MULUT_Z - .02), (.03, y0 + .045, MULUT_Z + .02), .0009)
        kn = {} if at else {"rahang": deform(v * np.array([0, 1, 1]) + np.array([0, -.03, -.03]), c, "rahang") - np.array([0, -.03, -.03]) + v * np.array([1, 0, 0])}
        O.append(objek(("GigiAtas_" if at else "GigiBawah_") + nama, v, f, mg, rig, "kepala", kunci=kn))
    v, f, _ = bola_mesh((0, 0, 0), 1, 24, 16); v = v * np.array([.017, .019, .0055]) + np.array([0, y0 + .036, MULUT_Z - .0095])
    O.append(objek("Lidah_" + nama, v, f, material("Lidah", (.45, .11, .10), .4), rig, "kepala", kunci={"rahang": deform(v * np.array([0, 1, 1]) + np.array([0, -.03, -.03]), c, "rahang") - np.array([0, -.03, -.03]) + v * np.array([1, 0, 0])}))
    # tangan
    vt, ft = mesh_sdf(tangan_lokal, (-.055, -.055, -.05), (.20, .120, .035), .0025)
    for s, m in (("L", 1), ("R", -1)):
        v = (TANGAN + vt @ TANGAN_M.T) * np.array([m, 1, 1]); f = ft[:, ::-1] if m == 1 else ft; col = np.tile(V(*c["kulit"]), (len(v), 1))
        ruas = ss(.11, .17, vt[:, 0])[:, None]; col = col * (1 - ruas * .25) + col * V(1.1, .75, .7) * ruas * .25; O.append(objek(f"Tangan{s}_" + nama, v, f, kulit, rig, bobot_tangan(v, T, s), col))
    # pakaian
    lo, hi = (-.64, -.20, .74), (.64, .20, 1.43)
    def kain(n, f, warna, b, kotak=(lo, hi), vox=.0068, cat=None, kasar=.85, bump=(210, .35)):
        v, t = mesh_sdf(f, *kotak, vox); col = np.tile(V(*warna), (len(v), 1))
        if cat: cat(v, col)
        O.append(objek(n + "_" + nama, v, t, material(n + "_" + nama, atribut="warna", kasar=kasar, bump=bump, kilau=.2, sheen=.25), rig, b(v), col, skala_dq=True))
    def pita(v, col, f=.72):
        u = (np.abs(v) * np.array([1, 0, 1]) * np.array([1, 1, 1]) - BAHU) @ DIR_LENGAN; w = (v[:, 2] < .853) | ((u > LENGAN + LENGAN_BAWAH * .80) & (np.abs(v[:, 0]) > .3)); col[w] *= f
    badan = lambda v: bobot_badan(v, T)
    if nama == "boby":
        kain("Hoodie", baju_boby, (.78, .30, .035), badan, cat=pita)
        kain("Celana", lambda p: celana(p, 1.06), (.055, .085, .16), bobot_kaki, ((-.23, -.16, .06), (.23, .16, 1.0)))
        mt = material("Tali", (.85, .80, .70), .7)
        for s in (1, -1):
            J = [(s * .030, -.082, 1.335), (s * .034, -.108, 1.310), (s * .036, -.127, 1.27), (s * .037, -.136, 1.22), (s * .036, -.140, 1.165), (s * .036, -.1405, 1.155)]
            v, q, uv = helai(J, .0036, .0036, (0, -1, 0)); O.append(objek("Tali_" + nama, v, q, mt, rig, badan(v)))
        sepatu_w = (.75, .73, .69)
    else:
        kain("Luaran", luaran_pandu, (.045, .135, .125), badan, cat=lambda v, col: pita(v * np.array([1, 1, 1]) + np.array([0, 0, .1]), col, .85))
        kain("Kaos", kaos_pandu, (.78, .76, .71), badan, ((-.2, -.16, .78), (.2, .15, 1.41)), .0065)
        kain("Celana", lambda p: celana(p, 1.0), (.42, .30, .185), bobot_kaki, ((-.23, -.16, .06), (.23, .16, 1.0)))
        sepatu_w = (.20, .065, .035)
        # kacamata
        mk = material("Bingkai", (.012, .012, .014), .25, kilau=.6); ey = c["mata_y"] - MATA_R * 1.18 - .010; bagian = []
        a = np.linspace(0, 2 * np.pi, 41); z0 = MATA_Z - .002
        for s in (1, -1):
            r = lambda a: (np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .75 * .0305, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .75 * .0255)
            J = np.array([(s * MATA_X + r(x)[0], ey + .18 * abs(r(x)[0] + 0) * (r(x)[0] * s > 0), z0 + r(x)[1]) for x in a]); v, q, uv = helai(J, .0019, .0019, (0, -1, 0)); T_ = np.linspace(0, 1, 41)
            sk = np.clip(np.minimum(.55 + 2.2 * T_, 1) * (1 - T_ ** 2.6), .03, 1); v = (v.reshape(41, 7, 3) - J[:, None]) / sk[:, None, None] + J[:, None]; bagian.append((v.reshape(-1, 3), q, uv))
            g = [(s * (MATA_X + .030), ey + .006, z0 + .008), (s * .085, ey + .020, z0 + .008), (s * .102, -.02, z0 + .006), (s * .106, .025, z0 + .004), (s * .104, .045, z0 - .012)]
            v, q, uv = helai(np.repeat(g, 1, 0), .0024, .0017, (1, 0, 0)); bagian.append((v, q, uv))
        v, q, uv = helai([(-.011, ey, z0 + .006), (-.005, ey - .002, z0 + .009), (.005, ey - .002, z0 + .009), (.011, ey, z0 + .006), (.0125, ey, z0 + .005)], .002, .002, (0, -1, 0)); bagian.append((v, q, uv))
        v, q, uv = gabung(bagian); O.append(objek("Kacamata_" + nama, v, q, mk, rig, "kepala", uv=uv))
    vs, fs = mesh_sdf(sepatu, (.03, -.225, -.005), (.165, .09, .165), .0055)
    ms = material("Sepatu_" + nama, atribut="warna", kasar=.5, kilau=.35)
    for s, m in (("L", 1), ("R", -1)):
        v = vs * np.array([m, 1, 1]); col = np.tile(V(*sepatu_w), (len(v), 1)); col[vs[:, 2] < .031] = (.80, .78, .74); w = 1 - ss(-.15, -.09, v[:, 1]); w2 = ss(.09, .15, v[:, 2])
        O.append(objek(f"Sepatu{s}_" + nama, v, fs if m == 1 else fs[:, ::-1], ms, rig, {"kaki" + s: (1 - w) * (1 - w2), "ujungkaki" + s: w * (1 - w2), "betis" + s: w2}, col))
    return dict(nama=nama, rig=rig, objek=O, tulang=T, skala=c["skala"], kunci=[o.data.shape_keys.key_blocks for o in O if o.data.shape_keys])
