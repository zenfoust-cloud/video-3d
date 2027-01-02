/**
 * Membangun karakter utama dan warga kota sebagai GLB (mesh + tulang + ekspresi wajah).
 *
 *   node alat/buat-manusia.mjs <folder makehuman/data> public/rp20juta
 *
 * Mesh dasar, target bentuk, dan bobot tulang: MakeHuman (aset CC0).
 * Pakaian, sepatu, rambut, alis, dan warna kulit dibuat di berkas ini.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [DATA, KELUAR] = process.argv.slice(2);
if (!DATA || !KELUAR) throw new Error("Pakai: node alat/buat-manusia.mjs <data makehuman> <folder keluar>");

/* ---------- utilitas ---------- */
const acak = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const jepit = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const halus = (a, b, x) => { const t = jepit((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const campur = (a, b, t) => a + (b - a) * t;
const V = {
  tambah: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  kurang: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  titik: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  silang: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  panjang: (a) => Math.hypot(a[0], a[1], a[2]),
  satuan: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const derau = (() => {
  const h = (x, y, z) => { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
    const k = (a, b, c) => h(X + a, Y + b, Z + c);
    return campur(campur(campur(k(0, 0, 0), k(1, 0, 0), u), campur(k(0, 1, 0), k(1, 1, 0), u), v),
      campur(campur(k(0, 0, 1), k(1, 0, 1), u), campur(k(0, 1, 1), k(1, 1, 1), u), v), w) * 2 - 1;
  };
})();

/* ---------- data MakeHuman ---------- */
const dasar = { v: [], g: {} };
{
  let g = "";
  for (const baris of readFileSync(join(DATA, "3dobjs/base.obj"), "utf8").split("\n")) {
    const s = baris.trim().split(/\s+/);
    if (s[0] === "v") dasar.v.push(s.slice(1, 4).map(Number));
    else if (s[0] === "g") g = s[1];
    else if (s[0] === "f") (dasar.g[g] ??= []).push(s.slice(1).map((x) => parseInt(x) - 1));
  }
}
const target = (nama) => {
  const d = new Map();
  for (const b of readFileSync(join(DATA, "targets", nama + ".target"), "utf8").split("\n")) {
    if (!b || b[0] === "#") continue;
    const s = b.trim().split(/\s+/).map(Number);
    d.set(s[0], [s[1], s[2], s[3]]);
  }
  return d;
};
const rig = JSON.parse(readFileSync(join(DATA, "rigs/default.mhskel"), "utf8"));
const bobotAsli = JSON.parse(readFileSync(join(DATA, "rigs/default_weights.mhw"), "utf8")).weights;

/* Tulang ringkas: nama -> [induk, tulang MakeHuman pemberi posisi] */
const TULANG = { pinggul: [null, "root"], perut: ["pinggul", "spine04"], dada: ["perut", "spine02"], leher: ["dada", "neck01"], kepala: ["leher", "head"] };
for (const S of ["L", "R"]) Object.assign(TULANG, {
  ["bahu" + S]: ["dada", "clavicle." + S], ["lenganAtas" + S]: ["bahu" + S, "upperarm01." + S],
  ["lenganBawah" + S]: ["lenganAtas" + S, "lowerarm01." + S], ["puntir" + S]: ["lenganBawah" + S, "lowerarm02." + S],
  ["tangan" + S]: ["lenganBawah" + S, "wrist." + S],
  ["paha" + S]: ["pinggul", "upperleg01." + S], ["betis" + S]: ["paha" + S, "lowerleg01." + S],
  ["kaki" + S]: ["betis" + S, "foot." + S], ["jari" + S]: ["kaki" + S, "toe2-1." + S],
  ...Object.fromEntries([1, 2, 3, 4, 5].flatMap((f) => [1, 2, 3].map((r) => [`j${f}${r}${S}`, [r === 1 ? "tangan" + S : `j${f}${r - 1}${S}`, `finger${f}-${r}.${S}`]]))),
});
const NB = Object.keys(TULANG).length, namaTulang = Object.keys(TULANG), idTulang = Object.fromEntries(namaTulang.map((n, i) => [n, i]));
const petaTulang = (b) => {
  const S = b.slice(-1);
  if (/^finger/.test(b)) return `j${b[6]}${b[8]}${S}`;
  if (/^(metacarpal|wrist)/.test(b)) return "tangan" + S;
  if (/^(clavicle|shoulder)/.test(b)) return "bahu" + S;
  if (/^upperarm/.test(b)) return "lenganAtas" + S;
  if (/^lowerarm01/.test(b)) return "lenganBawah" + S;
  if (/^lowerarm02/.test(b)) return "puntir" + S;
  if (/^upperleg/.test(b)) return "paha" + S;
  if (/^lowerleg/.test(b)) return "betis" + S;
  if (/^foot/.test(b)) return "kaki" + S;
  if (/^toe/.test(b)) return "jari" + S;
  if (/^(root|pelvis|spine05)/.test(b)) return "pinggul";
  if (/^spine0[43]/.test(b)) return "perut";
  if (/^(spine0[12]|breast)/.test(b)) return "dada";
  if (/^neck/.test(b)) return "leher";
  return "kepala";
};
const bobotDasar = dasar.v.map(() => new Float32Array(NB));
for (const [b, daftar] of Object.entries(bobotAsli)) { const i = idTulang[petaTulang(b)]; for (const [v, w] of daftar) bobotDasar[v][i] += w; }

const U = "expression/units/asian/";
const MORF = {
  kedipL: [[U + "eye-left-closure", 1]], kedipR: [[U + "eye-right-closure", 1]],
  melotot: [[U + "eye-left-opened-up", 1], [U + "eye-right-opened-up", 1]],
  sipit: [[U + "eye-left-slit", 1], [U + "eye-right-slit", 1]],
  buka: [[U + "mouth-open", 1]], senyum: [[U + "mouth-corner-puller", 1]],
  cemberut: [[U + "mouth-depression", 1]], monyong: [[U + "mouth-protusion", 1]], lebar: [[U + "mouth-retraction", 1]],
  alisNaik: [[U + "eyebrows-left-up", 1], [U + "eyebrows-right-up", 1]],
  alisDalam: [[U + "eyebrows-left-inner-up", 1], [U + "eyebrows-right-inner-up", 1]],
  alisTurun: [[U + "eyebrows-left-down", 1], [U + "eyebrows-right-down", 1]],
};
const namaMorf = Object.keys(MORF), NM = namaMorf.length;
const petaMorf = namaMorf.map((n) => { const m = new Map(); for (const [t, k] of MORF[n]) for (const [i, d] of target(t)) { const a = m.get(i) ?? [0, 0, 0]; m.set(i, V.tambah(a, d, k)); } return m; });

/* ---------- mesh dengan atribut padat: posisi, bobot, warna, morf ---------- */
const S = 3 + NB + 3 + NM * 3, IW = 3, IC = 3 + NB, IM = 6 + NB;
class Mesh {
  constructor(baris, muka) { this.b = baris; this.f = muka; }
  static dariDasar(pos, muka) {
    const peta = new Map(), b = [];
    const f = muka.map((q) => q.map((i) => {
      if (!peta.has(i)) {
        peta.set(i, b.length);
        const r = new Float32Array(S); r.set(pos[i], 0); r.set(bobotDasar[i], IW); r[IC] = r[IC + 1] = r[IC + 2] = 1;
        petaMorf.forEach((m, k) => { const d = m.get(i); if (d) r.set(d, IM + k * 3); });
        r.asal = i; b.push(r);
      }
      return peta.get(i);
    }));
    return new Mesh(b, f);
  }
  p(i) { return [this.b[i][0], this.b[i][1], this.b[i][2]]; }
  setP(i, p) { this.b[i][0] = p[0]; this.b[i][1] = p[1]; this.b[i][2] = p[2]; }
  normal() {
    const n = this.b.map(() => [0, 0, 0]);
    for (const f of this.f) for (let k = 1; k < f.length - 1; k++) {
      const a = this.p(f[0]), c = V.silang(V.kurang(this.p(f[k]), a), V.kurang(this.p(f[k + 1]), a));
      for (const i of [f[0], f[k], f[k + 1]]) { n[i][0] += c[0]; n[i][1] += c[1]; n[i][2] += c[2]; }
    }
    return n.map(V.satuan);
  }
  tetangga() {
    const t = this.b.map(() => new Set());
    for (const f of this.f) f.forEach((a, k) => { const c = f[(k + 1) % f.length]; t[a].add(c); t[c].add(a); });
    return t.map((s) => [...s]);
  }
  tepi() {
    const e = new Map();
    for (const f of this.f) f.forEach((a, k) => { const c = f[(k + 1) % f.length], key = a < c ? a * 1e6 + c : c * 1e6 + a; const o = e.get(key); if (o) o.n++; else e.set(key, { a, c, n: 1 }); });
    return [...e.values()].filter((o) => o.n === 1);
  }
  rata(daftar) { const r = new Float32Array(S); for (const [i, w] of daftar) { const b = this.b[i]; for (let k = 0; k < S; k++) r[k] += b[k] * w; } return r; }
  subdiv() { // Catmull-Clark
    const n = this.b.length, baru = [], tepi = new Map(), titikF = [], vf = this.b.map(() => []), ve = this.b.map(() => []);
    this.f.forEach((f, fi) => { titikF.push(this.rata(f.map((i) => [i, 1 / f.length]))); f.forEach((a, k) => { vf[a].push(fi); const c = f[(k + 1) % f.length], key = a < c ? a * 1e6 + c : c * 1e6 + a; const o = tepi.get(key); if (o) o.f.push(fi); else { const e = { a, c, f: [fi] }; tepi.set(key, e); ve[a].push(e); ve[c].push(e); } }); });
    for (let i = 0; i < n; i++) {
      const r = new Float32Array(S), b = this.b[i], batas = ve[i].filter((e) => e.f.length === 1);
      if (batas.length) { for (let k = 0; k < S; k++) { r[k] = b[k] * 0.75; for (const e of batas.slice(0, 2)) r[k] += this.b[e.a === i ? e.c : e.a][k] * 0.125; } }
      else { const m = vf[i].length; for (let k = 0; k < S; k++) { let F = 0, R = 0; for (const f of vf[i]) F += titikF[f][k]; for (const e of ve[i]) R += (this.b[e.a][k] + this.b[e.c][k]) / 2; r[k] = (F / m + 2 * R / ve[i].length + (m - 3) * b[k]) / m; } }
      baru.push(r);
    }
    const idF = titikF.map((r) => baru.push(r) - 1);
    for (const e of tepi.values()) { const r = this.rata([[e.a, 0.5], [e.c, 0.5]]); if (e.f.length === 2) for (let k = 0; k < S; k++) r[k] = r[k] / 2 + (titikF[e.f[0]][k] + titikF[e.f[1]][k]) / 4; e.i = baru.push(r) - 1; }
    const E = (a, c) => tepi.get(a < c ? a * 1e6 + c : c * 1e6 + a).i;
    const muka = [];
    this.f.forEach((f, fi) => f.forEach((a, k) => muka.push([a, E(a, f[(k + 1) % f.length]), idF[fi], E(f[(k + f.length - 1) % f.length], a)])));
    return new Mesh(baru, muka);
  }
  potong(fn) { // simpan bagian fn>0, potongan rapi mengikuti garis nol
    const nilai = this.b.map((_, i) => fn(this.p(i), this.b[i])), cache = new Map(), b = [...this.b], muka = [];
    const iris = (a, c) => { const key = a < c ? a * 1e6 + c : c * 1e6 + a; if (!cache.has(key)) { const t = nilai[a] / (nilai[a] - nilai[c]); cache.set(key, b.push(this.rata([[a, 1 - t], [c, t]])) - 1); } return cache.get(key); };
    for (const f of this.f) {
      const q = [];
      f.forEach((a, k) => { const c = f[(k + 1) % f.length]; if (nilai[a] > 0) q.push(a); if (nilai[a] > 0 !== nilai[c] > 0) q.push(iris(a, c)); });
      if (q.length > 2) muka.push(q);
    }
    return new Mesh(b, muka).rapikan();
  }
  rapikan() { const peta = new Map(), b = []; const f = this.f.map((q) => q.map((i) => { if (!peta.has(i)) { peta.set(i, b.length); b.push(this.b[i]); } return peta.get(i); })); return new Mesh(b, f); }
  salin() { return new Mesh(this.b.map((r) => { const s = Float32Array.from(r); s.asal = r.asal; return s; }), this.f.map((f) => [...f])); }
  halus(kali, kuat = 0.5, min = null, kunciTepi = true, mulai = 0, akhir = 3) {
    const t = this.tetangga(), batas = new Set(kunciTepi ? this.tepi().flatMap((e) => [e.a, e.c]) : []);
    for (let it = 0; it < kali; it++) {
      const lama = this.b.map((r) => r.slice(mulai, akhir));
      this.b.forEach((r, i) => { if (batas.has(i) || !t[i].length) return; for (let k = mulai; k < akhir; k++) { let s = 0; for (const j of t[i]) s += lama[j][k - mulai]; r[k] += (s / t[i].length - lama[i][k - mulai]) * kuat; } });
      if (min) this.b.forEach((r, i) => { const d = V.titik(V.kurang(this.p(i), min.p[i]), min.n[i]), m = min.d(i); if (d < m) this.setP(i, V.tambah(this.p(i), min.n[i], m - d)); });
    }
    return this;
  }
  lipit(tebal, dalam, gelap = 0.75) { // kelim: tepi dilipat ke dalam supaya kain punya ketebalan
    const n = this.normal(), ring = new Map(), t = this.tetangga();
    const ambil = (i) => {
      if (!ring.has(i)) {
        let arah = [0, 0, 0]; const p = this.p(i); for (const j of t[i]) arah = V.tambah(arah, V.kurang(this.p(j), p)); arah = V.satuan(V.tambah(arah, n[i], -V.titik(arah, n[i])));
        const r1 = Float32Array.from(this.b[i]), r2 = Float32Array.from(this.b[i]);
        r1.set(V.tambah(p, n[i], -tebal), 0); r2.set(V.tambah(V.tambah(p, n[i], -tebal * 1.2), arah, dalam), 0);
        for (let k = 0; k < 3; k++) { r1[IC + k] *= gelap; r2[IC + k] *= gelap * 0.5; }
        ring.set(i, [this.b.push(r1) - 1, this.b.push(r2) - 1]);
      }
      return ring.get(i);
    };
    const tepi = this.tepi(); const arahMuka = new Set(this.f.flatMap((f) => f.map((a, k) => a * 1e6 + f[(k + 1) % f.length])));
    for (const { a, c } of tepi) { const [x, y] = arahMuka.has(a * 1e6 + c) ? [c, a] : [a, c]; const X = ambil(x), Y = ambil(y); this.f.push([x, y, Y[0], X[0]], [X[0], Y[0], Y[1], X[1]]); }
    return this;
  }
  gabung(m) { const n = this.b.length; this.b.push(...m.b); this.f.push(...m.f.map((f) => f.map((i) => i + n))); return this; }
}

/* ---------- pembangun satu orang ---------- */
function buatOrang(k) {
  const R = acak(k.benih), wanita = k.gender === "female", pos = dasar.v.map((p) => [...p]);
  const pakai = (nama, w) => { if (w) for (const [i, d] of target(nama)) pos[i] = V.tambah(pos[i], d, w); };
  const g = k.gender, umur = k.tua ?? 0;
  for (const [ras, w] of Object.entries(k.ras ?? { asian: 1 })) { pakai(`macrodetails/${ras}-${g}-young`, w * (1 - umur)); pakai(`macrodetails/${ras}-${g}-old`, w * umur); }
  const berat = k.berat ?? 0, mB = berat > 0 ? "maxweight" : "minweight";
  pakai(`macrodetails/universal-${g}-young-averagemuscle-averageweight`, (1 - Math.abs(berat)) * (1 - umur));
  pakai(`macrodetails/universal-${g}-young-averagemuscle-${mB}`, Math.abs(berat) * (1 - umur));
  if (k.kurus) { pakai(`macrodetails/universal-${g}-young-averagemuscle-averageweight`, -k.kurus); pakai(`macrodetails/universal-${g}-young-minmuscle-averageweight`, k.kurus); pakai("torso/torso-scale-horiz-decr", k.kurus * 0.45); }
  pakai(`macrodetails/universal-${g}-old-averagemuscle-averageweight`, umur);
  pakai(`macrodetails/height/${g}-young-averagemuscle-averageweight-maxheight`, 0.25);
  pakai(`macrodetails/proportions/${g}-young-averagemuscle-averageweight-idealproportions`, k.ideal ?? 0.5);
  for (const [n, w] of Object.entries(k.wajah ?? {})) pakai(n, w);

  const sendi = (b, ujung = "head") => { const id = rig.joints[rig.bones[b][ujung]]; const s = id.reduce((a, i) => V.tambah(a, pos[i]), [0, 0, 0]); return s.map((x) => x / id.length); };
  const T = Object.fromEntries(namaTulang.map((n) => [n, sendi(TULANG[n][1])]));
  T.pinggul = [0, (T.pahaL[1] + T.perut[1]) / 2, T.pahaL[2]];
  const ambilV = (nama) => { const s = new Set(dasar.g[nama].flat()); return [...s].map((i) => pos[i]); };
  const mata = ["l", "r"].map((s) => { const p = ambilV(`helper-${s}-eye`), lo = [9, 9, 9], hi = [-9, -9, -9]; for (const q of p) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], q[c]); hi[c] = Math.max(hi[c], q[c]); } return { c: lo.map((x, i) => (x + hi[i]) / 2), r: (hi[0] - lo[0] + hi[1] - lo[1]) / 4 }; });
  const eY = mata[0].c[1], eX = mata[0].c[0], eZ = mata[0].c[2] + mata[0].r;

  /* --- kulit --- */
  const besar = (nama) => { const m = new Map(); for (const n of nama) for (const [i, d] of target(n)) m.set(i, Math.max(m.get(i) ?? 0, V.panjang(d))); const mx = Math.max(...m.values()); for (const [i, x] of m) m.set(i, x / mx); return m; };
  const pBibir = besar(["mouth/mouth-upperlip-volume-incr", "mouth/mouth-lowerlip-volume-incr"]);
  const pPipi = besar(["cheek/l-cheek-volume-incr", "cheek/r-cheek-volume-incr"]);
  const pHidung = besar(["nose/nose-volume-incr", "nose/nose-point-width-incr"]);
  const pKelopak = besar([U + "eye-left-closure", U + "eye-right-closure"]);
  const pTelinga = besar(["ears/l-ear-scale-incr", "ears/r-ear-scale-incr"]);
  const ptT = [...pTelinga].filter(([, w]) => w > 0.6).map(([i]) => pos[i]).filter((p) => p[0] > 0), cT = ptT.reduce((a, p) => V.tambah(a, p, 1 / ptT.length), [0, 0, 0]);
  const diTelinga = (p) => Math.abs(p[0]) > cT[0] - 0.22 && ((p[1] - cT[1]) / 0.36) ** 2 + ((p[2] - cT[2]) / 0.24) ** 2 < 1;
  const batasRambut = (p) => { // tinggi garis rambut menurut arah (radian dari depan)
    const a = Math.abs(Math.atan2(p[0], p[2] - (T.kepala[2] + 0.25))), D = Math.PI / 180;
    const tabel = [[0, 0.74], [25, 0.72], [42, 0.62], [55, 0.42], [64, 0.12], [72, -0.02], [84, -0.08], [96, 0.16], [118, -0.25], [140, -0.55], [180, -0.62]];
    let i = 1; while (i < tabel.length - 1 && a > tabel[i][0] * D) i++;
    const [x0, y0] = tabel[i - 1], [x1, y1] = tabel[i];
    return eY + campur(y0, y1, halus(x0 * D, x1 * D, a));
  };
  const bibirZ = Math.max(...[...pBibir].filter(([, w]) => w > 0.5).map(([i]) => pos[i][2]));
  const gigi = [...ambilV("helper-upper-teeth"), ...ambilV("helper-lower-teeth")], gy0 = Math.min(...gigi.map((p) => p[1])), gy1 = Math.max(...gigi.map((p) => p[1]));
  const garisLeher = (p) => p[1] - (T.leher[1] - 0.06 - 0.42 * halus(0, 0.9, p[2] - T.leher[2]) + 0.1 * halus(0.3, 0.9, Math.abs(p[0])));
  const manset = (p) => { const s = p[0] > 0 ? "L" : "R", a = T["lenganBawah" + s], b = T["tangan" + s], d = V.kurang(b, a); return V.titik(V.kurang(p, a), d) / V.titik(d, d); };
  const diLengan = (p) => Math.abs(p[0]) > Math.abs(T.lenganBawahL[0]) - 0.3;
  let kulit = Mesh.dariDasar(pos, dasar.g.body);
  const WK = { dasar: [1, 1, 1], bibir: [0.86, 0.56, 0.55], rona: [1.06, 0.84, 0.78] };
  const nKulit = kulit.normal();
  kulit.b.forEach((r, iv) => {
    const i = r.asal, p = pos[i]; let c = [...WK.dasar];
    const ke = (w, t) => { c = c.map((x, j) => campur(x, t[j], jepit(t.length ? w : 0))); };
    ke((pPipi.get(i) ?? 0) * 0.6, WK.rona); ke((pHidung.get(i) ?? 0) * 0.5, WK.rona); ke((pTelinga.get(i) ?? 0) * 0.5, [1.05, 0.8, 0.74]);
    ke((pKelopak.get(i) ?? 0) * 0.35, [0.84, 0.72, 0.68]);
    const b = pBibir.get(i) ?? 0; if (Math.abs(p[0]) < 0.34) ke(halus(0.12, 0.5, b), wanita ? [0.88, 0.45, 0.45] : WK.bibir);
    if (Math.abs(p[0]) < 0.36 && p[1] > gy0 + 0.0 && p[1] < gy1 + 0.1 && p[2] > 0.2 && p[2] < bibirZ - 0.16 - Math.abs(p[0]) * 0.55) ke(1, [0.35, 0.1, 0.1]);
    if (Math.abs(p[0]) < 0.38 && p[1] > gy0 - 0.3 && p[1] < gy1 + 0.25 && p[2] > 0.6 && p[2] < bibirZ - 0.02 && nKulit[iv][2] < -0.15) ke(1, [0.35, 0.1, 0.1]);
    if (!wanita && p[1] < eY - 0.5 && p[1] > T.kepala[1] - 0.6 && p[2] > 0.3 && b < 0.1) ke(0.16, [0.72, 0.7, 0.7]);
    if (p[1] > batasRambut(p) + 0.02 && !diTelinga(p)) ke(0.97 * halus(0, 0.1, p[1] - batasRambut(p)), [0.05, 0.05, 0.06]);
    r.set(c, IC);
  });
  const telanjang = k.lenganPendek ? 0.0 : 0.62;
  kulit = kulit.potong((p) => Math.max(garisLeher(p) + 0.35, diLengan(p) ? (k.lenganPendek ? 1 : manset(p) - telanjang) : -1, k.rok && p[1] < T.betisL[1] + 0.9 && !diLengan(p) ? 1 : -1));
  if (k.rinci) kulit = kulit.subdiv();

  /* --- kain --- */
  const ketat = Mesh.dariDasar(pos, dasar.g["helper-tights"]);
  const kain = ({ potong, tebal, halusKali, min, lipatan = 0, sub = 1, kelim = 0.05, benih = 0, warna }) => {
    let m = potong(k.rinci ? ketat.salin().subdiv() : ketat.salin());
    const p0 = m.b.map((_, i) => m.p(i)), n = m.normal();
    m.b.forEach((_, i) => m.setP(i, V.tambah(p0[i], n[i], tebal(p0[i]))));
    m.halus(halusKali, 0.5, { p: p0, n, d: (i) => min(p0[i]) }, false).halus(4, 0.5, null, false, IW, IW + NB);
    for (let s = 0; s < sub; s++) m = m.subdiv();
    if (lipatan) {
      const nn = m.normal();
      m.b.forEach((_, i) => { const p = m.p(i), h = lipatanKain(p, benih) * lipatan; m.setP(i, V.tambah(p, nn[i], h)); const g = 1 + jepit(h / lipatan, -1, 1) * 0.1; for (let c = 0; c < 3; c++) m.b[i][IC + c] = g; });
    }
    if (warna) m.b.forEach((r, i) => { const c = warna(m.p(i)); for (let j = 0; j < 3; j++) r[IC + j] *= c[j] ?? c; });
    return kelim ? m.lipit(kelim, 0.25) : m;
  };
  const dekat = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  const lipatanKain = (p, benih) => { // kerutan menebal di siku, lutut, ujung lengan, pinggang
    let w = 0.25, u;
    if (diLengan(p) || Math.abs(p[0]) > Math.abs(T.lenganAtasL[0]) + 0.3) { const t = manset(p); w = 0.3 + dekat(t, 0, 0.3) + 0.8 * dekat(t, 0.85, 0.22); u = [p[0] * 1.2, t * 9, p[2] * 1.2]; }
    else if (p[1] < T.pahaL[1]) { w = 0.35 + 0.9 * dekat(p[1], T.betisL[1], 0.7) + 1.1 * dekat(p[1], T.kakiL[1] + 0.5, 0.6) + 0.6 * dekat(p[1], T.pahaL[1] - 0.3, 0.4); u = [p[0] * 1.6, p[1] * 3.4 + p[0] * 1.5, p[2] * 1.6]; }
    else { w = 0.35 + 0.7 * dekat(p[1], T.pinggul[1] + 0.4, 0.7); u = [p[0] * 1.3, p[1] * 2.2 + Math.abs(p[0]) * 1.6, p[2] * 1.3]; }
    const r = derau(u[0] + benih, u[1], u[2]) + 0.5 * derau(u[0] * 2.3, u[1] * 2.1 + benih, u[2] * 2.3);
    return w * (1 - Math.abs(r) * 1.7);
  };
  const pinggangY = T.pinggul[1] + 0.62, bagian = {};
  const dalamLengan = (p) => diLengan(p) ? manset(p) : -1;
  if (!k.rok) bagian.celana = kain({
    potong: (m) => m.potong((p) => Math.min(pinggangY - p[1], diLengan(p) ? -1 : 1)).potong((p) => p[1] - (k.rok ? T.betisL[1] + 1.1 : T.kakiL[1] + 0.05)),
    tebal: (p) => campur(0.3, 0.1, halus(T.kakiL[1], T.pahaL[1] + 0.6, p[1])) * (k.longgar ?? 1),
    min: (p) => campur(0.14, 0.05, halus(T.kakiL[1], T.pahaL[1], p[1])), halusKali: k.rinci ? 26 : 16, lipatan: 0.045, benih: 7, sub: k.rinci ? 1 : 0,
  });
  const luar = k.luaran !== false;
  bagian.kaus = kain({
    potong: (m) => m.potong((p) => Math.min(-garisLeher(p), diLengan(p) ? (luar ? -1 : (k.lenganPendek ? 0.1 : 0.86) - manset(p)) : 1)).potong((p) => p[1] - (T.pinggul[1] - (luar ? 0.35 : 0.5))),
    tebal: (p) => 0.14, min: (p) => 0.07 + 0.05 * halus(T.dada[1], T.pinggul[1], p[1]), halusKali: 14, lipatan: 0.03, benih: 3, sub: k.rinci ? 1 : 0,
  });
  if (luar) {
    const bawah = T.pinggul[1] - (k.luaran === "mantel" ? 1.7 : k.luaran === "jas" ? 1.1 : 0.55), jas = k.luaran === "jas" || k.luaran === "mantel";
    bagian.jaket = kain({
      potong: (m) => m.potong((p) => Math.min(T.leher[1] + (jas ? -0.1 : 0.16) - 0.25 * halus(0, 0.8, p[2] - T.leher[2]) - p[1], diLengan(p) ? 0.93 - manset(p) : 1)).potong((p) => p[1] - bawah)
        .potong((p) => p[2] < T.dada[2] + 0.1 ? 1 : Math.abs(p[0]) - (jas ? 0.04 + 0.95 * halus(T.dada[1] - 0.6, T.leher[1] + 0.2, p[1]) ** 1.4 * 0.75 : 0.34 + 0.16 * halus(T.pinggul[1], T.leher[1], p[1]))),
      tebal: (p) => diLengan(p) ? campur(0.17, 0.13, halus(0.6, 0.95, manset(p))) : 0.2 + 0.32 * halus(T.dada[1] + 0.6, T.pinggul[1], p[1]), min: (p) => (dalamLengan(p) > -1 ? 0.1 : campur(0.2, 0.3, halus(T.dada[1], T.pinggul[1], p[1]))), halusKali: k.rinci ? 22 : 14, lipatan: 0.055, benih: 11, sub: k.rinci ? 1 : 0, kelim: 0.09,
      warna: (p) => { if (jas) return 1; const t = dalamLengan(p), rib = p[1] < bawah + 0.42 && t < 0 ? 1 : t > 0.84 ? 1 : p[1] > T.leher[1] - 0.18 && Math.abs(p[0]) < 0.9 ? 1 : 0; return rib ? 0.55 : 1; },
    });
  }
  if (k.rok) { const m = Mesh.dariDasar(pos, dasar.g["helper-skirt"]).potong((p) => p[1] - (T.betisL[1] - (k.rok === "panjang" ? 1.6 : 0.1))).subdiv(); m.halus(6, 0.5, null, false).lipit(0.05, 0.3); bagian.rok = m; }

  /* --- sepatu: irisan melintang dari tumit ke ujung --- */
  bagian.sepatu = new Mesh([], []); bagian.sol = new Mesh([], []);
  const kakiV = (s) => { const t = new Set(dasar.g.body.flat()); return [...t].filter((i) => bobotDasar[i][idTulang["kaki" + s]] + bobotDasar[i][idTulang["jari" + s]] > 0.5).map((i) => pos[i]); };
  const lantai = Math.min(...kakiV("L").map((p) => p[1])) - 0.26;
  for (const s of ["L", "R"]) {
    const q = kakiV(s), z0 = Math.min(...q.map((p) => p[2])) - 0.1, z1 = Math.max(...q.map((p) => p[2])) + 0.16, NZ = 22, NA = 24, L = z1 - z0;
    const irisan = (t) => { const z = z0 + L * t, d = q.filter((p) => Math.abs(p[2] - z) < 0.16); return d.length > 3 ? [Math.min(...d.map((p) => p[0])), Math.max(...d.map((p) => p[0])), Math.max(...d.map((p) => p[1]))] : null; };
    const dt = Array.from({ length: NZ + 1 }, (_, i) => irisan(i / NZ)); for (let i = 1; i <= NZ; i++) dt[i] ??= dt[i - 1]; for (let i = NZ - 1; i >= 0; i--) dt[i] ??= dt[i + 1];
    const baris = (p, t, w) => { const r = new Float32Array(S); r.set(p, 0); const j = halus(0.58, 0.74, t); r[IW + idTulang["kaki" + s]] = 1 - j; r[IW + idTulang["jari" + s]] = j; r.set([w, w, w], IC); return r; };
    const buat = (tujuan, fn) => { const o = tujuan.b.length; for (let i = 0; i <= NZ; i++) for (let a = 0; a < NA; a++) tujuan.b.push(fn(i / NZ, (a / NA) * Math.PI * 2, dt[i])); for (let i = 0; i < NZ; i++) for (let a = 0; a < NA; a++) { const A = o + i * NA + a, B = o + i * NA + ((a + 1) % NA); tujuan.f.push([A, B, B + NA, A + NA]); } tujuan.f.push(Array.from({ length: NA }, (_, a) => o + NA - 1 - a), Array.from({ length: NA }, (_, a) => o + NZ * NA + a)); };
    const ujung = (t) => Math.sqrt(jepit(1 - (jepit((t - 0.8) / 0.2)) ** 2.4)) * Math.sqrt(jepit(1 - (jepit((0.12 - t) / 0.12)) ** 2.2)) * 0.93 + 0.07;
    const sup = (c, e) => Math.sign(c) * Math.abs(c) ** e;
    buat(bagian.sepatu, (t, a, d) => { const u = ujung(t), cx = (d[0] + d[1]) / 2, w = (Math.min(d[1] - d[0], 1.06) / 2 + 0.06) * u, h0 = lantai + 0.2, atas = campur(Math.min(d[2] + 0.1, T["kaki" + s][1] + 0.3), lantai + 0.66, halus(0.3, 0.85, t)), h = (atas - h0) * (0.55 + 0.45 * u), y = Math.sin(a) > 0 ? sup(Math.sin(a), 0.8) * h : 0; return baris([cx + sup(Math.cos(a), 0.75) * w, h0 + y, z0 + L * t], t, t > 0.82 ? 0.93 : 1); });
    buat(bagian.sol, (t, a, d) => { const u = ujung(t), cx = (d[0] + d[1]) / 2, w = (Math.min(d[1] - d[0], 1.06) / 2 + 0.11) * u; return baris([cx + sup(Math.cos(a), 0.6) * w, lantai + 0.14 + sup(Math.sin(a), 0.35) * (0.14 + 0.03 * halus(0.8, 1, t)), z0 - 0.04 + (L + 0.1) * t], t, 1); });
    if (k.rinci) for (let i = 0; i < 5; i++) { // tali
      const t = 0.42 + i * 0.065, d = dt[Math.round(t * NZ)], cx = (d[0] + d[1]) / 2, atas = campur(Math.min(d[2] + 0.1, T["kaki" + s][1] + 0.3), lantai + 0.66, halus(0.3, 0.85, t)), o = bagian.sol.b.length, h = (atas - lantai - 0.2) * 0.99;
      for (let x = 0; x <= 8; x++) for (let c = 0; c < 4; c++) { const X = (x / 8 - 0.5) * 0.5, w = (d[1] - d[0]) / 2 + 0.06, y = lantai + 0.2 + h * Math.sqrt(1 - Math.min(0.95, (X / w) ** 2)) ** 0.9 + 0.01; bagian.sol.b.push(baris([cx + X, y + [0.028, 0.028, -0.02, -0.02][c], z0 + L * t + [-0.035, 0.035, 0.035, -0.035][c]], t, 1)); }
      for (let x = 0; x < 8; x++) for (let c = 0; c < 4; c++) { const A = o + x * 4 + c, B = o + x * 4 + ((c + 1) % 4); bagian.sol.f.push([A, A + 4, B + 4, B]); }
    }
  }

  /* --- rambut: ribuan untai meruncing yang mengikuti arah sisir --- */
  const kepalaM = Mesh.dariDasar(pos, dasar.g.body.filter((f) => f.every((i) => pos[i][1] > T.kepala[1] - 0.3)));
  const kn = kepalaM.normal(), kp = kepalaM.b.map((_, i) => kepalaM.p(i)), telinga = kp.map(diTelinga);
  const kulitKepala = kepalaM.f.filter((f) => f.every((i) => kp[i][1] > batasRambut(kp[i]) && !telinga[i]));
  const puncak = Math.max(...kp.map((p) => p[1])), pusat = [0, eY + 0.25, T.kepala[2] + 0.25], ubun = [0.12, puncak, pusat[2] - 0.45];
  const bolaKepala = kp.map((p, i) => ({ p, n: kn[i] })).filter((o, i) => o.p[1] > eY - 1.0 && !telinga[i]);
  const keluar = (p, jarak) => { let d = 1e9, o; for (const q of bolaKepala) { const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2; if (e < d) { d = e; o = q; } } const t = V.titik(V.kurang(p, o.p), o.n); return d < 1.2 && t < jarak ? V.tambah(p, o.n, jarak - t) : p; };
  const untai = (m, titik, lebar, tebal, warna, sisi = 5) => {
    const o = m.b.length, n = titik.length; let N0;
    for (let i = 0; i < n; i++) {
      const t = V.satuan(V.kurang(titik[Math.min(n - 1, i + 1)], titik[Math.max(0, i - 1)])), luarN = V.satuan(V.kurang(titik[i], pusat));
      const b = V.satuan(V.silang(t, N0 ?? luarN)), nn = V.silang(b, t); N0 = nn; const s = i / (n - 1), k = Math.max(0.03, (1 - s ** 2.2) * (0.55 + 0.45 * halus(0, 0.25, s)));
      for (let a = 0; a < sisi; a++) { const th = (a / sisi) * Math.PI * 2, r = new Float32Array(S); r.set(V.tambah(V.tambah(titik[i], b, Math.cos(th) * lebar * k), nn, Math.sin(th) * tebal * k), 0); r[IW + idTulang.kepala] = 1; const w = warna * (0.75 + 0.35 * s); r.set([w, w, w], IC); m.b.push(r); }
    }
    for (let i = 0; i < n - 1; i++) for (let a = 0; a < sisi; a++) { const A = o + i * sisi + a, B = o + i * sisi + ((a + 1) % sisi); m.f.push([A, B, B + sisi, A + sisi]); }
    m.f.push(Array.from({ length: sisi }, (_, a) => o + sisi - 1 - a));
  };
  const rambut = new Mesh([], []);
  {
    const luas = kulitKepala.map((f) => V.panjang(V.silang(V.kurang(kp[f[2]], kp[f[0]]), V.kurang(kp[f[3] ?? f[1]], kp[f[1]])))), total = luas.reduce((a, b) => a + b, 0);
    const N = k.rinci ? 5200 : 900, skala = k.rinci ? 0.72 : 1.9;
    for (let i = 0; i < N; i++) {
      let u = R() * total, fi = 0; while (u > luas[fi] && fi < luas.length - 1) u -= luas[fi++];
      const f = kulitKepala[fi], s = R(), t = R(), bil = (A) => { const q = [0, 0, 0]; [[0, (1 - s) * (1 - t)], [1, s * (1 - t)], [2, s * t], [3, (1 - s) * t]].forEach(([c, w]) => { const a = A[f[c] ?? f[0]]; for (let j = 0; j < 3; j++) q[j] += a[j] * w; }); return q; };
      let p = bil(kp); const n = V.satuan(bil(kn)); const tinggi = halus(eY + 0.45, eY + 0.95, p[1]), depan = halus(pusat[2] - 0.1, pusat[2] + 0.75, p[2]);
      let arah = V.kurang(p, ubun); arah[1] *= 0.3; arah = V.satuan(arah);
      let pj, lift, grav, rapat;
      if (k.gaya === "panjang" || k.gaya === "bob") {
        const sisi = Math.sign(p[0] - 0.1) || 1; arah = V.satuan(V.tambah([sisi * (0.9 + 0.4 * depan), -0.35, -0.3 * depan + 0.1], arah, 0.5));
        pj = (k.gaya === "bob" ? 1.9 : 3.3) * (0.8 + 0.3 * R()) * campur(0.62, 1, tinggi); lift = 0.02; grav = 0.9; rapat = 0.09;
      } else if (k.gaya === "kuncir") { arah = V.satuan(V.kurang([0, eY + 0.45, pusat[2] - 1.05], p)); pj = Math.min(1.6, V.panjang(V.kurang([0, eY + 0.45, pusat[2] - 1.0], p))); lift = 0.05; grav = 0; rapat = 0.05; }
      else {
        // potongan modern: samping tipis, atas panjang bertekstur, poni disisir ke samping
        const belah = k.belah ?? 1;
        const pinggir = halus(0.38, 0.62, Math.abs(p[0]));
        arah = V.satuan(V.tambah(V.satuan([arah[0] * 0.4, arah[1], arah[2] * 0.6]), [belah * (0.75 + 0.5 * depan) * tinggi, 0.1, campur(0.5, 0.15, depan) * tinggi], 1)); if (tinggi < 0.35) arah = V.satuan(V.tambah(arah, [0, -0.9, -0.5], 1));
        pj = campur(0.17, campur(0.55, 1.05, depan), tinggi ** 1.5) * campur(1, 0.5, pinggir) * (0.75 + 0.5 * R()); lift = campur(0.06, 0.42 + 0.5 * depan, tinggi); grav = campur(0.4, 0.17, tinggi); rapat = campur(0.02, 0.12, tinggi);
      }
      arah = V.satuan([arah[0] + (R() - 0.5) * 0.34, arah[1] + (R() - 0.5) * 0.2, arah[2] + (R() - 0.5) * 0.34]);
      arah = V.satuan(V.tambah(V.tambah(arah, n, -V.titik(arah, n)), n, lift));
      const ruas = k.rinci ? (tinggi < 0.3 ? 3 : 7) : 5, titik = [V.tambah(p, n, -0.02)], ld = pj / ruas; let d = arah;
      for (let j = 0; j < ruas; j++) { p = V.tambah(p, d, ld); d = V.satuan(V.tambah(d, [0, -1, 0], grav * (0.5 + j * 0.25))); const q = keluar(p, rapat * (0.6 + 0.8 * R()) + 0.02); d = V.satuan(V.tambah(d, V.kurang(q, p), 2)); if (k.gaya === "kuncir") d = V.satuan(V.kurang([0, eY + 0.45, pusat[2] - 1.05], q)); p = q; titik.push(p); }
      untai(rambut, titik, campur(0.045, 0.07, tinggi) * skala * (0.7 + 0.6 * R()), 0.02 * skala, 0.75 + 0.5 * R(), 3);
    }
    if (k.gaya === "kuncir") for (let i = 0; i < 60; i++) { let p = [(R() - 0.5) * 0.25, eY + 0.45 + (R() - 0.5) * 0.25, pusat[2] - 1.0], d = V.satuan([(R() - 0.5) * 0.5, 0.25, -1]); const tk = [p]; for (let j = 0; j < 8; j++) { p = V.tambah(p, d, 0.28); d = V.satuan(V.tambah(d, [0, -1, 0], 0.5)); tk.push(p); } untai(rambut, tk, 0.11, 0.05, 0.7 + 0.5 * R(), 4); }
  }
  bagian.rambut = rambut;

  /* --- alis: goresan pendek di atas tulang alis, ikut morf kulit terdekat --- */
  const alis = new Mesh([], []), muka = kepalaM.b.map((r, i) => ({ r, p: kp[i], n: kn[i] })).filter((o) => o.p[2] > pusat[2] + 0.3 && o.p[1] > eY - 0.2 && o.p[1] < eY + 0.8);
  const garisAlis = (x) => eY + 0.235 + 0.065 * halus(eX - 0.2, eX + 0.14, x) - 0.07 * halus(eX + 0.12, eX + 0.34, x);
  for (const s of [1, -1]) for (let i = 0; i < (k.rinci ? 260 : 60); i++) {
    const u = R(), x = campur(eX - 0.155, eX + 0.25, u), tebalA = (wanita ? 0.024 : 0.034) * (1 - 0.65 * u) * (0.6 + 0.4 * halus(0, 0.12, u)), y = garisAlis(x) + (R() * 2 - 1) * tebalA;
    const dek = muka.map((o) => ({ o, d: (o.p[0] - s * x) ** 2 + (o.p[1] - y) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 4); let w = 0, z = 0, n = [0, 0, 0]; for (const { o, d } of dek) { const q = 1 / (d + 1e-4); w += q; z += o.p[2] * q; n = V.tambah(n, o.n, q); } z /= w; n = V.satuan(n);
    const d = V.satuan([s * campur(0.35, 1, halus(0, 0.35, u)), campur(0.55, -0.25, halus(0, 0.45, u)), -0.35 * u]), awal = alis.b.length, pj = 0.075 + R() * 0.04, L = k.rinci ? 0.008 : 0.018;
    untai(alis, [0, 1, 2].map((j) => V.tambah(V.tambah([s * x, y, z], n, 0.012 + 0.006 * (j % 2)), d, (pj * j) / 2)), L, L * 0.7, 0.8 + R() * 0.4, 3);
    for (let v = awal; v < alis.b.length; v++) alis.b[v].set(dek[0].o.r.subarray(IM), IM);
  }
  bagian.alis = alis;

  const bulu = Mesh.dariDasar(pos, Object.keys(dasar.g).filter((g) => /eyelashes-2/.test(g)).flatMap((g) => dasar.g[g])); bulu.b.forEach((r) => { const m = mata[r[0] > 0 ? 0 : 1], d = V.kurang([r[0], r[1], r[2]], m.c), l = V.panjang(d), q = m.r * 1.06; r.set(V.tambah(m.c, d, campur(q, l, 0.4) / l), 0); }); bulu.b.forEach((r) => r.set([1, 1, 1], IC)); bagian.bulu = bulu;
  const gigiM = Mesh.dariDasar(pos, [...dasar.g["helper-upper-teeth"], ...dasar.g["helper-lower-teeth"]]); gigiM.b.forEach((r) => { r[2] -= 0.06; r[0] *= 0.94; if (r[1] > (gy0 + gy1) / 2) r[1] -= 0.1; }); bagian.gigi = k.rinci ? gigiM.subdiv() : gigiM;
  const lidah = Mesh.dariDasar(pos, dasar.g["helper-tongue"]); lidah.b.forEach((r) => { r[2] -= 0.22; r[1] -= 0.2; }); if (k.rinci) bagian.lidah = lidah;
  bagian.kulit = kulit;

  /* --- skala ke meter, kaki di y=0 --- */
  const skala = (k.tinggi ?? 1.7) / (puncak - lantai), ubah = (p) => [p[0] * skala, (p[1] - lantai) * skala, (p[2] - T.pinggul[2]) * skala];
  return { bagian, T: Object.fromEntries(Object.entries(T).map(([n, p]) => [n, ubah(p)])), skala, ubah, mata: mata.map((m) => ({ c: ubah(m.c), r: m.r * skala })) };
}

/* ---------- GLB ---------- */
function tulisGLB(berkas, o, pakaiMorf) {
  const gl = { asset: { version: "2.0", generator: "buat-manusia.mjs", copyright: "Mesh dasar: MakeHuman (CC0)" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [], skins: [], materials: [] }, potongan = []; let ofs = 0;
  const bv = (arr, tujuan) => { const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), isi = (4 - (buf.length % 4)) % 4; potongan.push(buf, Buffer.alloc(isi)); gl.bufferViews.push({ buffer: 0, byteOffset: ofs, byteLength: buf.length, ...(tujuan ? { target: tujuan } : {}) }); ofs += buf.length + isi; return gl.bufferViews.length - 1; };
  const acc = (arr, type, ct, count, tujuan, extra = {}) => gl.accessors.push({ bufferView: bv(arr, tujuan), componentType: ct, count, type, ...extra }) - 1;
  gl.nodes.push({ name: "orang", children: [1], extras: { mata: o.mata } });
  namaTulang.forEach((n) => { const ind = TULANG[n][0], a = o.T[n], b = ind ? o.T[ind] : [0, 0, 0]; gl.nodes.push({ name: n, translation: V.kurang(a, b) }); });
  namaTulang.forEach((n, i) => { const ind = TULANG[n][0]; if (ind) (gl.nodes[1 + idTulang[ind]].children ??= []).push(i + 1); });
  const ibm = new Float32Array(NB * 16); namaTulang.forEach((n, i) => { ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, ...o.T[n].map((x) => -x), 1], i * 16); });
  gl.skins.push({ joints: namaTulang.map((_, i) => i + 1), skeleton: 1, inverseBindMatrices: acc(ibm, "MAT4", 5126, NB) });
  let segi = 0;
  for (const [nama, m] of Object.entries(o.bagian)) {
    const n = m.b.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 4), J = new Uint8Array(n * 4), W = new Float32Array(n * 4), nn = m.normal();
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    m.b.forEach((r, i) => {
      const p = o.ubah([r[0], r[1], r[2]]); P.set(p, i * 3); N.set(nn[i], i * 3); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[i * 3 + c]); hi[c] = Math.max(hi[c], P[i * 3 + c]); C[i * 4 + c] = jepit(r[IC + c] / 1.25) * 255; } C[i * 4 + 3] = 255;
      const t = []; for (let b = 0; b < NB; b++) if (r[IW + b] > 1e-4) t.push([r[IW + b], b]); t.sort((a, b) => b[0] - a[0]); const q = t.slice(0, 4), jml = q.reduce((a, b) => a + b[0], 0) || 1; if (!q.length) q.push([1, idTulang.kepala]); q.forEach(([w, b], c) => { J[i * 4 + c] = b; W[i * 4 + c] = w / jml; });
    });
    const tri = m.f.flatMap((f) => Array.from({ length: f.length - 2 }, (_, k) => [f[0], f[k + 1], f[k + 2]])).flat(); segi += tri.length / 3;
    const prim = { attributes: { POSITION: acc(P, "VEC3", 5126, n, 34962, { min: lo, max: hi }), NORMAL: acc(N, "VEC3", 5126, n, 34962), COLOR_0: acc(C, "VEC4", 5121, n, 34962, { normalized: true }), JOINTS_0: acc(J, "VEC4", 5121, n, 34962), WEIGHTS_0: acc(W, "VEC4", 5126, n, 34962) }, indices: acc(new Uint32Array(tri), "SCALAR", 5125, tri.length, 34963), material: gl.materials.push({ name: nama, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.7 }, doubleSided: true }) - 1 };
    const mesh = { name: nama, primitives: [prim] };
    if (pakaiMorf && ["kulit", "alis", "bulu", "gigi", "lidah"].includes(nama)) {
      mesh.weights = namaMorf.map(() => 0); mesh.extras = { targetNames: namaMorf };
      const jarang = (arr) => { const id = [], isi = [], mn = [0, 0, 0], mx = [0, 0, 0]; for (let i = 0; i < n; i++) { const d = arr(i); if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) > 2e-5) { id.push(i); isi.push(...d); for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], Math.fround(d[c])); mx[c] = Math.max(mx[c], Math.fround(d[c])); } } } if (!id.length) { id.push(0); isi.push(0, 0, 0); } return gl.accessors.push({ componentType: 5126, count: n, type: "VEC3", min: mn, max: mx, sparse: { count: id.length, indices: { bufferView: bv(new Uint32Array(id)), componentType: 5125 }, values: { bufferView: bv(new Float32Array(isi)) } } }) - 1; };
      prim.targets = namaMorf.map((_, k) => {
        const q = new Mesh(m.b.map((r) => { const s = Float32Array.of(r[0] + r[IM + k * 3], r[1] + r[IM + k * 3 + 1], r[2] + r[IM + k * 3 + 2]); return s; }), m.f), qn = nama === "kulit" ? q.normal() : nn;
        return { POSITION: jarang((i) => [0, 1, 2].map((c) => m.b[i][IM + k * 3 + c] * o.skala)), NORMAL: jarang((i) => { const g = V.kurang(qn[i], nn[i]); return V.panjang(g) > 0.01 ? g : [0, 0, 0]; }) };
      });
    }
    gl.meshes.push(mesh); gl.nodes[0].children.push(gl.nodes.push({ name: nama, mesh: gl.meshes.length - 1, skin: 0 }) - 1);
  }
  gl.buffers.push({ byteLength: ofs });
  let j = Buffer.from(JSON.stringify(gl)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const bin = Buffer.concat(potongan), h = Buffer.alloc(20), hb = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + j.length + bin.length, 8); h.writeUInt32LE(j.length, 12); h.writeUInt32LE(0x4e4f534a, 16); hb.writeUInt32LE(bin.length, 0); hb.writeUInt32LE(0x004e4942, 4);
  writeFileSync(berkas, Buffer.concat([h, j, hb, bin])); console.log(berkas, (bin.length / 1e6).toFixed(1) + " MB", Math.round(segi) + " segitiga");
}

const ORANG = {
  tokoh: { rinci: true, benih: 11, gender: "male", tinggi: 1.72, berat: -0.2, kurus: 0.65, ideal: 0.25, ras: { asian: 0.72, caucasian: 0.1, african: 0.18 }, luaran: "bomber",
    wajah: { "eyes/l-eye-scale-incr": 0.45, "eyes/r-eye-scale-incr": 0.45, "eyes/l-eye-height2-incr": 0.3, "eyes/r-eye-height2-incr": 0.3, "mouth/mouth-lowerlip-volume-incr": 0.2, "nose/nose-width2-incr": 0.15, "nose/nose-point-up": 0.25, "chin/chin-width-decr": 0.25, "head/head-oval": 0.35, "cheek/l-cheek-bones-incr": 0.15, "cheek/r-cheek-bones-incr": 0.15 } },
  warga1: { benih: 21, gender: "male", tinggi: 1.71, berat: 0.1, luaran: "jas", tua: 0.25, belah: -1, wajah: { "head/head-square": 0.4 } },
  warga2: { benih: 22, gender: "female", tinggi: 1.6, berat: -0.2, gaya: "bob", luaran: "mantel", wajah: { "head/head-oval": 0.5 } },
  warga3: { benih: 23, gender: "male", tinggi: 1.75, berat: -0.3, luaran: "bomber", wajah: { "head/head-rectangular": 0.4 } },
  warga4: { benih: 24, gender: "female", tinggi: 1.57, gaya: "panjang", luaran: false, rok: "panjang", wajah: { "head/head-round": 0.4 } },
  warga5: { benih: 25, gender: "female", tinggi: 1.62, gaya: "kuncir", luaran: "bomber", berat: 0.1 },
  warga6: { benih: 26, gender: "male", tinggi: 1.67, luaran: false, berat: 0.35, belah: -1, tua: 0.4, wajah: { "head/head-round": 0.5 } },
};
const pilih = process.env.ORANG?.split(",") ?? Object.keys(ORANG);
for (const n of pilih) tulisGLB(join(KELUAR, n + ".glb"), buatOrang(ORANG[n]), !!ORANG[n].rinci);
