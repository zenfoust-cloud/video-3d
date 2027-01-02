/// <reference types="vite/client" />
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/noto-sans-jp/700.css";
import "@fontsource/dela-gothic-one/400.css";
import "./Rp20Juta.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as klonKerangka } from "three/examples/jsm/utils/SkeletonUtils.js";

/* ================================================================== */
/* 1. UTILITAS                                                          */
/* ================================================================== */

const LEBAR = 1080;
const TINGGI = 1920;
const FPS = 30;
type V3 = [number, number, number];

const jepit = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const campur = (a: number, b: number, t: number) => a + (b - a) * t;
const campur3 = (a: V3, b: V3, t: number): V3 => [campur(a[0], b[0], t), campur(a[1], b[1], t), campur(a[2], b[2], t)];
/** Kurva halus 0..1 di antara a dan b (kecepatan dan percepatan nol di kedua ujung). */
const halus = (a: number, b: number, x: number) => {
  const t = jepit((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
/** Naik di antara a-b, lalu turun di antara c-d. */
const puncak = (a: number, b: number, c: number, d: number, x: number) => halus(a, b, x) * (1 - halus(c, d, x));
const pegas = (t: number) => (t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(9 * t));
const acak = (benih: number) => () => {
  benih = (benih + 0x6d2b79f5) | 0;
  let t = Math.imul(benih ^ (benih >>> 15), 1 | benih);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Derau 1D halus -1..1, dipakai untuk gerak kecil yang tidak berulang. */
const goyang = (t: number, benih = 0) => {
  const h = (n: number) => { const s = Math.sin(n * 127.1 + benih * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(t), f = t - i;
  return campur(h(i), h(i + 1), f * f * (3 - 2 * f));
};
const v3 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
const rupiah = (n: number) => "Rp" + Math.round(n).toLocaleString("id-ID");
const yen = (n: number) => "¥" + Math.round(n).toLocaleString("id-ID");

/* ================================================================== */
/* 2. TEKSTUR DAN MATERIAL PROSEDURAL                                   */
/* ================================================================== */

const kanvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
};
const jadiTekstur = (c: HTMLCanvasElement, warna = true) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (warna) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
/** Ubah peta tinggi (kanvas abu-abu) menjadi normal map. */
const normalDari = (c: HTMLCanvasElement, kuat: number) => {
  const { width: w, height: h } = c, s = c.getContext("2d")!.getImageData(0, 0, w, h).data, [o, g] = kanvas(w, h), d = g.createImageData(w, h);
  const H = (x: number, y: number) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * kuat, ny = (H(x, y + 1) - H(x, y - 1)) * kuat, l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    d.data[i] = (nx * l * 0.5 + 0.5) * 255; d.data[i + 1] = (ny * l * 0.5 + 0.5) * 255; d.data[i + 2] = (l * 0.5 + 0.5) * 255; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return jadiTekstur(o, false);
};
const taburDerau = (g: CanvasRenderingContext2D, w: number, h: number, kuat: number, benih = 1, butir = 1) => {
  const R = acak(benih), d = g.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y += butir) for (let x = 0; x < w; x += butir) {
    const n = (R() - 0.5) * kuat;
    for (let j = 0; j < butir; j++) for (let i = 0; i < butir; i++) { const k = ((y + j) * w + x + i) * 4; d.data[k] += n; d.data[k + 1] += n; d.data[k + 2] += n; }
  }
  g.putImageData(d, 0, 0);
};
const noda = (g: CanvasRenderingContext2D, w: number, h: number, n: number, warna: string, benih: number, r0 = 20, r1 = 120) => {
  const R = acak(benih);
  for (let i = 0; i < n; i++) {
    const x = R() * w, y = R() * h, r = campur(r0, r1, R());
    for (const [dx, dy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      q.addColorStop(0, warna); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
};

type NamaMat = "doff" | "kilap" | "logam" | "lampu" | "kaca" | "aspal" | "trotoar" | "ubin" | "kayu" | "beton" | "plester" | "bata" | "kain" | "daun";
/** meter per pengulangan tekstur */
const SKALA_UV: Partial<Record<NamaMat, number>> = { aspal: 3, trotoar: 1.6, ubin: 2.4, kayu: 1.2, beton: 3, plester: 2.4, bata: 1.6 };
let MAT: Record<NamaMat, THREE.Material>;

/** Uniform pantulan lantai; diisi ulang tiap frame oleh Studio. */
const CERMIN = { peta: { value: null as THREE.Texture | null }, mat: { value: new THREE.Matrix4() }, kuat: { value: 0 }, basah: { value: 0 } };
const pakaiCermin = (m: THREE.MeshStandardMaterial, faktor: number) => {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uCermin: CERMIN.peta, uMatC: CERMIN.mat, uKuatC: CERMIN.kuat, uBasah: CERMIN.basah });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uMatC; varying vec4 vC; varying vec3 vDunia;").replace("#include <project_vertex>", "#include <project_vertex>\nvec4 wpC = modelMatrix * vec4(transformed,1.); vC = uMatC * wpC; vDunia = wpC.xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      uniform sampler2D uCermin; uniform float uKuatC, uBasah; varying vec4 vC; varying vec3 vDunia;
      float hC(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float nC(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hC(i),hC(i+vec2(1,0)),f.x),mix(hC(i+vec2(0,1)),hC(i+vec2(1,1)),f.x),f.y); }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
      float genang = uBasah * smoothstep(.42,.62, nC(vDunia.xz*.55)*.65 + nC(vDunia.xz*1.7)*.35);
      diffuseColor.rgb *= mix(1., .55, uBasah*.6 + genang*.4);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      if (uKuatC > 0. && vC.w > 0.) {
        vec2 uvC = vC.xy / vC.w; float j = .35 * (1. - genang);
        vec2 a = (vec2(nC(vDunia.xz*90.), nC(vDunia.zx*90.+7.))-.5) * .03 * (j + .12);
        vec3 r = vec3(0.); for (int i=-2;i<=2;i++) r += texture2D(uCermin, uvC + a + vec2(float(i)*.0016, float(i)*.006) * (j*2.+.25)).rgb * .2;
        float fr = pow(1. - clamp(normalize(vViewPosition).z * 0. + dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), 3.);
        totalEmissiveRadiance += min(r, vec3(6.)) * uKuatC * ${faktor.toFixed(2)} * (mix(.10, .75, fr)) * mix(1., 1.5, genang);
      }`);
  };
};

const buatMaterial = () => {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const bahan = (n: number, gambar: (g: CanvasRenderingContext2D, t: CanvasRenderingContext2D, n: number) => void, rough: number, kuat: number, cermin = 0) => {
    const [c, g] = kanvas(n, n), [tc, t] = kanvas(n, n);
    g.fillStyle = "#fff"; g.fillRect(0, 0, n, n); t.fillStyle = "#808080"; t.fillRect(0, 0, n, n);
    gambar(g, t, n);
    const m = std({ map: jadiTekstur(c), normalMap: normalDari(tc, kuat), roughness: rough });
    if (cermin) pakaiCermin(m, cermin);
    return m;
  };
  const petak = (g: CanvasRenderingContext2D, t: CanvasRenderingContext2D, n: number, kx: number, ky: number, celah: number, geser = 0, variasi = 14, nat = "#9a9a96") => {
    const R = acak(kx * 31 + ky), w = n / kx, h = n / ky;
    g.fillStyle = nat; g.fillRect(0, 0, n, n); t.fillStyle = "#404040"; t.fillRect(0, 0, n, n);
    for (let y = 0; y < ky; y++) for (let x = -1; x <= kx; x++) {
      const b = 255 - R() * variasi, px = x * w + (y % 2) * geser * w;
      g.fillStyle = `rgb(${b},${b},${b})`; g.fillRect(px + celah / 2, y * h + celah / 2, w - celah, h - celah);
      t.fillStyle = `rgb(${150 + R() * 12},150,150)`; t.fillRect(px + celah / 2, y * h + celah / 2, w - celah, h - celah);
    }
  };
  MAT = {
    doff: std({ roughness: 0.78 }), kilap: std({ roughness: 0.22 }), logam: std({ roughness: 0.32, metalness: 0.85 }),
    lampu: new THREE.MeshBasicMaterial({ vertexColors: true }),
    kaca: new THREE.MeshStandardMaterial({ color: 0xbfd4dc, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.2, envMapIntensity: 2, depthWrite: false }),
    kain: std({ roughness: 0.95 }), daun: std({ roughness: 0.75, side: THREE.DoubleSide }),
    aspal: bahan(512, (g, t, n) => { g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, n, n); noda(g, n, n, 26, "rgba(120,120,125,.25)", 3); taburDerau(g, n, n, 90, 2); taburDerau(t, n, n, 150, 5, 2); }, 0.86, 1.4, 1),
    trotoar: bahan(512, (g, t, n) => { petak(g, t, n, 4, 8, 4, 0.5, 34); noda(g, n, n, 14, "rgba(90,85,80,.16)", 8); taburDerau(g, n, n, 26, 4); taburDerau(t, n, n, 26, 4, 2); }, 0.8, 2.2, 0.8),
    ubin: bahan(512, (g, t, n) => { petak(g, t, n, 4, 4, 3, 0, 8, "#b5b5b0"); taburDerau(g, n, n, 8, 9); }, 0.24, 1.2, 1),
    kayu: bahan(512, (g, t, n) => {
      const R = acak(12);
      for (let y = 0; y < 8; y++) { const b = 225 + R() * 30, h = n / 8; g.fillStyle = `rgb(${b},${b * 0.97},${b * 0.93})`; g.fillRect(0, y * h, n, h); for (let i = 0; i < 26; i++) { const yy = y * h + R() * h, f = 1 + Math.floor(R() * 3); g.strokeStyle = `rgba(70,40,20,${0.05 + R() * 0.1})`; g.lineWidth = 0.6 + R() * 1.6; g.beginPath(); for (let x = 0; x <= n; x += 16) g.lineTo(x, yy + Math.sin((x / n) * Math.PI * 2 * f + i) * 3); g.stroke(); } g.fillStyle = "rgba(40,22,10,.5)"; g.fillRect(0, y * h, n, 1.5); t.fillStyle = "#333"; t.fillRect(0, y * h, n, 2); }
    }, 0.48, 1.4, 0.35),
    beton: bahan(512, (g, t, n) => { noda(g, n, n, 40, "rgba(110,105,100,.14)", 21); taburDerau(g, n, n, 20, 6); taburDerau(t, n, n, 40, 6, 2); g.fillStyle = "rgba(60,60,60,.35)"; for (const a of [0, n / 2]) { g.fillRect(0, a, n, 2); g.fillRect(a, 0, 2, n); } }, 0.88, 1),
    plester: bahan(256, (g, t, n) => { taburDerau(g, n, n, 14, 3); taburDerau(t, n, n, 50, 3, 2); noda(g, n, n, 8, "rgba(120,110,95,.08)", 5); }, 0.9, 0.9),
    bata: bahan(512, (g, t, n) => { petak(g, t, n, 6, 16, 5, 0.5, 46, "#a8a29a"); taburDerau(g, n, n, 22, 3); }, 0.82, 2),
  };
};

/* ---------- papan tulisan ---------- */
type OpsiPapan = { w?: number; h?: number; bg?: string; fg?: string; tegak?: boolean; lampu?: number; huruf?: string; garis?: string; sub?: string; gambar?: (g: CanvasRenderingContext2D, w: number, h: number) => void };
const HURUF_JP = "'Dela Gothic One','Noto Sans JP',sans-serif";
/** Material papan: teks kanvas; lampu>0 membuatnya menyala. */
const papanMat = (teks: string, o: OpsiPapan = {}) => {
  const w = o.w ?? 512, h = o.h ?? 256, [c, g] = kanvas(w, h);
  g.fillStyle = o.bg ?? "#fff"; g.fillRect(0, 0, w, h);
  o.gambar?.(g, w, h);
  g.fillStyle = o.fg ?? "#111"; g.textAlign = "center"; g.textBaseline = "middle";
  if (teks) {
    if (o.tegak) { const n = [...teks].length, s = Math.min(w * 0.78, (h * 0.94) / n); g.font = `${s}px ${o.huruf ?? HURUF_JP}`; [...teks].forEach((k, i) => g.fillText(k, w / 2, h / 2 + (i - (n - 1) / 2) * Math.min(s * 1.12, (h * 0.96) / n))); }
    else { const baris = teks.split("\n"); let s = (h / baris.length) * (o.sub ? 0.5 : 0.66); g.font = `${s}px ${o.huruf ?? HURUF_JP}`; const l = Math.max(...baris.map((b) => g.measureText(b).width)); if (l > w * 0.9) { s *= (w * 0.9) / l; g.font = `${s}px ${o.huruf ?? HURUF_JP}`; } baris.forEach((b, i) => g.fillText(b, w / 2, h * (o.sub ? 0.4 : 0.52) + (i - (baris.length - 1) / 2) * s * 1.2)); if (o.sub) { g.font = `800 ${h * 0.17}px 'Plus Jakarta Sans'`; g.fillText(o.sub, w / 2, h * 0.82, w * 0.9); } }
  }
  if (o.garis) { g.strokeStyle = o.garis; g.lineWidth = Math.min(w, h) * 0.05; g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth); }
  const t = jadiTekstur(c);
  if (o.lampu) { const m = new THREE.MeshBasicMaterial({ map: t }); m.color.setScalar(o.lampu); return m; }
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 });
};

/* ---------- Kit: kumpulkan bentuk, gabung per material ---------- */
type OpsiBentuk = { ry?: number; rx?: number; rz?: number; r?: number; seg?: number; bayang?: boolean };
class Kit {
  private isi = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private M = new THREE.Matrix4();
  /** Bangun bagian `fn` di posisi dan arah sendiri. */
  di(x: number, y: number, z: number, ry: number, fn: () => void) { const lama = this.M.clone(); this.M.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); fn(); this.M.copy(lama); return this; }
  tambah(geo: THREE.BufferGeometry, mat: NamaMat | THREE.Material, x: number, y: number, z: number, c: THREE.ColorRepresentation | V3 = 0xffffff, o: OpsiBentuk = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.morphAttributes = {};
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, "YXZ")), new THREE.Vector3(1, 1, 1)).premultiply(this.M));
    const col = Array.isArray(c) ? new THREE.Color(c[0], c[1], c[2]) : new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    const m = typeof mat === "string" ? MAT[mat] : mat;
    if (!this.isi.has(m)) this.isi.set(m, []);
    this.isi.get(m)!.push(g);
    return this;
  }
  /** Kotak; y adalah dasar kotak, UV mengikuti ukuran meter. */
  kotak(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.ColorRepresentation | V3 = 0xffffff, mat: NamaMat | THREE.Material = "doff", o: OpsiBentuk = {}) {
    let g: THREE.BufferGeometry;
    if (o.r) g = new RoundedBoxGeometry(w, h, d, o.seg ?? 2, Math.min(o.r, w / 2.01, h / 2.01, d / 2.01));
    else {
      g = new THREE.BoxGeometry(w, h, d);
      const s0 = typeof mat === "string" ? SKALA_UV[mat] : undefined, s: [number, number] | undefined = typeof mat === "string" ? (s0 ? [s0, s0] : undefined) : mat.userData.skala;
      if (s) { const uv = g.attributes.uv, u = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const f = u[i >> 2]; uv.setXY(i, (uv.getX(i) * f[0]) / s[0], (uv.getY(i) * f[1]) / s[1]); } }
    }
    return this.tambah(g, mat, x, y + h / 2, z, c, o);
  }
  tabung(r0: number, r1: number, h: number, x: number, y: number, z: number, c: THREE.ColorRepresentation | V3 = 0xffffff, mat: NamaMat | THREE.Material = "doff", o: OpsiBentuk = {}) { return this.tambah(new THREE.CylinderGeometry(r1, r0, h, o.seg ?? 16), mat, x, y + h / 2, z, c, o); }
  bola(r: number, x: number, y: number, z: number, c: THREE.ColorRepresentation | V3 = 0xffffff, mat: NamaMat | THREE.Material = "doff", s: V3 = [1, 1, 1], seg = 16) { const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)); g.scale(...s); return this.tambah(g, mat, x, y, z, c); }
  bidang(w: number, h: number, x: number, y: number, z: number, mat: NamaMat | THREE.Material, o: OpsiBentuk = {}, c: THREE.ColorRepresentation | V3 = 0xffffff) {
    const g = new THREE.PlaneGeometry(w, h), s = typeof mat === "string" ? SKALA_UV[mat] : undefined;
    if (s) { const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) * w) / s, (uv.getY(i) * h) / s); }
    return this.tambah(g, mat, x, y, z, c, o);
  }
  /** Batang di antara dua titik (kabel, tali, rangka). */
  batang(a: V3, b: V3, r: number, c: THREE.ColorRepresentation | V3 = 0x222222, mat: NamaMat = "doff", seg = 6) {
    const d = v3(b).sub(v3(a)), g = new THREE.CylinderGeometry(r, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    return this.tambah(g, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, c);
  }
  jadi(o: { bayang?: boolean } = {}) {
    const grup = new THREE.Group();
    for (const [m, d] of this.isi) {
      const mesh = new THREE.Mesh(mergeGeometries(d), m), tembus = m === MAT.kaca || m.transparent;
      mesh.castShadow = o.bayang !== false && !tembus && m !== MAT.lampu; mesh.receiveShadow = true;
      if (tembus) mesh.renderOrder = 2;
      grup.add(mesh);
    }
    return grup;
  }
}

/* ================================================================== */
/* 3. MANUSIA: kerangka, IK, jalan, ekspresi                            */
/* ================================================================== */

type Sisi = "L" | "R";
type GayaJari = "rileks" | "kepal" | "pegang" | "tunjuk" | "buka" | "jepit" | "dua";
type OpsiTangan = { jari?: V3; telapak?: V3; siku?: V3; w?: number; gaya?: GayaJari };
type Warna = Partial<Record<"kulit" | "rambut" | "kaus" | "jaket" | "celana" | "rok" | "sepatu" | "sol", number>>;
type Ekspresi = Partial<Record<"kedipL" | "kedipR" | "melotot" | "sipit" | "buka" | "senyum" | "cemberut" | "monyong" | "lebar" | "alisNaik" | "alisDalam" | "alisTurun", number>>;

const PALET_TOKOH: Warna = { kulit: 0xc48a60, rambut: 0x15100e, kaus: 0x232327, jaket: 0x5c6844, celana: 0x3a4458, sepatu: 0xe9e7e0, sol: 0xf6f5f0 };
const PALET_TETAP: Record<string, number> = { kulit: 0xd9a884, alis: 0x17110e, bulu: 0x0d0a09, gigi: 0xefe9da, lidah: 0xa8524c };

/** Kulit dengan cahaya yang merembes (wrap per kanal) dan kain dengan anyaman halus. */
const matOrang = (nama: string, warna: number, rinci: boolean) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: nama === "jaket" || nama === "kaus" || nama === "rok" || nama === "celana" ? THREE.DoubleSide : THREE.FrontSide });
  m.color.set(warna).multiplyScalar(1.25); // warna titik disimpan dengan ruang lebih 1,25x
  m.roughness = { kulit: 0.52, rambut: 0.42, sepatu: 0.6, sol: 0.55, gigi: 0.25, lidah: 0.3, jaket: 0.82, celana: 0.9, kaus: 0.92, rok: 0.85 }[nama] ?? 0.7;
  const kulit = nama === "kulit", kain = ["jaket", "celana", "kaus", "rok"].includes(nama);
  if (kulit || kain) m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAsal;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAsal = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vAsal;
      float hO(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      float nO(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hO(i),hO(i+vec3(1,0,0)),f.x),mix(hO(i+vec3(0,1,0)),hO(i+vec3(1,1,0)),f.x),f.y),mix(mix(hO(i+vec3(0,0,1)),hO(i+vec3(1,0,1)),f.x),mix(hO(i+vec3(0,1,1)),hO(i+vec3(1,1,1)),f.x),f.y),f.z); }`);
    if (kulit) s.fragmentShader = s.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>\n${rinci ? "diffuseColor.rgb *= 1. + (nO(vAsal*60.)-.5)*.07 + (nO(vAsal*420.)-.5)*.06;" : ""}`)
      .replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );", "reflectedLight.directDiffuse += LUM * BRDF_Lambert( material.diffuseContribution );").replace("reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );", "reflectedLight.directDiffuse += LUM * BRDF_Lambert( material.diffuseColor );").replace("vec3 irradiance = dotNL * directLight.color;", "vec3 irradiance = dotNL * directLight.color; float rawNL = dot(geometryNormal, directLight.direction); vec3 LUM = max(vec3(0.), (rawNL + vec3(.34,.14,.08)) / (1. + vec3(.34,.14,.08))) * directLight.color;"));
    else s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      ${rinci ? `{ vec3 q = vAsal*${nama === "celana" ? "900." : "620."}; float a = ${nama === "celana" ? "sin((q.x+q.z)+q.y*.9)" : "sin(q.x+q.z)*sin(q.y)"}; float jauh = 1. - smoothstep(.0002,.0011, fwidth(vAsal.y)+fwidth(vAsal.x)); diffuseColor.rgb *= 1. + a*${nama === "celana" ? ".16" : ".09"}*jauh + (nO(vAsal*38.)-.5)*.12; }` : ""}`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float tepi = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.); diffuseColor.rgb *= 1. + tepi*.9; }");
  };
  return m;
};
const MAT_MATA = () => new THREE.MeshStandardMaterial({ roughness: 0.06, envMapIntensity: 1.1 });
const matMata = (() => {
  let m: THREE.MeshStandardMaterial | null = null;
  return () => {
    if (m) return m;
    m = MAT_MATA();
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vM;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvM = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vM;").replace("#include <color_fragment>", `#include <color_fragment>
        { vec3 q = normalize(vM); float d = acos(clamp(q.z,-1.,1.)), a = atan(q.y,q.x);
          float serat = .75 + .25*sin(a*23.+sin(a*7.)*2.);
          vec3 iris = mix(vec3(.19,.085,.035)*serat, vec3(.045,.018,.008), smoothstep(.34,.47,d));
          vec3 c = mix(vec3(.004), iris, smoothstep(.165,.2,d));
          c = mix(c, vec3(.74,.70,.67), smoothstep(.45,.51,d));
          c *= mix(1., .62, smoothstep(.1,.75,q.y));
          diffuseColor.rgb = c; }`);
    };
    return m;
  };
})();

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const basis = (arah: THREE.Vector3, kutub: THREE.Vector3) => {
  const x = arah.clone().normalize(), z = x.clone().cross(kutub).normalize(), y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};

class Orang {
  akar = new THREE.Group();
  t: Record<string, THREE.Bone> = {};
  asal: Record<string, THREE.Vector3> = {};
  private posisiLokal: Record<string, THREE.Vector3> = {};
  mesh: Record<string, THREE.SkinnedMesh> = {};
  private mata: THREE.Object3D[] = [];
  soket: Record<Sisi, THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private arahJari: Record<Sisi, THREE.Vector3>; private arahTelapak: Record<Sisi, THREE.Vector3>;
  private sasaranTangan: Record<Sisi, { p: THREE.Vector3; o: OpsiTangan; w: number }[]> = { L: [], R: [] };
  private dasarTangan: Record<Sisi, THREE.Vector3> = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  private kaki: Record<Sisi, { p: THREE.Vector3; pitch: number; yaw: number; lutut: V3 }>;
  private ekspresi: Ekspresi = {};
  private gaya: Record<Sisi, { g: GayaJari; w: number }> = { L: { g: "rileks", w: 1 }, R: { g: "rileks", w: 1 } };
  private arahMata: [number, number] = [0, 0];
  skala: number;

  constructor(glb: THREE.Object3D, warna: Warna, readonly rinci = false, readonly benih = 0) {
    const isi = klonKerangka(glb);
    this.akar.add(isi);
    const mata: { c: V3; r: number }[] = [];
    isi.traverse((o) => {
      if (o.userData.mata) mata.push(...o.userData.mata);
      if ((o as THREE.Bone).isBone) { this.t[o.name] = o as THREE.Bone; this.posisiLokal[o.name] = o.position.clone(); }
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) { this.mesh[m.name] = m; m.material = matOrang(m.name, (warna as Record<string, number>)[m.name] ?? PALET_TETAP[m.name] ?? 0x888888, rinci); m.castShadow = !["alis", "bulu", "gigi", "lidah", "rambut"].includes(m.name); m.receiveShadow = true; m.frustumCulled = false; }
    });
    for (const n in this.t) { let p = new THREE.Vector3(), b: THREE.Object3D | null = this.t[n]; while (b && (b as THREE.Bone).isBone) { p.add(this.posisiLokal[b.name]); b = b.parent; } this.asal[n] = p; }
    for (const q of mata) {
      const g = new THREE.Group(), b = new THREE.Mesh(new THREE.SphereGeometry(q.r * 0.985, rinci ? 40 : 16, rinci ? 30 : 12), matMata());
      g.position.fromArray(q.c).sub(this.asal.kepala); g.add(b); this.t.kepala.add(g); this.mata.push(g);
    }
    for (const s of ["L", "R"] as Sisi[]) { const k = s === "L" ? 1 : -1, g = this.posisiLokal["lenganAtas" + s]; g.x -= k * 0.008; g.y -= 0.006; } // bahu ramping saat lengan turun
    const arah = (s: Sisi) => this.asal["j31" + s].clone().sub(this.asal["tangan" + s]).normalize();
    this.arahJari = { L: arah("L"), R: arah("R") };
    const telapak = (s: Sisi) => { const d = this.asal["j21" + s].clone().sub(this.asal["j51" + s]), n = d.cross(this.arahJari[s]).normalize(); if (n.y > 0) n.negate(); return n; };
    this.arahTelapak = { L: telapak("L"), R: telapak("R") };
    for (const s of ["L", "R"] as Sisi[]) {
      const y = this.arahJari[s], z = this.arahTelapak[s].clone().addScaledVector(y, -this.arahTelapak[s].dot(y)).normalize(), x = y.clone().cross(z);
      this.soket[s].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      this.soket[s].position.copy(y).multiplyScalar(0.085).addScaledVector(z, 0.03);
      this.t["tangan" + s].add(this.soket[s]);
    }
    this.skala = this.asal.kepala.y / 1.5;
    this.kaki = { L: { p: new THREE.Vector3(), pitch: 0, yaw: 0, lutut: [0, 0, 1] }, R: { p: new THREE.Vector3(), pitch: 0, yaw: 0, lutut: [0, 0, 1] } };
    this.mulai();
  }

  /** Kembali ke sikap berdiri netral. Dipanggil di awal tiap frame. */
  mulai() {
    for (const n in this.t) { this.t[n].quaternion.identity(); this.t[n].position.copy(this.posisiLokal[n]); }
    this.ekspresi = {}; this.arahMata = [0, 0];
    for (const s of ["L", "R"] as Sisi[]) {
      const k = s === "L" ? 1 : -1;
      this.sasaranTangan[s] = [];
      this.dasarTangan[s].set(k * 0.235, this.asal["lenganAtas" + s].y - 0.5 * this.skala, 0.06);
      this.kaki[s] = { p: new THREE.Vector3(k * 0.095, this.asal["kaki" + s].y, this.asal["kaki" + s].z), pitch: 0, yaw: k * 0.12, lutut: [k * 0.12, 0, 1] };
      this.gaya[s] = { g: "rileks", w: 1 };
    }
    return this;
  }
  di(x: number, z: number, ry = 0, y = 0) { this.akar.position.set(x, y, z); this.akar.rotation.y = ry; return this; }
  private putar(n: string, x: number, y: number, z: number) { this.t[n].quaternion.multiply(_q.setFromEuler(_e.set(x, y, z, "YXZ"))); }
  badan(x: number, y = 0, z = 0) { this.putar("perut", x * 0.45, y * 0.4, z * 0.5); this.putar("dada", x * 0.55, y * 0.6, z * 0.5); return this; }
  panggul(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { this.t.pinggul.position.add(new THREE.Vector3(x, y, z)); this.putar("pinggul", rx, ry, rz); return this; }
  kepala(x: number, y = 0, z = 0) { this.putar("leher", x * 0.4, y * 0.4, z * 0.4); this.putar("kepala", x * 0.6, y * 0.6, z * 0.6); return this; }
  bahu(l: number, r = l) { this.putar("bahuL", 0, 0, l); this.putar("bahuR", 0, 0, -r); return this; }
  lirik(yaw: number, pitch = 0) { this.arahMata = [yaw, pitch]; return this; }
  wajah(e: Ekspresi) { for (const k in e) { const n = k as keyof Ekspresi; this.ekspresi[n] = (this.ekspresi[n] ?? 0) + e[n]!; } return this; }
  /** Menoleh ke titik dunia; sisanya dikerjakan mata. */
  tatap(p: V3, w = 1, porsiKepala = 0.75) {
    this.akar.updateMatrixWorld(true);
    const o = this.t.leher.getWorldPosition(new THREE.Vector3()); o.y += 0.17 * this.skala;
    const d = v3(p).sub(o).applyQuaternion(this.t.dada.getWorldQuaternion(_q).invert());
    const yaw = jepit(Math.atan2(d.x, d.z), -1.35, 1.35), pitch = jepit(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.8, 0.9);
    this.kepala(pitch * porsiKepala * w, yaw * porsiKepala * w, 0);
    this.arahMata = [yaw * (1 - porsiKepala) * w, pitch * (1 - porsiKepala) * w];
    return this;
  }
  /** Arahkan telapak ke titik lokal (x kiri tokoh, y atas, z depan). */
  tangan(s: Sisi, p: V3, o: OpsiTangan = {}) { const w = o.w ?? 1; if (w > 0) { this.sasaranTangan[s].push({ p: v3(p), o, w }); if (o.gaya) this.gaya[s] = { g: o.gaya, w }; } return this; }
  tanganDunia(s: Sisi, p: V3, o: OpsiTangan = {}) { this.akar.updateMatrixWorld(true); const q = this.akar.worldToLocal(v3(p)); return this.tangan(s, [q.x, q.y, q.z], o); }
  jari(s: Sisi, g: GayaJari, w = 1) { this.gaya[s] = { g, w }; return this; }
  kakiDi(s: Sisi, p: V3, o: { pitch?: number; yaw?: number; lutut?: V3 } = {}) { const k = this.kaki[s]; k.p.set(...p); k.p.y += this.asal["kaki" + s].y; Object.assign(k, o); return this; }

  /** Berdiri hidup: napas, pindah tumpuan, goyangan kecil. */
  berdiri(t: number) {
    const b = this.benih, s = goyang(t * 0.28, b), n = Math.sin(t * 1.7 + b);
    this.panggul(s * 0.022, -0.012 - Math.abs(s) * 0.006, 0, 0, goyang(t * 0.2, b + 4) * 0.04, -s * 0.045);
    this.badan(0.015 + n * 0.008, goyang(t * 0.23, b + 1) * 0.05, s * 0.06);
    this.bahu(n * 0.01);
    for (const k of ["L", "R"] as Sisi[]) this.dasarTangan[k].add(new THREE.Vector3(goyang(t * 0.3, b + 7) * 0.012, 0, goyang(t * 0.33, b + (k === "L" ? 8 : 9)) * 0.02));
    return this;
  }
  /** Satu siklus = dua langkah; `jarak` meter sudah ditempuh supaya telapak tidak meluncur. */
  jalan(jarak: number, o: { langkah?: number; ayun?: number; w?: number } = {}) {
    const L = (o.langkah ?? 1.34) * this.skala, f = jarak / L, w = o.w ?? 1, ayun = (o.ayun ?? 1) * w, TAU = Math.PI * 2;
    this.panggul(Math.cos(TAU * (f - 0.3)) * 0.018 * w, (-0.028 - 0.016 * Math.cos(TAU * 2 * f)) * w - 0.006, 0, 0.02 * w, -Math.cos(TAU * f) * 0.11 * w, Math.cos(TAU * (f - 0.25)) * 0.035 * w);
    this.badan(0.045 * w, Math.cos(TAU * f) * 0.2 * ayun, -Math.cos(TAU * (f - 0.25)) * 0.04 * w);
    this.kepala(-0.03 * w, -Math.cos(TAU * f) * 0.05 * w, 0);
    for (const s of ["L", "R"] as Sisi[]) {
      const p = (((f + (s === "L" ? 0 : 0.5)) % 1) + 1) % 1, k = s === "L" ? 1 : -1, T = 0.62, A = T / 2; let z: number, pitch: number, angkat = 0;
      if (p < T) { const q = p / T; z = L * (A - p); pitch = q < 0.16 ? campur(0.3, 0, halus(0, 0.16, q)) : -0.72 * halus(0.55, 1, q) ** 1.3; }
      else { const q = (p - T) / (1 - T), e = q * q * (3 - 2 * q); z = L * campur(-A, A, campur(q, e, 0.7)); pitch = campur(-0.72, 0.3, halus(0, 0.85, q)); angkat = 0.055 * Math.sin(Math.PI * q) ** 1.2; }
      const ank = this.asal["kaki" + s], tumpu = pitch < 0 ? 0.125 : -0.05, a = pitch * w, dy = ank.y - 0.005;
      const y = dy * Math.cos(a) - tumpu * Math.sin(a), zz = tumpu - dy * Math.sin(a) - tumpu * Math.cos(a);
      this.kaki[s] = { p: new THREE.Vector3(k * campur(0.095, 0.065, w), Math.max(y, 0) + angkat * w + 0.005, ank.z + (z * w + zz)), pitch: a, yaw: k * 0.07, lutut: [k * 0.05, 0, 1] };
      const g = -Math.cos(TAU * p - 0.25) * 0.44 * ayun + 0.07, bh = this.asal["lenganAtas" + s], pj = campur(0.515, 0.475, jepit(g * 1.6)) * this.skala;
      this.dasarTangan[s].set(k * (0.228 + 0.012 * Math.cos(TAU * p * 2)), bh.y - Math.cos(g) * pj, bh.z + Math.sin(g) * pj + 0.05);
    }
    return this;
  }
  /** Duduk di kursi setinggi `h`; kaki menapak di depan. */
  duduk(h: number, t = 0, o: { maju?: number; buka?: number; w?: number } = {}) {
    const w = o.w ?? 1, turun = h + 0.115 - this.asal.pinggul.y, maju = o.maju ?? 0.42, buka = o.buka ?? 0.12, b = this.benih;
    this.panggul(0, turun * w, (-0.02) * w, -0.12 * w, 0, 0);
    this.badan(0.16 * w + Math.sin(t * 1.6 + b) * 0.008, goyang(t * 0.25, b) * 0.05 * w, goyang(t * 0.2, b + 2) * 0.03 * w);
    for (const s of ["L", "R"] as Sisi[]) {
      const k = s === "L" ? 1 : -1, a = this.asal["kaki" + s];
      this.kaki[s] = { p: new THREE.Vector3(k * campur(0.095, buka, w), a.y, a.z + maju * w), pitch: 0, yaw: k * 0.15, lutut: [k * 0.16, 0.25 * w, 1] };
      this.dasarTangan[s].lerp(new THREE.Vector3(k * 0.13, h + 0.2, 0.34), w);
    }
    return this;
  }
  /** Gerak mulut mengikuti keras-lembut suara narasi (bukan pengenalan fonem). */
  bicara(level: number, t: number, w = 1) {
    const l = jepit(level * 1.25) * w, v = goyang(t * 7.5, 31);
    return this.wajah({ buka: l * (0.3 + 0.12 * v), monyong: l * jepit(-v) * 0.5, lebar: l * jepit(v) * 0.3, senyum: 0.06 * w }).kepala(goyang(t * 1.1, 41) * 0.06 * w + l * 0.03, goyang(t * 0.8, 42) * 0.09 * w, goyang(t * 0.7, 43) * 0.05 * w);
  }

  private aturDunia(b: THREE.Object3D, q: THREE.Quaternion) { b.parent!.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(q)); b.updateMatrixWorld(true); }
  private ik(a: string, b: string, c: string, sasaran: THREE.Vector3, kutub: THREE.Vector3, kutubAsal: THREE.Vector3) {
    const A = this.t[a].getWorldPosition(new THREE.Vector3()), l1 = this.asal[b].distanceTo(this.asal[a]), l2 = this.asal[c].distanceTo(this.asal[b]);
    const d = sasaran.clone().sub(A); let D = d.length(); D = jepit(D, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.997); d.normalize();
    const tegak = kutub.clone().addScaledVector(d, -kutub.dot(d)).normalize(), x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const B = A.clone().addScaledVector(d, x).addScaledVector(tegak, y), C = A.clone().addScaledVector(d, D);
    const putar = (n0: string, n1: string, arah: THREE.Vector3) => basis(arah, tegak).multiply(basis(this.asal[n1].clone().sub(this.asal[n0]), kutubAsal).invert());
    this.aturDunia(this.t[a], putar(a, b, B.clone().sub(A))); this.aturDunia(this.t[b], putar(b, c, C.clone().sub(B)));
  }

  /** Selesaikan IK, jari, wajah. Dipanggil terakhir. */
  selesai(t: number) {
    this.akar.updateMatrixWorld(true);
    const qa = this.akar.getWorldQuaternion(new THREE.Quaternion()), keDunia = (p: THREE.Vector3) => this.akar.localToWorld(p.clone()), arah = (v: V3) => v3(v).applyQuaternion(qa);
    for (const s of ["L", "R"] as Sisi[]) {
      const k = this.kaki[s], sgn = s === "L" ? 1 : -1;
      this.ik("paha" + s, "betis" + s, "kaki" + s, keDunia(k.p), arah(k.lutut), new THREE.Vector3(0, 0, 1));
      const qk = qa.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-k.pitch, k.yaw, 0, "YXZ")));
      this.aturDunia(this.t["kaki" + s], qk);
      if (k.pitch < 0) this.t["jari" + s].quaternion.setFromEuler(_e.set(k.pitch * 0.85, 0, 0));
      // tangan
      const p = this.dasarTangan[s].clone(); let siku: V3 = [sgn * 0.35, -0.25, -1]; const campurSiku = v3(siku);
      for (const g of this.sasaranTangan[s]) { p.lerp(g.p, g.w); campurSiku.lerp(v3(g.o.siku ?? [sgn * 0.55, -0.8, -0.35]), g.w); }
      siku = [campurSiku.x, campurSiku.y, campurSiku.z];
      this.ik("lenganAtas" + s, "lenganBawah" + s, "tangan" + s, keDunia(p), arah(siku), new THREE.Vector3(0, 0, -1));
      const bawah = this.t["lenganBawah" + s], qb = bawah.getWorldQuaternion(new THREE.Quaternion()), rel = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
      for (const g of this.sasaranTangan[s]) if (g.o.jari) {
        const f = arah(g.o.jari).normalize(), tp = arah(g.o.telapak ?? [0, -1, 0]), q = basis(f, tp).multiply(basis(this.arahJari[s], this.arahTelapak[s]).invert());
        rel.slerp(qb.clone().invert().multiply(q), g.w);
      }
      const sumbu = this.asal["tangan" + s].clone().sub(this.asal["lenganBawah" + s]).normalize(), pr = sumbu.dot(new THREE.Vector3(rel.x, rel.y, rel.z));
      const puntir = new THREE.Quaternion(sumbu.x * pr, sumbu.y * pr, sumbu.z * pr, rel.w).normalize();
      this.t["puntir" + s].quaternion.identity().slerp(puntir, 0.55);
      this.t["tangan" + s].quaternion.copy(rel);
      // jari
      const { g, w } = this.gaya[s], R = ({ rileks: [0.3, 0.32, 0.38, 0.42, 0.25], kepal: [1.35, 1.4, 1.4, 1.35, 0.75], pegang: [0.75, 0.8, 0.85, 0.9, 0.55], tunjuk: [0.05, 1.4, 1.4, 1.35, 0.8], buka: [0.04, 0.02, 0.04, 0.08, -0.05], jepit: [0.85, 0.9, 0.95, 1.0, 0.75], dua: [0.03, 0.03, 1.4, 1.35, 0.9] } as Record<GayaJari, number[]>)[g], r0 = [0.3, 0.32, 0.38, 0.42, 0.25];
      const engsel = this.arahJari[s].clone().cross(this.arahTelapak[s]).normalize(), sebar = g === "buka" ? 0.12 : g === "dua" ? 0.14 : 0.02;
      for (let j = 2; j <= 5; j++) for (let b = 1; b <= 3; b++) {
        const a = campur(r0[j - 2], R[j - 2], w) * [0.85, 1.1, 0.75][b - 1], tb = this.t[`j${j}${b}${s}`];
        tb.quaternion.setFromAxisAngle(engsel, a); if (b === 1) tb.quaternion.premultiply(_q.setFromAxisAngle(this.arahTelapak[s], (j - 3.3) * sebar * w * sgn));
      }
      const ibu = this.asal["j13" + s].clone().sub(this.asal["j11" + s]).normalize(), eI = ibu.clone().cross(this.arahTelapak[s]).normalize(), aI = campur(r0[4], R[4], w);
      this.t[`j11${s}`].quaternion.setFromAxisAngle(eI, aI * 0.55); this.t[`j12${s}`].quaternion.setFromAxisAngle(eI, aI * 0.5); this.t[`j13${s}`].quaternion.setFromAxisAngle(eI, aI * 0.7);
    }
    // kedip otomatis dan gerak mata kecil
    const sl = 2.7 + (this.benih % 3) * 0.4, i = Math.floor(t / sl), h = acak(i * 7 + this.benih * 13 + 5)(), u = t - i * sl - h * (sl - 0.3), kd = puncak(0, 0.07, 0.1, 0.22, u), e = this.ekspresi;
    const gx = goyang(Math.floor(t * 1.3) + halus(0.9, 1, (t * 1.3) % 1), this.benih + 50) * 0.05;
    const [yaw, pitch] = this.arahMata;
    this.mata.forEach((m) => m.rotation.set(jepit(pitch, -0.4, 0.4), jepit(yaw + gx, -0.55, 0.55), 0, "YXZ"));
    const turun = jepit(pitch * 0.9, 0, 0.4), nilai: Record<string, number> = { ...e, kedipL: jepit((e.kedipL ?? 0) + kd + turun), kedipR: jepit((e.kedipR ?? 0) + kd + turun) };
    for (const n in this.mesh) { const m = this.mesh[n]; if (m.morphTargetDictionary) for (const k in m.morphTargetDictionary) m.morphTargetInfluences![m.morphTargetDictionary[k]] = jepit(nilai[k] ?? 0, 0, 1.1); }
    this.akar.updateMatrixWorld(true);
  }
  /** Titik genggaman di dunia, untuk memasang benda. */
  genggam(s: Sisi) { return this.soket[s].getWorldPosition(new THREE.Vector3()); }
}

/* ================================================================== */
/* 4. STUDIO: render HDR, pantulan, AO, DOF, bloom, warna               */
/* ================================================================== */

type Kamera = { p: V3; t: V3; fov?: number; fokus?: number; bukaan?: number; roll?: number };
type Gaya = { ekspos?: number; hangat?: number; kontras?: number; jenuh?: number; ao?: number; bloom?: number; cermin?: number; basah?: number; fasad?: number };
interface Lokasi {
  scene: THREE.Scene; matahari: THREE.DirectionalLight; gaya: Gaya; cermin: THREE.Object3D[];
  gerak?: (t: number) => void; arahMatahari: V3; luasBayang: number;
}

const QUAD_V = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy,0.,1.); }";
const ACES = `vec3 aces(vec3 x){ x*=.6; mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081); return clamp(b*x,0.,1.); }`;

class Studio {
  r: THREE.WebGLRenderer;
  kamera = new THREE.PerspectiveCamera(35, 9 / 16, 0.08, 900);
  private cam2 = new THREE.PerspectiveCamera();
  private utama: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget; private dof: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget[]; private cermin: THREE.WebGLRenderTarget;
  private uK = { value: new THREE.Vector2() };
  private layar = new THREE.Scene(); private kuad: THREE.Mesh; private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mAO: THREE.ShaderMaterial; private mDof: THREE.ShaderMaterial; private mBlur: THREE.ShaderMaterial; private mTerang: THREE.ShaderMaterial; private mAkhir: THREE.ShaderMaterial;
  constructor(readonly kanvas: HTMLCanvasElement, public w: number, public h: number) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas: kanvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }));
    r.setPixelRatio(1); r.setSize(w, h, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = true;
    const rt = (f: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.round(w * f), Math.round(h * f), { type: THREE.HalfFloatType, ...o });
    this.utama = rt(1, { samples: 4 }); this.utama.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.ao = rt(0.5); this.dof = rt(0.5); this.b = [rt(0.25), rt(0.25), rt(0.0625), rt(0.0625)]; this.cermin = rt(0.4);
    const mat = (f: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    const D = { uK: this.uK, tD: { value: this.utama.depthTexture }, uNF: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector2() } };
    this.uK.value.set(w, h); const LZ = "uniform sampler2D tD; uniform vec2 uNF; float lz(vec2 u){ float d=texture2D(tD,u).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }";
    this.mAO = mat(`varying vec2 v; uniform vec2 uP,uK; ${LZ}
      vec3 P(vec2 u){ float z=lz(u); return vec3((u*2.-1.)*uP*z,-z); }
      float h1(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      void main(){ vec3 p=P(v); vec2 px=1./uK;
        if(-p.z>120.){ gl_FragColor=vec4(1.); return; }
        vec3 a=P(v+vec2(px.x,0.))-p, a2=p-P(v-vec2(px.x,0.)), b=P(v+vec2(0.,px.y))-p, b2=p-P(v-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(a.z)<abs(a2.z)?a:a2, abs(b.z)<abs(b2.z)?b:b2));
        float rn=h1(gl_FragCoord.xy)*6.283, o=0.; 
        for(int i=0;i<12;i++){ float f=(float(i)+.5)/12., th=rn+float(i)*2.4; float R = i<6 ? .55 : .14; vec2 d=vec2(cos(th),sin(th))*sqrt(f)*R/(-p.z)/uP*.5;
          vec3 q=P(v+d)-p; float l=length(q); o+=max(0.,dot(n,q)/(l+1e-4)-.12)*(1.-smoothstep(R*.5,R*1.4,l)); }
        gl_FragColor=vec4(vec3(1.-clamp(o/12.*2.3,0.,1.)),1.); }`, { ...D });
    this.mDof = mat(`varying vec2 v; uniform sampler2D tC; uniform vec2 uK; uniform float uF,uB; ${LZ}
      float coc(float z){ return clamp(uB*abs(z-uF)/z,0.,1.)*sign(z-uF); }
      void main(){ vec2 px=1./uK; float z0=lz(v), c0=coc(z0), R=uK.y/64.; vec3 s=min(texture2D(tC,v).rgb,vec3(12.)); float W=1., mc=abs(c0);
        if(uB>0.) for(int i=0;i<20;i++){ float f=sqrt((float(i)+.5)/20.), th=float(i)*2.39996; vec2 u=v+vec2(cos(th),sin(th))*f*R*px; float z=lz(u), c=coc(z); 
          float w = z < z0-.05 ? smoothstep(f-.12,f+.12,abs(c)) : smoothstep(f-.12,f+.12,abs(c0)); if(c<0.) mc=max(mc,w*abs(c)*.9); s+=min(texture2D(tC,u).rgb,vec3(12.))*w; W+=w; }
        gl_FragColor=vec4(s/W, mc); }`, { ...D, tC: { value: this.utama.texture }, uF: { value: 4 }, uB: { value: 0.3 } });
    this.mTerang = mat("varying vec2 v; uniform sampler2D t; void main(){ vec3 c=min(texture2D(t,v).rgb,vec3(14.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.,2.6,l),1.); }", { t: { value: this.dof.texture } });
    this.mBlur = mat("varying vec2 v; uniform sampler2D t; uniform vec2 d; void main(){ vec3 s=texture2D(t,v).rgb*.196; s+=(texture2D(t,v+d*1.41).rgb+texture2D(t,v-d*1.41).rgb)*.2969; s+=(texture2D(t,v+d*3.29).rgb+texture2D(t,v-d*3.29).rgb)*.0945; s+=(texture2D(t,v+d*5.2).rgb+texture2D(t,v-d*5.2).rgb)*.0104; gl_FragColor=vec4(s,1.); }", { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.mAkhir = mat(`varying vec2 v; uniform sampler2D tC,tA,tD2,tB1,tB2; uniform vec2 uUk; uniform float uE,uH,uK,uJ,uAo,uBl,uT; uniform vec4 uPudar; ${ACES}
      float h1(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ vec4 d=texture2D(tD2,v); vec3 c=mix(min(texture2D(tC,v).rgb,vec3(20.)), d.rgb, smoothstep(.035,.14,d.a));
        vec2 p=3./uUk; float a=(texture2D(tA,v+p*vec2(1.6,.6)).r+texture2D(tA,v+p*vec2(-.6,1.6)).r+texture2D(tA,v+p*vec2(.6,-1.6)).r+texture2D(tA,v+p*vec2(-1.6,-.6)).r)/4.;
        float lum=dot(c,vec3(.2126,.7152,.0722)); c*=mix(1.,a,uAo*(1.-smoothstep(1.2,3.,lum)));
        c+=(texture2D(tB1,v).rgb*.5+texture2D(tB2,v).rgb*.5)*uBl;
        c*=uE*vec3(1.+uH*.09,1.,1.-uH*.12); c=aces(c);
        float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uJ); c=mix(c,c*c*(3.-2.*c),uK);
        c+=(1.-smoothstep(0.,.35,l))*vec3(-.004,.002,.012)*(1.+uK); 
        vec2 q=(v-.5)*vec2(.82,1.); c*=1.-.42*smoothstep(.28,.82,length(q));
        c=mix(c,uPudar.rgb,uPudar.a);
        c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); c+=(h1(gl_FragCoord.xy+uT*61.)-.5)*.008; gl_FragColor=vec4(c,1.); }`,
      { uUk: this.uK, tC: { value: this.utama.texture }, tA: { value: this.ao.texture }, tD2: { value: this.dof.texture }, tB1: { value: this.b[0].texture }, tB2: { value: this.b[2].texture }, uE: { value: 1 }, uH: { value: 0 }, uK: { value: 0.3 }, uJ: { value: 1.08 }, uAo: { value: 0.9 }, uBl: { value: 0.5 }, uT: { value: 0 }, uPudar: { value: new THREE.Vector4(0, 0, 0, 0) } });
    this.kuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mAO); this.kuad.frustumCulled = false; this.layar.add(this.kuad);
  }
  ubahUkuran(w: number, h: number) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.uK.value.set(w, h); this.r.setSize(w, h, false);
    const a = (r: THREE.WebGLRenderTarget, f: number) => r.setSize(Math.round(w * f), Math.round(h * f)); a(this.utama, 1); a(this.ao, 0.5); a(this.dof, 0.5); a(this.b[0], 0.25); a(this.b[1], 0.25); a(this.b[2], 0.0625); a(this.b[3], 0.0625); a(this.cermin, 0.4);
  }
  private kosong = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private lulus(m: THREE.ShaderMaterial, rt: THREE.WebGLRenderTarget | null) { this.kuad.material = m; this.r.setRenderTarget(rt); this.r.render(this.layar, this.ortho); }
  gambar(L: Lokasi, k: Kamera, t: number, pudar: [number, number, number, number] = [0, 0, 0, 0], tambahan: Gaya = {}) {
    const c = this.kamera, g = { ...L.gaya, ...tambahan };
    c.fov = k.fov ?? 35; c.aspect = this.w / this.h; c.up.set(Math.sin(k.roll ?? 0), Math.cos(k.roll ?? 0), 0); c.position.set(...k.p); c.lookAt(...k.t); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    // bayangan mengikuti pusat perhatian
    const jr = Math.min(L.luasBayang * 0.75, v3(k.t).distanceTo(c.position)), f = c.position.clone().lerp(v3(k.t), jr / Math.max(0.01, v3(k.t).distanceTo(c.position))), s = L.matahari, lb = L.luasBayang, tx = (lb * 2) / s.shadow.mapSize.x;
    f.set(Math.round(f.x / tx / 8) * tx * 8, 0, Math.round(f.z / tx / 8) * tx * 8);
    s.position.copy(f).add(v3(L.arahMatahari).normalize().multiplyScalar(60)); s.target.position.copy(f); s.target.updateMatrixWorld();
    Object.assign(s.shadow.camera, { left: -lb, right: lb, top: lb, bottom: -lb, near: 5, far: 120 }); s.shadow.camera.updateProjectionMatrix();
    for (const m of FASAD) m.emissiveIntensity = g.fasad ?? 0;
    CERMIN.kuat.value = 0; CERMIN.basah.value = g.basah ?? 0;
    if (g.cermin) { // pantulan planar di y=0
      const q = this.cam2; q.fov = c.fov; q.aspect = c.aspect; q.near = 0.1; q.far = 300; q.position.set(k.p[0], -k.p[1], k.p[2]); q.up.set(0, 1, 0); q.lookAt(k.t[0], -k.t[1], k.t[2]); q.updateProjectionMatrix(); q.updateMatrixWorld(true);
      L.cermin.forEach((o) => (o.visible = false)); CERMIN.peta.value = this.kosong; this.r.setRenderTarget(this.cermin); this.r.render(L.scene, q); L.cermin.forEach((o) => (o.visible = true));
      CERMIN.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(q.projectionMatrix).multiply(q.matrixWorldInverse);
      CERMIN.peta.value = this.cermin.texture; CERMIN.kuat.value = g.cermin; this.r.shadowMap.autoUpdate = false;
    }
    this.r.setRenderTarget(this.utama); this.r.render(L.scene, c); this.r.shadowMap.autoUpdate = true;
    const u = this.mAO.uniforms; u.uNF.value.set(c.near, c.far); const ty = Math.tan((c.fov * Math.PI) / 360); u.uP.value.set(ty * c.aspect, ty);
    this.lulus(this.mAO, this.ao);
    const d = this.mDof.uniforms; d.uNF.value.set(c.near, c.far); d.uF.value = k.fokus ?? v3(k.t).distanceTo(c.position); d.uB.value = k.bukaan ?? 0.22; this.lulus(this.mDof, this.dof);
    this.lulus(this.mTerang, this.b[0]);
    const blur = (a: number, b: number, n: number, fx: number) => { for (let i = 0; i < n; i++) { this.mBlur.uniforms.t.value = this.b[a].texture; this.mBlur.uniforms.d.value.set(1 / (this.w * fx), 0); this.lulus(this.mBlur, this.b[b]); this.mBlur.uniforms.t.value = this.b[b].texture; this.mBlur.uniforms.d.value.set(0, 1 / (this.h * fx)); this.lulus(this.mBlur, this.b[a]); } };
    blur(0, 1, 1, 0.25); this.mBlur.uniforms.t.value = this.b[0].texture; this.mBlur.uniforms.d.value.set(1 / (this.w * 0.25), 0); this.lulus(this.mBlur, this.b[2]); blur(2, 3, 2, 0.0625);
    const a = this.mAkhir.uniforms; a.uE.value = (g.ekspos ?? 1) * 1.7; a.uH.value = g.hangat ?? 0; a.uK.value = g.kontras ?? 0.3; a.uJ.value = g.jenuh ?? 1.08; a.uAo.value = g.ao ?? 0.9; a.uBl.value = g.bloom ?? 0.5; a.uT.value = t % 7; a.uPudar.value.set(...pudar);
    this.lulus(this.mAkhir, null);
  }
  /** Peta lingkungan dari warna langit/tanah dan beberapa bidang lampu. */
  lingkungan(atas: number, tengah: number, bawah: number, lampu: { p: V3; s: V3; c: number; i: number }[] = []) {
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(20, 32, 24), a = new Float32Array(g.attributes.position.count * 3), A = new THREE.Color(atas), T = new THREE.Color(tengah), B = new THREE.Color(bawah);
    for (let i = 0; i < a.length / 3; i++) { const y = g.attributes.position.getY(i) / 20, c = y > 0 ? T.clone().lerp(A, Math.pow(y, 0.6)) : T.clone().lerp(B, Math.min(1, -y * 5)); a.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const l of lampu) { const m = new THREE.Mesh(new THREE.BoxGeometry(...l.s), new THREE.MeshBasicMaterial({ color: new THREE.Color(l.c).multiplyScalar(l.i) })); m.position.set(...l.p); s.add(m); }
    const p = new THREE.PMREMGenerator(this.r), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
  }
}

/* ================================================================== */
/* 5. PROPERTI                                                          */
/* ================================================================== */

const memo = <T,>(fn: () => T) => { let v: T | undefined; return () => (v ??= fn()); };
const uangMat = memo(() => {
  const not = (bg: string, bg2: string, besar: string, kecil: string, hias: string) => {
    const [c, g] = kanvas(512, 224), q = g.createLinearGradient(0, 0, 512, 224); q.addColorStop(0, bg); q.addColorStop(0.5, bg2); q.addColorStop(1, bg); g.fillStyle = q; g.fillRect(0, 0, 512, 224);
    g.strokeStyle = hias; g.lineWidth = 1.2; for (let i = 0; i < 26; i++) { g.globalAlpha = 0.35; g.beginPath(); for (let x = 0; x <= 512; x += 8) g.lineTo(x, 112 + Math.sin(x / 34 + i * 0.25) * (12 + i * 3.6)); g.stroke(); }
    g.globalAlpha = 0.5; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(372, 112, 64, 28, (i / 12) * Math.PI, 0, 7); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = hias; g.strokeRect(8, 8, 496, 208); g.font = "800 50px 'Plus Jakarta Sans'"; g.fillText(besar, 24, 62); g.textAlign = "right"; g.fillText(besar, 490, 204); g.textAlign = "left"; g.font = "800 21px 'Plus Jakarta Sans','Noto Sans JP'"; g.fillText(kecil, 24, 200);
    return new THREE.MeshStandardMaterial({ map: jadiTekstur(c), roughness: 0.8, side: THREE.DoubleSide, vertexColors: true });
  };
  return { rp: not("#c8505a", "#e9a29c", "100000", "SERATUS RIBU RUPIAH", "#7c1626"), yen: not("#b79f78", "#e6d9bb", "10000", "壱万円", "#4c3a22") };
});
/** Lembar uang sedikit melengkung. */
const lembar = (jenis: "rp" | "yen", lengkung = 0.012) => { const g = new THREE.PlaneGeometry(0.15, 0.066, 10, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, lengkung * Math.cos((p.getX(i) / 0.075) * 1.4)); g.computeVertexNormals(); const n = p.count, a = new Float32Array(n * 3).fill(1); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(g, uangMat()[jenis]); m.castShadow = true; return m; };
/** Satu bendel uang dengan pita kertas. */
const bendel = (jenis: "rp" | "yen") => {
  const k = new Kit(), sisi = jenis === "rp" ? 0xd99a98 : 0xd9ccb0; for (let i = 0; i < 9; i++) k.kotak(0.15 - (i % 2) * 0.0016, 0.0016, 0.066 - (i % 3) * 0.0008, 0, i * 0.0018, 0, sisi, "kain");
  k.bidang(0.15, 0.066, 0, 0.0171, 0, uangMat()[jenis], { rx: -Math.PI / 2 }); k.kotak(0.024, 0.0178, 0.0672, 0, 0, 0, 0xf4efe2); return k.jadi();
};
/** Kipas uang untuk digenggam: lembar-lembar menyebar dari satu titik. */
const kipas = (jenis: "rp" | "yen", n = 9) => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const l = lembar(jenis, 0.006), p = new THREE.Group(); l.rotation.z = Math.PI / 2; l.position.y = 0.055; p.add(l); p.rotation.z = (i - (n - 1) / 2) * -0.13; p.position.z = i * 0.0016; g.add(p); } return g; };
const dompet = () => {
  const g = new THREE.Group(), L = 0x4a2c1c, sisi = (tanda: number) => { const k = new Kit(); k.kotak(0.115, 0.092, 0.008, 0, 0, 0, L, "kilap", { r: 0.004 }); k.kotak(0.1, 0.05, 0.003, 0, 0.008, tanda * 0.005, 0x5f3a26, "doff", { r: 0.0015 }); k.kotak(0.1, 0.034, 0.003, 0, 0.008, tanda * 0.0075, 0x6b432d, "doff", { r: 0.0015 }); return k.jadi(); };
  const a = sisi(1), b = sisi(1); a.rotation.y = 0.45; b.rotation.y = -0.45; a.position.set(-0.056, 0, 0.022); b.position.set(0.056, 0, 0.022); g.add(a, b);
  const uang = new THREE.Group(); for (let i = 0; i < 7; i++) { const l = lembar("rp", 0.01); l.position.set((i - 3) * 0.003, 0.083 + (i % 3) * 0.006, 0.006 + i * 0.0022); l.rotation.z = (i - 3) * 0.02; uang.add(l); } g.add(uang); g.userData.uang = uang; return g;
};
const onigiri = (s = 1) => {
  const f = new THREE.Shape(), R = 0.046, r = 0.019; for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 3, x = Math.cos(a) * (R - r), y = Math.sin(a) * (R - r); f.absarc(x, y, r, a - Math.PI / 3, a + Math.PI / 3, false); }
  const g = new THREE.ExtrudeGeometry(f, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.007, bevelSegments: 4, curveSegments: 8 }); g.translate(0, 0, -0.009);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = goyang(p.getX(i) * 900 + p.getY(i) * 1300, 3) * 0.0006; p.setZ(i, p.getZ(i) + n); } g.computeVertexNormals();
  const k = new Kit(); k.tambah(g, "doff", 0, 0, 0, 0xf7f4ec); k.kotak(0.04, 0.046, 0.0385, 0, -0.033, 0, 0x15201a, "doff", { r: 0.004 }); const o = k.jadi(); o.scale.setScalar(s); return o;
};
const labelHarga = (teks: string, w = 0.06, h = 0.03, bg = "#fff8d8", fg = "#c5221f") => new THREE.Mesh(new THREE.PlaneGeometry(w, h), papanMat(teks, { w: 256, h: Math.round((256 * h) / w), bg, fg, huruf: "800 1px 'Plus Jakarta Sans'".includes("x") ? "'Plus Jakarta Sans','Noto Sans JP'" : "" }));
const kantong = (c = 0xffffff, merek = "サクラ") => {
  const k = new Kit(), g = new THREE.BoxGeometry(0.28, 0.3, 0.15, 6, 6, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 0.15, b = 1 - 0.16 * Math.max(0, y) ** 2 + 0.05 * goyang(p.getX(i) * 31 + y * 5, 2); p.setX(i, p.getX(i) * b); p.setZ(i, p.getZ(i) * (b + 0.12 * goyang(y * 3 + p.getX(i) * 19, 6))); } g.computeVertexNormals();
  k.tambah(g, "kilap", 0, -0.27, 0, c); k.bidang(0.17, 0.085, 0, -0.27, 0.084, papanMat(merek, { bg: "#ffffff", fg: "#d6336c" })); for (const z of [-0.05, 0.05]) { k.batang([-0.06, -0.13, z], [-0.02, 0.0, 0], 0.005, c); k.batang([0.06, -0.13, z], [0.02, 0.0, 0], 0.005, c); } k.batang([-0.02, 0, 0], [0.02, 0, 0], 0.006, c);
  for (let i = 0; i < 4; i++) k.kotak(0.05, 0.1, 0.05, -0.08 + i * 0.055, -0.15, (i % 2) * 0.04 - 0.02, [0xe2572b, 0x2f7fc1, 0xf0b92e, 0x3f9c55][i], "doff", { rz: (i - 1.5) * 0.15 });
  return k.jadi();
};
const koper = () => { const k = new Kit(); k.kotak(0.36, 0.52, 0.22, 0, 0.06, 0, 0xd08a3a, "kilap", { r: 0.045, seg: 3 }); for (let i = 0; i < 6; i++) k.kotak(0.012, 0.42, 0.226, -0.13 + i * 0.052, 0.11, 0, 0xb87628, "kilap", { r: 0.005 }); for (const x of [-0.13, 0.13]) for (const z of [-0.08, 0.08]) k.tambah(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 14), "doff", x, 0.03, z, 0x222222, { rz: Math.PI / 2 }); k.batang([-0.08, 0.55, -0.08], [-0.08, 0.98, -0.08], 0.008, 0x9a9a9a, "logam"); k.batang([0.08, 0.55, -0.08], [0.08, 0.98, -0.08], 0.008, 0x9a9a9a, "logam"); k.batang([-0.1, 0.98, -0.08], [0.1, 0.98, -0.08], 0.014, 0x222222); return k.jadi(); };
const payung = () => { const g = new THREE.SphereGeometry(0.62, 32, 8, 0, Math.PI * 2, 0, 1.02), k = new Kit(); k.batang([0, 0, 0], [0, 0.95, 0], 0.007, 0xdddddd, "logam"); k.batang([0, -0.06, 0], [0, 0.06, 0], 0.014, 0x222222); const r = k.jadi(), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xdfe9ee, transparent: true, opacity: 0.32, roughness: 0.12, side: THREE.DoubleSide, depthWrite: false })); m.position.y = 0.32; m.scale.y = 0.95; r.add(m); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, kk = new Kit(); let l: V3 = [0, 0.91, 0]; for (let j = 1; j <= 5; j++) { const u = (j / 5) * 1.02, q: V3 = [Math.sin(u) * 0.62 * Math.cos(a), 0.32 + Math.cos(u) * 0.589, Math.sin(u) * 0.62 * Math.sin(a)]; kk.batang(l, q, 0.003, 0xcccccc, "logam", 4); l = q; } r.add(kk.jadi()); } return r; };
const mangkuk = () => {
  const g = new THREE.Group(), k = new Kit(), pr = [[0.045, 0], [0.05, 0.012], [0.072, 0.02], [0.105, 0.055], [0.118, 0.088], [0.114, 0.088], [0.1, 0.055], [0.06, 0.024], [0, 0.022]].map(([x, y]) => new THREE.Vector2(x, y));
  k.tambah(new THREE.LatheGeometry(pr, 48), "kilap", 0, 0, 0, 0x8e1f1a); k.tambah(new THREE.TorusGeometry(0.1165, 0.0022, 8, 48), "kilap", 0, 0.088, 0, 0xe8d5a0, { rx: Math.PI / 2 });
  k.tambah(new THREE.CircleGeometry(0.109, 40), "kilap", 0, 0.073, 0, 0x9c5a22, { rx: -Math.PI / 2 });
  const R = acak(5); for (let i = 0; i < 46; i++) { const a = R() * 7, d = R() * 0.05, c = new THREE.TorusGeometry(0.018 + R() * 0.03, 0.0021, 6, 18, 2.4 + R() * 2); k.tambah(c, "kilap", Math.cos(a) * d - 0.02, 0.073 + R() * 0.008, Math.sin(a) * d + 0.02, [0xf0d48a, 0xe8c674, 0xf5dd9c][i % 3], { rx: -Math.PI / 2 + (R() - 0.5) * 0.5, rz: 0, ry: R() * 6 }); }
  for (let i = 0; i < 3; i++) { k.tambah(new THREE.CylinderGeometry(0.034, 0.034, 0.006, 22), "doff", 0.035 - i * 0.02, 0.081 + i * 0.003, -0.045 + i * 0.012, 0xb9785a, { rx: 0.25, rz: 0.1 }); k.tambah(new THREE.TorusGeometry(0.03, 0.005, 6, 22), "doff", 0.035 - i * 0.02, 0.083 + i * 0.003, -0.045 + i * 0.012, 0xe7c3a5, { rx: Math.PI / 2 + 0.25 }); }
  for (const s of [-1, 1]) { k.bola(0.021, 0.055 + s * 0.012, 0.079, 0.03 + s * 0.022, 0xf6f0e4, "kilap", [1.15, 0.6, 1]); k.bola(0.011, 0.055 + s * 0.012, 0.0865, 0.03 + s * 0.022, 0xf19a1f, "kilap", [1, 0.5, 1]); }
  k.kotak(0.05, 0.075, 0.0015, -0.055, 0.06, -0.07, 0x132019, "doff", { rx: -0.25, ry: 0.5 }); for (let i = 0; i < 40; i++) k.tambah(new THREE.TorusGeometry(0.0035, 0.0013, 5, 8), "doff", (R() - 0.5) * 0.09 - 0.02, 0.085, (R() - 0.5) * 0.08 + 0.035, [0x5fae3c, 0x8ccf58][i % 2], { rx: R() * 3, ry: R() * 3 });
  g.add(k.jadi()); return g;
};
const sumpit = (mi = true) => { const k = new Kit(); k.batang([0.006, 0.13, 0], [0.003, -0.11, 0], 0.0032, 0x6b2b1a, "kilap"); k.batang([-0.008, 0.13, 0.004], [-0.003, -0.11, 0], 0.0032, 0x6b2b1a, "kilap"); const g = k.jadi(); if (mi) { const m = new Kit(); for (let i = 0; i < 9; i++) { let l: V3 = [(i - 4) * 0.0026, -0.098, 0]; for (let j = 1; j <= 7; j++) { const q: V3 = [(i - 4) * 0.0026 + Math.sin(j * 0.9 + i) * 0.003, -0.098 - j * 0.014, Math.cos(j * 0.7 + i * 2) * 0.004]; m.batang(l, q, 0.0021, 0xf0d48a, "kilap"); l = q; } } const n = m.jadi(); n.name = "mi"; g.add(n); } return g; };

/** Kemasan: atlas 8x4 gambar produk. */
const produk = memo(() => {
  const [c, g] = kanvas(1024, 1024), R = acak(77), W = 128, H = 256, kata = ["お茶", "牛乳", "のり塩", "チョコ", "カレー", "抹茶", "コーラ", "ビスコ", "うまい", "みかん", "ラーメン", "いちご", "梅", "鮭", "珈琲", "水"];
  for (let i = 0; i < 32; i++) { const x = (i % 8) * W, y = (i >> 3) * H, h = R() * 360; g.fillStyle = `hsl(${h},${55 + R() * 35}%,${40 + R() * 35}%)`; g.fillRect(x, y, W, H); g.fillStyle = `hsl(${h + 40 + R() * 80},70%,${70 + R() * 20}%)`; if (i % 3 === 0) { g.beginPath(); g.arc(x + W / 2, y + H * 0.6, 44, 0, 7); g.fill(); } else if (i % 3 === 1) g.fillRect(x, y + H * 0.45, W, H * 0.3); else { g.beginPath(); g.moveTo(x, y + H); g.lineTo(x + W, y + H * 0.5); g.lineTo(x + W, y + H); g.fill(); } g.fillStyle = "#fff"; g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 5; g.textAlign = "center"; const t = kata[i % 16]; g.font = `${Math.min(44, 112 / t.length)}px ${HURUF_JP}`; g.strokeText(t, x + W / 2, y + H * 0.3); g.fillText(t, x + W / 2, y + H * 0.3); g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(x + 20, y + H - 30, W - 40, 8); }
  return new THREE.MeshStandardMaterial({ map: jadiTekstur(c), roughness: 0.4, vertexColors: true });
});
const barang = (k: Kit, bentuk: "kotak" | "botol" | "kaleng", w: number, h: number, d: number, x: number, y: number, z: number, i: number, ry = 0) => {
  const g: THREE.BufferGeometry = bentuk === "kotak" ? new THREE.BoxGeometry(w, h, d) : new THREE.CylinderGeometry(w / 2, w / 2, bentuk === "botol" ? h * 0.72 : h, 10), uv = g.attributes.uv, cx = (i % 8) / 8, cy = 1 - ((i >> 3) % 4) / 4 - 0.25;
  for (let j = 0; j < uv.count; j++) { const u = bentuk === "kotak" ? uv.getX(j) : Math.abs(((uv.getX(j) + 0.25) % 1) * 2 - 1); uv.setXY(j, cx + 0.004 + u * 0.117, cy + 0.004 + uv.getY(j) * 0.242); }
  k.tambah(g, produk(), x, y + (bentuk === "botol" ? h * 0.36 : h / 2), z, 0xffffff, { ry }); if (bentuk === "botol") { k.tabung(w * 0.48, w * 0.2, h * 0.16, x, y + h * 0.72, z, 0xeef4f4, "kilap", { seg: 10 }); k.tabung(w * 0.22, w * 0.22, h * 0.1, x, y + h * 0.88, z, 0xffffff, "doff", { seg: 8 }); }
};
/** Mesin penjual otomatis menghadap +z. */
const mesinMinuman = (k: Kit, c: number, malam: boolean) => {
  k.kotak(1.02, 1.83, 0.72, 0, 0.05, 0, c, "kilap", { r: 0.03 }); k.kotak(0.9, 0.86, 0.02, 0, 0.92, 0.35, 0xf2f6f8, "doff"); const L = malam ? 2.2 : 1.2;
  k.bidang(0.88, 0.84, 0, 1.34, 0.362, MAT.lampu, {}, [0.75 * L, 0.85 * L, 0.95 * L]);
  for (let b = 0; b < 3; b++) { k.kotak(0.88, 0.02, 0.12, 0, 0.96 + b * 0.27, 0.42, 0xdfe5e8); for (let i = 0; i < 8; i++) { barang(k, b === 1 ? "kaleng" : "botol", 0.072, b === 1 ? 0.13 : 0.19, 0.07, -0.38 + i * 0.108, 0.98 + b * 0.27, 0.42, (i * 3 + b * 7) % 32); k.kotak(0.05, 0.016, 0.01, -0.38 + i * 0.108, 0.935 + b * 0.27, 0.485, [0.3 * L, 0.9 * L, 0.5 * L], "lampu"); } }
  k.kotak(0.9, 0.88, 0.006, 0, 0.91, 0.5, 0xffffff, MAT.kaca); k.kotak(0.94, 0.03, 0.17, 0, 0.9, 0.43, c, "kilap"); k.kotak(0.94, 0.03, 0.17, 0, 1.79, 0.43, c, "kilap"); for (const x of [-0.47, 0.47]) k.kotak(0.03, 0.9, 0.17, x, 0.9, 0.43, c, "kilap");
  k.kotak(0.62, 0.2, 0.02, -0.1, 0.22, 0.362, 0x1c1f22, "kilap"); k.kotak(0.13, 0.28, 0.03, 0.36, 0.55, 0.365, 0x2a2e33, "kilap"); k.kotak(0.07, 0.03, 0.01, 0.36, 0.74, 0.385, [0.2, 1.6, 0.6], "lampu"); k.bidang(0.5, 0.2, -0.14, 0.65, 0.363, papanMat("つめた〜い", { bg: "#1f6fc4", fg: "#fff" }));
};
/** Mobil kecil Jepang; muka menghadap +z. */
const mobil = (c: number, taksi = false) => {
  const L = 3.5, W = 1.52, g = new THREE.Group(), k = new Kit(), prof = (pts: [number, number][], lebar: number, mat: NamaMat, warna: number, bevel: number) => { const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); const e = new THREE.ExtrudeGeometry(s, { depth: lebar - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }); e.translate(0, 0, -(lebar - bevel * 2) / 2); k.tambah(e, mat, 0, 0, 0, warna, { ry: -Math.PI / 2 }); };
  prof([[-L / 2 + 0.08, 0.3], [-L / 2 + 0.08, 0.95], [-L / 2 + 0.3, 1.02], [0.55, 1.02], [L / 2 - 0.25, 0.88], [L / 2 - 0.08, 0.7], [L / 2 - 0.08, 0.3]], W, "kilap", c, 0.07);
  prof([[-L / 2 + 0.2, 1.0], [-L / 2 + 0.38, 1.5], [0.15, 1.56], [0.85, 1.0]], W - 0.14, "kilap", 0x11161a, 0.05); k.kotak(W - 0.22, 0.05, 1.35, 0, 1.535, -0.62, c, "kilap", { r: 0.02 }); for (const z of [-0.5, 0.1]) k.kotak(W - 0.1, 0.52, 0.05, 0, 1.02, z - 0.35, c, "kilap");
  for (const x of [-1, 1]) for (const z of [-1.08, 1.08]) { k.tambah(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 24), "doff", x * (W / 2 - 0.08), 0.3, z, 0x141414, { rz: Math.PI / 2 }); k.tambah(new THREE.CylinderGeometry(0.18, 0.18, 0.21, 10), "logam", x * (W / 2 - 0.075), 0.3, z, 0xb9bdc1, { rz: Math.PI / 2 }); }
  for (const x of [-0.55, 0.55]) { k.kotak(0.26, 0.13, 0.06, x, 0.68, L / 2 - 0.05, [2.6, 2.5, 2.2], "lampu", { r: 0.03 }); k.kotak(0.14, 0.24, 0.05, x * 1.12, 0.72, -L / 2 + 0.05, [1.6, 0.06, 0.05], "lampu", { r: 0.02 }); k.kotak(0.06, 0.12, 0.16, x * 1.5, 0.98, 0.7, c, "kilap", { r: 0.02 }); }
  k.kotak(0.9, 0.12, 0.03, 0, 0.5, L / 2 - 0.01, 0x1a1a1a, "kilap"); for (const z of [1, -1]) k.bidang(0.33, 0.165, 0, 0.44, z * (L / 2 + 0.008), papanMat("品川 12-34", { bg: z > 0 ? "#f5d742" : "#f5d742", fg: "#111" }), { ry: z > 0 ? 0 : Math.PI }); if (taksi) k.kotak(0.36, 0.13, 0.16, 0, 1.58, -0.5, [1.8, 1.4, 0.5], "lampu", { r: 0.04 });
  g.add(k.jadi()); return g;
};
const pohon = (k: Kit, x: number, z: number, t: number, warna: number[], benih: number, lebar = 1) => {
  const R = acak(benih); k.tabung(0.13 * lebar, 0.08 * lebar, t * 0.55, x, 0, z, 0x5a4636, "doff", { seg: 9 }); const pos: number[] = [], col: number[] = [], nor: number[] = [], C = new THREE.Color();
  for (let c = 0; c < 9; c++) { const a = R() * 7, d = R() * 0.9 * lebar, cy = t * (0.55 + R() * 0.38), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d, r = (0.6 + R() * 0.55) * lebar; k.batang([x, t * 0.45, z], [cx, cy, cz], 0.03 * lebar, 0x5a4636, "doff", 5);
    for (let i = 0; i < 210; i++) { const u = R() * 2 - 1, th = R() * 6.283, s = Math.sqrt(1 - u * u), rr = r * Math.cbrt(0.35 + 0.65 * R()), n = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th)), p = n.clone().multiplyScalar(rr).add(new THREE.Vector3(cx, cy, cz)), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), l = 0.075 + R() * 0.05; C.set(warna[Math.floor(R() * warna.length)]).multiplyScalar(0.55 + 0.6 * ((u + 1) / 2)); const v = [[-l, 0, 0], [0, l * 0.7, 0], [l, 0, 0], [-l, 0, 0], [l, 0, 0], [0, -l * 0.7, 0]].map((e) => v3(e as V3).applyQuaternion(q).add(p)); for (const e of v) { pos.push(e.x, e.y, e.z); nor.push(n.x, n.y * 0.7 + 0.5, n.z); col.push(C.r, C.g, C.b); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(g, MAT.daun); m.castShadow = m.receiveShadow = true; return m;
};
const awanUap = (n: number, r: number, c = 0xffffff, kuat = 0.16) => { const [q, g] = kanvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const grup = new THREE.Group(), t = jadiTekstur(q); for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: c, transparent: true, opacity: 0, depthWrite: false })); s.renderOrder = 5; grup.add(s); } grup.userData.gerak = (t: number) => grup.children.forEach((s, i) => { const u = (t * 0.33 + i / n) % 1, sp = s as THREE.Sprite; sp.position.set(Math.sin(i * 5 + u * 3) * r * 0.5, u * r * 4.5, Math.cos(i * 3 + u * 2) * r * 0.4); sp.scale.setScalar(r * (0.8 + u * 2.4)); sp.material.opacity = kuat * Math.sin(Math.PI * u) ** 1.2; }); return grup; };

/* ================================================================== */
/* 6. LOKASI                                                            */
/* ================================================================== */

const FASAD: THREE.MeshStandardMaterial[] = [];
const buatFasad = () => {
  const jenis = [
    { dinding: "#d9d2c5", jendela: "lebar" }, { dinding: "#b9bcc0", jendela: "pita" }, { dinding: "#a5664c", jendela: "kotak", bata: true }, { dinding: "#8d99a5", jendela: "kaca" },
    { dinding: "#efe9dd", jendela: "balkon" }, { dinding: "#6e6a68", jendela: "kotak" }, { dinding: "#c8b494", jendela: "lebar" }, { dinding: "#49535e", jendela: "kaca" },
  ];
  jenis.forEach((j, n) => {
    const N = 1024, [c, g] = kanvas(N, N), [e, l] = kanvas(N, N), [r, q] = kanvas(N, N), [b, h] = kanvas(512, 512), R = acak(n * 91 + 3), F = N / 4;
    g.fillStyle = j.dinding; g.fillRect(0, 0, N, N); if (j.bata) for (let y = 0; y < 64; y++) for (let x = 0; x < 33; x++) { g.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,220,190"},${R() * 0.13})`; g.fillRect((x - (y % 2) / 2) * 32, y * 16, 30, 14); }
    noda(g, N, N, 18, "rgba(60,50,40,.08)", n + 4, 60, 260); for (let i = 0; i < 24; i++) { const x = R() * N, y = R() * N; const gr = g.createLinearGradient(0, y, 0, y + 200); gr.addColorStop(0, "rgba(50,45,40,.13)"); gr.addColorStop(1, "rgba(50,45,40,0)"); g.fillStyle = gr; g.fillRect(x, y, 5 + R() * 22, 200); }
    l.fillStyle = "#000"; l.fillRect(0, 0, N, N); q.fillStyle = "#00d000"; q.fillRect(0, 0, N, N); h.fillStyle = "#909090"; h.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const px = x * F, py = y * F, W = j.jendela === "pita" ? F : j.jendela === "kaca" ? F - 8 : j.jendela === "kotak" ? F * 0.5 : F * 0.74, H = j.jendela === "kaca" ? F - 14 : j.jendela === "pita" ? F * 0.5 : F * 0.56, wx = px + (F - W) / 2, wy = py + (j.jendela === "kaca" ? 7 : F * 0.2), nyala = R() < 0.5, hangat = R() < 0.6;
      g.fillStyle = "rgba(40,35,30,.55)"; g.fillRect(wx - 6, wy - 6, W + 12, H + 14); const gr = g.createLinearGradient(0, wy, 0, wy + H); gr.addColorStop(0, "#42525d"); gr.addColorStop(1, "#1e282f"); g.fillStyle = gr; g.fillRect(wx, wy, W, H);
      if (R() < 0.55) { g.fillStyle = `rgba(225,218,205,${0.3 + R() * 0.4})`; g.fillRect(wx + 4, wy + 4, (W - 8) * (0.25 + R() * 0.3), H - 8); } g.fillStyle = "#cfd2d3"; for (let i = 1; i < (W > 180 ? 4 : 2); i++) g.fillRect(wx + (W * i) / (W > 180 ? 4 : 2) - 3, wy, 6, H); g.fillRect(wx, wy + H * 0.72, W, 4);
      if (nyala) { const a = 0.35 + R() * 0.65; l.fillStyle = hangat ? `rgba(255,205,130,${a})` : `rgba(215,232,255,${a})`; l.fillRect(wx, wy, W, H); l.fillStyle = "rgba(0,0,0,.35)"; for (let i = 0; i < 4; i++) l.fillRect(wx + R() * W, wy + H * (0.4 + R() * 0.4), 14 + R() * 30, H); }
      q.fillStyle = "#001800"; q.fillRect(wx, wy, W, H); h.fillStyle = "#101010"; h.fillRect(wx / 2, wy / 2, W / 2, H / 2);
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(px, py + F - 6, F, 6); h.fillStyle = "#c8c8c8"; h.fillRect(px / 2, (py + F * 0.85) / 2, F / 2, 10);
    }
    const m = new THREE.MeshStandardMaterial({ map: jadiTekstur(c), emissiveMap: jadiTekstur(e), emissive: 0xffffff, emissiveIntensity: 0, roughnessMap: jadiTekstur(r, false), roughness: 1, metalness: 0, normalMap: normalDari(b, 2.2), vertexColors: true }); m.userData.skala = [12, 12.8]; FASAD.push(m);
  });
};

const gambarAnime = (h: number) => (g: CanvasRenderingContext2D, W: number, H: number) => { // ilustrasi generik untuk papan reklame
  const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, `hsl(${h},85%,72%)`); q.addColorStop(1, `hsl(${h + 60},85%,58%)`); g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,.25)"; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(W / 2, H * 0.55); g.arc(W / 2, H * 0.55, W, i * 0.7, i * 0.7 + 0.3); g.fill(); }
  const s = Math.min(W, H) * 0.3, x = W / 2, y = H * 0.48; g.fillStyle = `hsl(${h + 200},60%,45%)`; g.beginPath(); g.ellipse(x, y, s * 1.12, s * 1.25, 0, 0, 7); g.fill(); g.fillRect(x - s * 1.1, y, s * 0.5, s * 1.6); g.fillRect(x + s * 0.6, y, s * 0.5, s * 1.6);
  g.fillStyle = "#ffe3cf"; g.beginPath(); g.ellipse(x, y + s * 0.15, s * 0.78, s * 0.86, 0, 0, 7); g.fill(); g.fillStyle = `hsl(${h + 200},60%,45%)`; g.beginPath(); g.moveTo(x - s, y - s * 0.1); for (let i = 0; i <= 6; i++) g.lineTo(x - s * 0.9 + i * s * 0.3, y + (i % 2 ? -s * 0.25 : s * 0.12)); g.lineTo(x + s, y - s); g.lineTo(x - s, y - s); g.fill();
  for (const k of [-1, 1]) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x + k * s * 0.34, y + s * 0.3, s * 0.17, s * 0.23, 0, 0, 7); g.fill(); g.fillStyle = `hsl(${h + 120},75%,38%)`; g.beginPath(); g.ellipse(x + k * s * 0.34, y + s * 0.32, s * 0.12, s * 0.19, 0, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x + k * s * 0.34 - s * 0.04, y + s * 0.22, s * 0.05, 0, 7); g.fill(); }
  g.strokeStyle = "#b0503c"; g.lineWidth = s * 0.04; g.beginPath(); g.arc(x, y + s * 0.62, s * 0.13, 0.2, 2.9); g.stroke();
};
const TOKO: [string, string, string][] = [["ラーメン", "#c62b22", "#fff"], ["居酒屋", "#1d1a18", "#ffcf6b"], ["薬", "#1a8f4a", "#fff"], ["本", "#21407e", "#fff"], ["カフェ", "#5a3a25", "#f8e9cf"], ["寿司", "#123a6b", "#fff"], ["焼肉", "#a51616", "#ffe28a"], ["カラオケ", "#e0457b", "#fff"], ["定食", "#f2e6c9", "#a51616"], ["美容室", "#ffffff", "#333"], ["文具", "#f0b92e", "#222"], ["花屋", "#f7dbe3", "#27633a"], ["パン", "#f6e3bd", "#6b3a17"], ["時計", "#20242a", "#e8d08a"]];
const AKIBA: [string, string, string][] = [["アニメ", "#e5322d", "#fff"], ["ゲーム", "#1747d1", "#fff"], ["電気街", "#ffd400", "#d4001a"], ["フィギュア", "#e0329b", "#fff"], ["ホビー", "#00a2c9", "#fff"], ["マンガ", "#ff7a00", "#fff"], ["ガチャ", "#7a2bd6", "#ffe600"], ["中古", "#ffe600", "#111"], ["パソコン", "#0a7f3f", "#fff"], ["カード", "#111", "#ff4d4d"]];
const papanCache = new Map<string, THREE.Material>();
const papanToko = (d: [string, string, string], tegak: boolean, lampu: number) => { const k = d[0] + d[1] + tegak + lampu; if (!papanCache.has(k)) papanCache.set(k, papanMat(d[0], { w: tegak ? 192 : 768, h: tegak ? 768 : 192, bg: d[1], fg: d[2], tegak, lampu })); return papanCache.get(k)!; };
const reklame = (i: number, lampu: number) => { const k = "r" + i + lampu; if (!papanCache.has(k)) papanCache.set(k, papanMat(["新作発売", "夏祭り", "限定版", "最終巻", "大人気"][i % 5], { w: 512, h: 640, fg: "#fff", gambar: (g, w, h) => { gambarAnime((i * 73) % 360)(g, w, h); g.fillStyle = `hsl(${(i * 73 + 180) % 360},80%,35%)`; g.fillRect(0, h * 0.4, 0, 0); }, lampu, huruf: HURUF_JP })); return papanCache.get(k)!; };
/** Isi toko yang terlihat dari balik kaca. */
const isiToko = (i: number) => { const k = "isi" + i; if (!papanCache.has(k)) papanCache.set(k, papanMat("", { w: 512, h: 256, lampu: 1.15, gambar: (g, w, h) => { const R = acak(i * 17 + 5), h0 = [32, 42, 205, 28, 120, 350][i % 6]; const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `hsl(${h0},60%,88%)`); q.addColorStop(1, `hsl(${h0},45%,48%)`); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) { g.fillStyle = "rgba(60,40,25,.55)"; g.fillRect(0, 60 + y * 48, w, 5); for (let x = 0; x < 34; x++) { g.fillStyle = `hsl(${R() * 360},${40 + R() * 40}%,${40 + R() * 35}%)`; const bh = 16 + R() * 24; g.fillRect(x * 15 + 3, 60 + y * 48 - bh, 11, bh); } } g.fillStyle = "rgba(30,20,15,.6)"; for (let j = 0; j < 2; j++) { const x = R() * w; g.beginPath(); g.ellipse(x, h * 0.45, 14, 18, 0, 0, 7); g.fill(); g.fillRect(x - 24, h * 0.5, 48, h); } g.fillStyle = "rgba(255,250,225,.95)"; for (let x = 0; x < 6; x++) g.fillRect(x * 90 + 10, 8, 60, 7); } })); return papanCache.get(k)!; };

/** Satu gedung; muka di z=0 menghadap +z, tengah bawah di titik asal. */
const gedung = (k: Kit, w: number, h: number, d: number, n: number, R: () => number, o: { lampu: number; toko: [string, string, string]; neon?: boolean; polos?: boolean }) => {
  const f = FASAD[n % FASAD.length], y0 = 3.5, tint = new THREE.Color().setHSL(R(), 0.06, 0.82 + R() * 0.14);
  k.kotak(w, h - y0, d, 0, y0, -d / 2, tint, f); k.kotak(w - 0.02, y0, d - 1.1, 0, 0, -d / 2 - 0.55, 0x8b8680, "plester");
  const lantai = Math.floor((h - y0) / 3.2); for (let i = 1; i <= lantai; i++) if (n % 3 !== 1) k.kotak(w + 0.08, 0.13, 0.22, 0, y0 + i * 3.2 - 0.1, 0.02, 0xa9a49c, "beton");
  k.kotak(w + 0.1, 0.5, 0.3, 0, h - 0.1, -0.05, 0x9a958c, "beton"); if (h < 40) { k.tabung(0.7, 0.7, 1.5, w * 0.2, h + 0.5, -d * 0.5, 0xc8ccce, "logam"); k.kotak(1.6, 1, 1.2, -w * 0.2, h + 0.3, -d * 0.4, 0xb0b4b6); }
  // lantai dasar: toko berkaca
  for (const x of [-w / 2 + 0.18, w / 2 - 0.18]) k.kotak(0.36, y0, 1.1, x, 0, -0.55, tint, "ubin");
  k.bidang(w - 0.7, y0 - 0.85, 0, (y0 - 0.85) / 2, -1.08, isiToko(Math.floor(R() * 6))); k.bidang(w - 0.7, 1.1, 0, 0.005, -0.55, "ubin", { rx: -Math.PI / 2 }, 0x9a8f82);
  const pintu = (R() - 0.5) * (w - 3); for (let x = -w / 2 + 0.36; x < w / 2 - 0.3; x += 1.15) k.kotak(0.05, y0 - 0.8, 0.06, x, 0, -0.32, 0x2f3235, "logam"); k.kotak(w - 0.7, y0 - 0.9, 0.02, 0, 0, -0.32, 0xffffff, MAT.kaca); k.kotak(1.7, 0.06, 0.08, pintu, 2.15, -0.3, 0x2f3235, "logam");
  const pp = papanToko(o.toko, false, o.lampu); k.kotak(w - 0.3, 0.86, 0.22, 0, y0 - 0.86, 0.06, 0x333333); k.bidang(Math.min(w - 0.5, 4.4), 0.74, 0, y0 - 0.43, 0.175, pp);
  if (R() < 0.45) { const c = [0xb8352c, 0x2f5d48, 0x28456e, 0xd9a441][Math.floor(R() * 4)]; for (let x = -w / 2 + 0.3; x < w / 2 - 0.3; x += 0.4) k.kotak(0.4, 0.03, 1.1, x + 0.2, y0 - 1.05, 0.5, Math.round(x / 0.4) % 2 ? c : 0xf3eee2, "kain", { rx: 0.32 }); }
  if (R() < 0.5 && !o.polos) { const cn = o.toko[1]; for (let i = 0; i < 4; i++) k.kotak(0.36, 0.5, 0.015, pintu - 0.57 + i * 0.38, 1.72, -0.2, cn, "kain", { rx: (R() - 0.5) * 0.1 }); }
  // papan samping bertulisan tegak
  const np = o.neon ? 3 : 1 + Math.floor(R() * 2); for (let i = 0; i < np && !o.polos; i++) { const hh = Math.min(3.2 + R() * 2, h - y0 - 1.5), y = y0 + 0.5 + R() * Math.max(0, h - y0 - hh - 1.5) * (i ? 1 : 0.15), x = (i % 2 ? -1 : 1) * (w / 2 - 0.5 - Math.floor(i / 2) * 1.2), dft = o.neon ? AKIBA : TOKO, m = papanToko(dft[Math.floor(R() * dft.length)], true, o.lampu); k.kotak(0.24, hh + 0.1, 0.96, x, y - 0.05, 0.62, 0x2c2c2e, "logam"); for (const s of [-1, 1]) k.bidang(0.86, hh, x + s * 0.126, y + hh / 2, 0.62, m, { ry: (s * Math.PI) / 2 }); }
  if (o.neon && h > 12) k.bidang(w * 0.78, Math.min(6.4, h - 6), 0, y0 + 0.8 + Math.min(6.4, h - 6) / 2, 0.14, reklame(Math.floor(R() * 8), o.lampu * 0.75));
  for (let i = 1; i < lantai; i++) if (R() < 0.55 && !o.neon) { const x = (R() - 0.5) * (w - 1.5); k.kotak(0.82, 0.6, 0.32, x, y0 + i * 3.2 + 0.05, 0.22, 0xd8d8d2, "doff", { r: 0.02 }); k.tambah(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 16), "doff", x - 0.12, y0 + i * 3.2 + 0.35, 0.385, 0x55585a, { rx: Math.PI / 2 }); }
  if (n % 8 === 4 && !o.neon) for (let i = 1; i < lantai; i++) { k.kotak(w - 0.6, 0.12, 1, 0, y0 + i * 3.2 - 0.15, 0.5, 0xd8d3c8, "beton"); k.kotak(w - 0.6, 0.95, 0.05, 0, y0 + i * 3.2, 0.98, 0xe9e4d8); for (let j = 0; j < 4; j++) if (R() < 0.5) k.kotak(0.5, 0.75, 0.02, -w / 2 + 1 + j * 1.4, y0 + i * 3.2 + 0.85, 0.7, new THREE.Color().setHSL(R(), 0.35, 0.7), "kain"); }
};
/** Minimarket fiktif "Sakura Mart". */
const mukaKonbini = (k: Kit, w: number, L: number) => {
  k.kotak(w, 4.3, 8, 0, 0, -9.3, 0xe8e6e0, "plester"); k.kotak(w, 0.95, 1.4, 0, 2.85, -0.7, 0xf8f8f4); for (const [y, c] of [[2.95, [0.05, 0.42, 0.2]], [3.2, [1, 1, 1]], [3.45, [0.95, 0.25, 0.42]]] as [number, V3][]) k.kotak(w + 0.02, 0.24, 0.03, 0, y, 0.01, c.map((v) => v * L) as V3, "lampu");
  k.bidang(4.2, 0.84, 0, 3.32, 0.05, papanMat("サクラマート", { w: 1024, h: 200, bg: "#ffffff", fg: "#d6336c", lampu: L })); k.bidang(w - 0.3, 2.8, 0, 1.4, -5.2, isiToko(2)); k.bidang(w, 5.3, 0, 0.004, -2.6, "ubin", { rx: -Math.PI / 2 }, 0xd8d8d4); k.bidang(w, 5.3, 0, 2.84, -2.6, "doff", { rx: Math.PI / 2 }, 0xf2f2f0);
  for (let i = 0; i < 5; i++) k.kotak(0.3, 0.03, 4, -w / 2 + 1 + i * ((w - 2) / 4), 2.8, -2.8, [2.4, 2.5, 2.6], "lampu"); for (const s of [-1, 1]) { k.kotak(0.2, 2.85, 5.3, s * (w / 2 - 0.1), 0, -2.65, 0xe8e6e0, "plester"); k.kotak(0.3, 2.85, 0.3, s * (w / 2 - 0.15), 0, -0.1, 0xdadad6); }
  for (const x of [-2.6, 2.3]) { k.kotak(1.5, 1.35, 0.6, x, 0, -3, 0xd9dcdd); for (let b = 0; b < 3; b++) for (let i = 0; i < 9; i++) barang(k, "kotak", 0.13, 0.22, 0.1, x - 0.62 + i * 0.155, 0.1 + b * 0.42, -2.66, (i * 5 + b * 3) % 32); }
  for (const x of [-w / 2 + 0.3, -w / 2 + 2.1, -1, 1, w / 2 - 2.1, w / 2 - 0.3]) k.kotak(0.06, 2.85, 0.06, x, 0, -0.1, 0x9aa0a4, "logam"); for (const [a, b] of [[-w / 2, -1], [1, w / 2]]) { k.kotak(b - a, 2.85, 0.02, (a + b) / 2, 0, -0.1, 0xffffff, MAT.kaca); k.bidang(1.3, 0.55, (a + b) / 2, 0.75, -0.08, papanMat("おにぎり 100円", { bg: "#ffef9e", fg: "#c81e1e", w: 512, h: 216 })); }
  k.kotak(0.5, 0.95, 0.4, w / 2 - 0.6, 0, 0.35, 0x5d6468); k.kotak(0.5, 0.95, 0.4, w / 2 - 1.15, 0, 0.35, 0x3f7a54);
};
const tiang = (k: Kit, x: number, z: number, lampu: number) => { k.tabung(0.15, 0.11, 8.6, x, 0, z, 0x9b978f, "beton", { seg: 12 }); k.kotak(1.6, 0.09, 0.09, x, 7.6, z, 0x77736c); k.kotak(1.3, 0.09, 0.09, x, 6.9, z, 0x77736c); k.tabung(0.24, 0.24, 0.75, x + 0.35, 6.0, z, 0x8b9092, "logam"); const s = -Math.sign(x); k.batang([x, 5.3, z], [x + s * 1.3, 5.6, z], 0.03, 0x777777, "logam"); k.kotak(0.5, 0.07, 0.18, x + s * 1.3, 5.54, z, [1.6 * lampu, 1.35 * lampu, 1 * lampu], "lampu"); };
const kabel = (k: Kit, a: V3, b: V3, turun = 0.5) => { let l = a; for (let i = 1; i <= 8; i++) { const u = i / 8, q = campur3(a, b, u); q[1] -= Math.sin(Math.PI * u) * turun; k.batang(l, q, 0.014, 0x1c1c1e, "doff", 4); l = q; } };
const pagarJalan = (k: Kit, x: number, a: number, b: number) => { for (let z = a; z < b; z += 2) { k.tabung(0.03, 0.03, 0.8, x, 0, z, 0xe6e6e2, "kilap", { seg: 8 }); k.batang([x, 0.78, z], [x, 0.78, z + 2], 0.025, 0xe6e6e2, "kilap"); k.batang([x, 0.45, z], [x, 0.45, z + 2], 0.018, 0xe6e6e2, "kilap"); } };
const sepeda = (k: Kit, x: number, z: number, ry: number, c: number) => k.di(x, 0, z, ry, () => { for (const s of [-0.5, 0.5]) { k.tambah(new THREE.TorusGeometry(0.3, 0.018, 6, 22), "doff", 0, 0.32, s, 0x1b1b1b, { ry: Math.PI / 2 }); k.tambah(new THREE.TorusGeometry(0.28, 0.006, 4, 22), "logam", 0, 0.32, s, 0xbbbbbb, { ry: Math.PI / 2 }); } const B = (a: V3, b: V3) => k.batang(a, b, 0.016, c, "kilap"); B([0, 0.32, 0.5], [0, 0.95, 0.36]); B([0, 0.5, 0.42], [0, 0.34, -0.02]); B([0, 0.34, -0.02], [0, 0.82, -0.2]); B([0, 0.32, -0.5], [0, 0.34, -0.02]); B([0, 0.32, -0.5], [0, 0.75, -0.18]); k.batang([-0.26, 0.98, 0.3], [0.26, 0.98, 0.3], 0.014, 0xaaaaaa, "logam"); k.kotak(0.14, 0.05, 0.24, 0, 0.84, -0.22, 0x222222, "doff", { r: 0.02 }); k.kotak(0.32, 0.22, 0.24, 0, 0.72, 0.56, 0x8a8f92, "doff"); });

const langit = (o: { atas: string; tengah: string; cakrawala: string; awan: string; tutup: number; benih?: number; matahari?: { x: number; y: number; c: string; r: number } }) => {
  const W = 1024, H = 512, [c, g] = kanvas(W, H), q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, o.atas); q.addColorStop(0.34, o.tengah); q.addColorStop(0.5, o.cakrawala); q.addColorStop(1, o.cakrawala); g.fillStyle = q; g.fillRect(0, 0, W, H);
  if (o.matahari) { const m = o.matahari, r = g.createRadialGradient(m.x * W, m.y * H, 0, m.x * W, m.y * H, m.r * W); r.addColorStop(0, "#fff"); r.addColorStop(0.07, m.c); r.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = r; g.fillRect(0, 0, W, H); }
  const d = g.getImageData(0, 0, W, H), A = new THREE.Color(o.awan).convertLinearToSRGB(), b = o.benih ?? 1, h = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + b * 17) * 43758.5453; return s - Math.floor(s); }, n = (x: number, y: number, px: number) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, e = y - Y, u = f * f * (3 - 2 * f), v = e * e * (3 - 2 * e), m = (i: number) => ((i % px) + px) % px; return campur(campur(h(m(X), Y), h(m(X + 1), Y), u), campur(h(m(X), Y + 1), h(m(X + 1), Y + 1), u), v); };
  for (let y = 0; y < H * 0.5; y++) for (let x = 0; x < W; x++) { const el = 0.5 - y / H, sy = 3 / (el * 2 + 0.16); let s = 0, a = 0.5, p = 8; for (let k = 0; k < 5; k++) { s += a * n((x / W) * p, sy * p * 0.35, p); a *= 0.5; p *= 2; } const w = jepit((s - (1 - o.tutup)) * 4) * jepit(el * 14), i = (y * W + x) * 4, t = jepit((s - 0.4) * 1.6 + 0.35); d.data[i] = campur(d.data[i], A.r * 255 * campur(0.75, 1, t), w); d.data[i + 1] = campur(d.data[i + 1], A.g * 255 * campur(0.75, 1, t), w); d.data[i + 2] = campur(d.data[i + 2], A.b * 255 * campur(0.8, 1, t), w); }
  g.putImageData(d, 0, 0); const m = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 24), new THREE.MeshBasicMaterial({ map: jadiTekstur(c), side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -5; return m;
};

type Waktu = "pagi" | "siang" | "senja" | "malam" | "hujan";
const SUASANA: Record<Waktu, { langit: Parameters<typeof langit>[0]; L: number; sinar: number; kuat: number; arah: V3; hemi: [number, number, number]; kabut: [number, number, number]; env: [number, number, number]; envK: number; gaya: Gaya; lampu: number }> = {
  pagi: { langit: { atas: "#4f8fd0", tengah: "#9cc6e8", cakrawala: "#f5dcc0", awan: "#fff6ea", tutup: 0.5, matahari: { x: 0.3, y: 0.4, c: "#ffe9bd", r: 0.2 } }, L: 1.25, sinar: 0xffe2b8, kuat: 4.2, arah: [-0.3, 0.9, 0.85], hemi: [0xb9d6f2, 0x8a7a66, 1.1], kabut: [0xdfd8cf, 40, 260], env: [0x6fa4dc, 0xe9dccb, 0x77706a], envK: 0.75, gaya: { ekspos: 1.12, hangat: 0.2, fasad: 0.05, cermin: 0 }, lampu: 0.85 },
  siang: { langit: { atas: "#3f86d0", tengah: "#8fc0ea", cakrawala: "#dfeaf0", awan: "#ffffff", tutup: 0.52, benih: 4 }, L: 1.2, sinar: 0xfff3dc, kuat: 4.4, arah: [0.6, 1.25, 0.6], hemi: [0xbcd9f5, 0x8d8272, 1.15], kabut: [0xd5e2ea, 50, 300], env: [0x6fa8e6, 0xdfe6ea, 0x807a72], envK: 0.8, gaya: { ekspos: 1.1, hangat: 0.05, fasad: 0.03 }, lampu: 0.85 },
  senja: { langit: { atas: "#3c5f9e", tengah: "#d79a86", cakrawala: "#ffbf7a", awan: "#ffb08a", tutup: 0.56, benih: 7, matahari: { x: 0.27, y: 0.46, c: "#ffdc9a", r: 0.28 } }, L: 1.3, sinar: 0xffc28a, kuat: 4.2, arah: [-0.3, 0.62, 0.95], hemi: [0xb6a8c8, 0x8a6650, 1.05], kabut: [0xe9b48c, 35, 230], env: [0x5f78b0, 0xf0ae80, 0x6a5448], envK: 0.75, gaya: { ekspos: 1.05, hangat: 0.15, fasad: 0.35 }, lampu: 1.2 },
  malam: { langit: { atas: "#060a18", tengah: "#121a36", cakrawala: "#3a2c50", awan: "#2c2846", tutup: 0.5, benih: 9 }, L: 0.9, sinar: 0x8fa4e0, kuat: 0.5, arah: [0.4, 1, 0.5], hemi: [0x4a5aa0, 0x6a4a58, 0.85], kabut: [0x241c38, 25, 190], env: [0x10162c, 0x6a4468, 0x3a2a34], envK: 0.9, gaya: { ekspos: 1.15, hangat: 0.1, fasad: 1.3, bloom: 0.75, cermin: 1, basah: 0.55, jenuh: 1.14 }, lampu: 1.9 },
  hujan: { langit: { atas: "#56616d", tengah: "#7f8b96", cakrawala: "#a4adb3", awan: "#8b959d", tutup: 0.75, benih: 12 }, L: 1, sinar: 0xc8d6e4, kuat: 0.7, arah: [0.3, 1, 0.4], hemi: [0x9fb0c2, 0x56595c, 1.35], kabut: [0x8d99a3, 12, 110], env: [0x77838f, 0xa5aeb5, 0x4a4d50], envK: 0.8, gaya: { ekspos: 0.98, hangat: -0.45, fasad: 0.75, cermin: 1, basah: 1, jenuh: 0.9, bloom: 0.6 }, lampu: 1.6 },
};
const suasana = (S: Studio, scene: THREE.Scene, w: Waktu, bayang = 15): Lokasi => {
  const s = SUASANA[w], l = new THREE.DirectionalLight(s.sinar, s.kuat); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; l.shadow.radius = 2.5;
  const d = langit(s.langit); (d.material as THREE.MeshBasicMaterial).color.setScalar(s.L); scene.add(d, l, l.target, new THREE.HemisphereLight(s.hemi[0], s.hemi[1], s.hemi[2] * 1.45)); scene.fog = new THREE.Fog(s.kabut[0], s.kabut[1], s.kabut[2]);
  scene.environment = S.lingkungan(...s.env, [{ p: v3(s.arah).normalize().multiplyScalar(14).toArray() as V3, s: [5, 5, 5], c: s.sinar, i: s.kuat * 1.4 }]); scene.environmentIntensity = s.envK;
  return { scene, matahari: l, gaya: s.gaya, cermin: [], arahMatahari: s.arah, luasBayang: bayang };
};

/* ---------- figuran ---------- */
const WARNA_WARGA: Warna[] = [
  { jaket: 0x262b36, kaus: 0xe9ebee, celana: 0x23262f, sepatu: 0x15120f, sol: 0x1a1512, rambut: 0x1b1715 }, { jaket: 0xb79a78, kaus: 0xf3ece2, celana: 0x3b3a40, sepatu: 0x6a4630, rambut: 0x33221a }, { jaket: 0x3c5a78, kaus: 0xd9d4c8, celana: 0x57504a, rambut: 0x1c1614 },
  { kaus: 0xe7cfd0, rok: 0x4d5d4c, sepatu: 0x7a4f38, rambut: 0x2b1b14 }, { jaket: 0xc9574b, kaus: 0xf0ede6, celana: 0x34405a, rambut: 0x3a251a }, { kaus: 0x8a9a7c, celana: 0x4b4540, sepatu: 0x2c2c2e, rambut: 0x2a2725 },
  { jaket: 0x585c64, kaus: 0xcfd9e6, celana: 0x2e3138, sepatu: 0x14110f, sol: 0x171310, rambut: 0x15110f }, { jaket: 0x6f7f9a, kaus: 0xf6f2ea, celana: 0x22242a, rambut: 0x4a2f20 }, { jaket: 0xd9b34a, kaus: 0x2c2c30, celana: 0x40464f, rambut: 0x17120f }, { kaus: 0xf0eee8, rok: 0x2f3a58, sepatu: 0x1c1c1e, rambut: 0x17110f },
];
const figuran: Orang[] = [];
type Lintas = { i: number; x: number; z: number; arah: 1 | -1; v: number; payung?: boolean };
const PAYUNG = memo(() => Array.from({ length: 6 }, payung));
/** Gerakkan pejalan sepanjang z (atau x bila `silang`), berputar di panjang lintasan. */
const jalankan = (scene: THREE.Scene, daftar: Lintas[], t: number, panjang = 44, silang = false, pusat = 0) => {
  daftar.forEach((p, n) => {
    const o = figuran[p.i], d = p.v * t, u = ((((p.z + d * 1) % panjang) + panjang) % panjang) - panjang / 2, z = pusat + u * p.arah, ry = (p.arah > 0 ? 0 : Math.PI) + (silang ? Math.PI / 2 : 0);
    scene.add(o.akar); o.akar.visible = true; o.mulai(); if (silang) o.di(z, p.x, ry); else o.di(p.x + Math.sin(d * 0.2 + n) * 0.1, z, ry); o.jalan(d + n * 0.37, { ayun: p.payung ? 0.5 : 0.9 });
    if (p.payung) { const g = PAYUNG()[n % 6]; o.tangan("R", [-0.14, 1.12 * o.skala, 0.24], { jari: [0.3, 0.1, 0.9], telapak: [1, 0, 0], gaya: "kepal", siku: [-0.4, -1, -0.2] }); o.selesai(t); const h = o.genggam("R"); g.position.copy(h); g.rotation.set(0.04, n, 0.05); scene.add(g); g.visible = true; } else o.selesai(t);
  });
};
const sapuFiguran = () => { figuran.forEach((o) => o.akar.removeFromParent()); PAYUNG().forEach((p) => p.removeFromParent()); };

/* ---------- jalanan (satu pembangun, banyak kawasan) ---------- */
type OpsiJalan = { waktu: Waktu; benih: number; gaya: "kota" | "akiba" | "persimpangan"; lebar: number; lintas: Lintas[]; mobil?: [number, number, number, boolean][]; silang?: Lintas[] };
const bangunJalan = (S: Studio, o: OpsiJalan): Lokasi => {
  const scene = new THREE.Scene(), L = suasana(S, scene, o.waktu), k = new Kit(), lt = new Kit(), R = acak(o.benih), B = o.lebar, tr = 3.4, X = B + tr, lampu = SUASANA[o.waktu].lampu, malam = o.waktu === "malam", neon = o.gaya === "akiba", Z0 = -70, Z1 = 46;
  lt.kotak(B * 2, 0.1, Z1 - Z0 + 40, 0, -0.22, (Z0 + Z1) / 2, 0x4b4d50, "aspal"); for (const s of [-1, 1]) { lt.kotak(tr + 2, 0.12, Z1 - Z0 + 40, s * (B + tr / 2 + 1), -0.12, (Z0 + Z1) / 2, 0xb5b0a6, "trotoar"); lt.kotak(0.16, 0.13, Z1 - Z0 + 40, s * B, -0.13, (Z0 + Z1) / 2, 0xc9c6be, "beton"); lt.kotak(0.3, 0.012, Z1 - Z0, s * (B + 0.75), 0, (Z0 + Z1) / 2, 0xd9a92c, "trotoar"); }
  const cat = (w: number, d: number, x: number, z: number) => lt.kotak(w, 0.006, d, x, -0.12, z, 0xe6e4dc, "aspal"); if (B < 7) for (let z = Z0; z < Z1; z += 5) if (Math.abs(z + 2) > 4) cat(0.13, 2.6, 0, z); for (const s of [-1, 1]) cat(0.12, Z1 - Z0, s * (B - 0.35), (Z0 + Z1) / 2);
  if (o.gaya === "persimpangan") { for (const z of [4, -13]) for (let x = -B + 0.7; x < B; x += 1.05) cat(0.55, 4.2, x, z); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) lt.kotak(0.55, 0.006, 4, -8 + i * 1.45, -0.118 , -4.5 + s * (i - 5.5) * 0.9, 0xe6e4dc, "aspal", { ry: s * 0.85 }); } else for (let x = -B + 0.6; x < B - 0.2; x += 0.95) cat(0.5, 3.4, x, -2);
  const spesial: Record<string, (x: number) => void> = {};
  for (const s of [-1, 1]) {
    let z = Z1, n = Math.floor(R() * 8);
    while (z > Z0) {
      const konbini = o.gaya === "kota" && s === 1 && z <= -2 && !spesial.k, hostel = o.gaya === "kota" && s === 1 && z <= 16 && !spesial.h, w = konbini ? 9 : hostel ? 6 : [6, 9, 9, 12][Math.floor(R() * 4)], h = konbini ? 4.3 : 3.5 + 3.2 * (o.gaya === "persimpangan" ? 5 + Math.floor(R() * 7) : neon ? 4 + Math.floor(R() * 4) : 2 + Math.floor(R() * 5)) + 0.2; n++;
      k.di(s * X, 0, z - w / 2, (-s * Math.PI) / 2, () => {
        if (konbini) { spesial.k = () => 0; scene.userData.konbini = z - w / 2; mukaKonbini(k, w, malam ? 1.5 : 0.95); k.di(0, 4.3, -0.6, 0, () => { k.kotak(w, 9.6, 8, 0, 0, -4, 0xe3dccf, FASAD[4]); }); }
        else if (hostel) {
          spesial.h = () => 0; scene.userData.hostel = z - w / 2; k.kotak(w, h - 3.5, 8, 0, 3.5, -4, 0xffffff, FASAD[6]); k.kotak(w, 3.5, 7, 0, 0, -4.6, 0x6b4a32, "kayu"); for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) k.kotak(0.4, 3.5, 1.1, x, 0, -0.55, 0x4a3222, "kayu");
          for (let x = -2.5; x <= 2.6; x += 0.16) if (Math.abs(x) > 1.15) k.kotak(0.06, 2.6, 0.06, x, 0, -0.5, 0x5b3d28, "kayu"); k.bidang(w - 0.8, 2.7, 0, 1.35, -1.0, papanMat("", { w: 1024, h: 530, lampu: 1.05, gambar: (g, W, H) => { const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, "#ffe6b8"); q.addColorStop(0.7, "#d9a45f"); q.addColorStop(1, "#8a5a32"); g.fillStyle = q; g.fillRect(0, 0, W, H); g.fillStyle = "#a8743f"; for (let x = 0; x < W; x += 64) g.fillRect(x, 0, 3, H * 0.62); g.fillStyle = "#6b4426"; g.fillRect(W * 0.52, H * 0.56, W * 0.4, H * 0.44); g.fillStyle = "#8f6238"; g.fillRect(W * 0.5, H * 0.53, W * 0.44, 18); for (let i = 0; i < 24; i++) { g.fillStyle = i % 5 ? "#7c5230" : "#f3e2c0"; g.fillRect(W * 0.56 + (i % 8) * 42, H * 0.16 + Math.floor(i / 8) * 46, 32, 34); } g.fillStyle = "#fff6dc"; for (const x of [0.16, 0.34]) { g.beginPath(); g.ellipse(W * x, H * 0.2, 34, 42, 0, 0, 7); g.fill(); } g.fillStyle = "#4f6b3c"; g.beginPath(); g.ellipse(W * 0.12, H * 0.66, 52, 74, 0, 0, 7); g.fill(); g.fillStyle = "#5a3a22"; g.fillRect(W * 0.08, H * 0.78, 82, H * 0.22); } })); k.kotak(w, 0.8, 0.3, 0, 2.7, 0, 0x3a281c, "kayu"); k.bidang(3.6, 0.62, 0, 3.1, 0.165, papanMat("ホステル さくら", { w: 1024, h: 176, bg: "#2d1d13", fg: "#ffdf9c", lampu: 1.1 }));
          k.bidang(1.5, 0.3, -1.95, 2.45, 0.02, papanMat("HOSTEL SAKURA", { w: 512, h: 102, bg: "#f4ead8", fg: "#3a281c", huruf: "'Plus Jakarta Sans'" })); for (let i = 0; i < 4; i++) k.kotak(0.5, 0.62, 0.015, -0.78 + i * 0.52, 2.0, -0.3, 0x24406b, "kain"); for (const x of [-1.5, 1.5]) { k.bola(0.2, x, 2.0, 0.2, [2.2, 1.25, 0.6], "lampu", [1, 1.25, 1]); k.tabung(0.12, 0.12, 0.05, x, 2.24, 0.2, 0x221a14); k.batang([x, 2.3, 0.2], [x, 2.7, 0.1], 0.008); }
          for (const x of [-2.3, 2.3]) { k.tabung(0.16, 0.2, 0.36, x, 0, 0.3, 0x8a4f35); k.bola(0.3, x, 0.62, 0.3, 0x3f6b35, "daun", [1, 1.1, 1], 10); }
        } else gedung(k, w, h, 8, n + (neon ? 3 : 0), R, { lampu, toko: neon ? AKIBA[n % 10] : TOKO[(n * 5 + o.benih) % 14], neon: neon || o.gaya === "persimpangan" });
      });
      z -= w + (neon ? 0.15 : 0.35);
    }
  }
  // ujung jalan: gedung tinggi bertumpuk supaya cakrawala tidak kosong
  for (let i = 0; i < 16; i++) k.kotak(12, 26 + R() * 44, 10, -52 + (i % 8) * 15, 0, -84 - Math.floor(i / 8) * 20, new THREE.Color().setHSL(0.6, 0.05, 0.75), FASAD[[0, 1, 2, 4, 5, 4, 6, 7][i % 8]]); for (let i = 0; i < 6; i++) k.kotak(12, 20 + R() * 20, 10, -40 + i * 15, 0, 66, 0xdddddd, FASAD[(i + 3) % 8]);
  if (o.gaya === "persimpangan") k.di(0, 0, -30, 0, () => { for (const [x, w, h, i] of [[-13, 9, 30, 1], [13, 10, 34, 5]]) { k.kotak(w, h, 9, x, 0, -5, 0xffffff, FASAD[i === 1 ? 3 : 7]); k.kotak(w * 0.9, h * 0.42, 0.3, x, 8, -0.4, 0x15171a, "kilap"); k.bidang(w * 0.84, h * 0.39, x, 8 + h * 0.21, -0.22, reklame(i, lampu * 0.9)); } });
  for (let z = Z0 + 6, i = 0; z < Z1; z += 15, i++) for (const s of [-1, 1]) { if (o.gaya === "persimpangan" && Math.abs(z) < 16) continue; const x = s * (B + 0.35); tiang(k, x, z, malam || o.waktu === "hujan" ? 2.4 : 0.5); if (z + 15 < Z1) for (const [dx, y] of [[-0.7, 7.7], [0, 7.7], [0.7, 7.7], [-0.5, 7.0], [0.5, 7.0], [0, 6.2]]) kabel(k, [x + dx, y, z], [x + dx, y, z + 15], 0.5); if (i % 2) for (let j = 0; j < 3; j++) kabel(k, [x, 7.4 - j * 0.2, z], [s * X, 6 + j, z + 4 * (j - 1)], 0.3); }
  if (o.gaya === "kota") { const vm = (scene.userData.hostel as number) - 3.9; k.di(X - 0.45, 0, vm, -Math.PI / 2, () => mesinMinuman(k, 0xe8ecee, malam)); k.di(X - 0.45, 0, vm - 1.15, -Math.PI / 2, () => mesinMinuman(k, 0xc7242b, malam)); k.di(-X + 0.45, 0, -9, Math.PI / 2, () => mesinMinuman(k, 0x2c66b8, malam)); for (let i = 0; i < 5; i++) sepeda(k, X - 0.75, -13.2 - i * 0.55, -Math.PI / 2 + 0.2, [0x2d5d8a, 0xb5382e, 0xd8d8d4, 0x2f6b46, 0x222222][i]); for (const z of [8, -14, 24, -28]) scene.add(pohon(k, -(B + 0.85), z, 5.6, [0x6f9440, 0x86a84c, 0x557d36], z + 90)); scene.add(pohon(k, B + 0.85, 20, 5.4, [0xf3b9c8, 0xf7cdd8, 0xe89db3], 5)); scene.add(pohon(k, B + 0.85, -20, 5.8, [0xf3b9c8, 0xf7cdd8, 0xe89db3], 9)); pagarJalan(k, -(B + 0.3), 2, 42); pagarJalan(k, B + 0.3, 20, 42); }
  if (neon) { k.di(X - 0.45, 0, 3, -Math.PI / 2, () => mesinMinuman(k, 0xe8ecee, true)); k.di(X - 0.45, 0, 4.15, -Math.PI / 2, () => mesinMinuman(k, 0xc7242b, true)); k.di(X - 0.45, 0, 5.3, -Math.PI / 2, () => mesinMinuman(k, 0x2c66b8, true)); }
  // lampu lalu lintas
  for (const [x, z] of [[B + 0.4, 1], [-B - 0.4, -5]]) { k.tabung(0.06, 0.05, 4.6, x, 0, z, 0xb8bbbd, "logam"); k.batang([x, 4.4, z], [x - Math.sign(x) * 2.2, 4.5, z], 0.035, 0xb8bbbd, "logam"); k.kotak(1.05, 0.36, 0.16, x - Math.sign(x) * 2, 4.35, z, 0x3c4246, "doff", { r: 0.05 }); [[0.1, 1.9, 1.2], [0.25, 0.2, 0.03], [0.25, 0.03, 0.03]].forEach((c, i) => k.tambah(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 18), "lampu", x - Math.sign(x) * 2 - 0.33 + i * 0.33, 4.53, z + 0.09, c as V3, { rx: Math.PI / 2 })); k.kotak(0.3, 0.62, 0.14, x, 2.5, z + 0.1, 0x3c4246, "doff", { r: 0.03 }); k.kotak(0.2, 0.2, 0.02, x, 2.57, z + 0.18, [0.1, 1.9, 0.9], "lampu"); }
  const kelompok = k.jadi(), dasarL = lt.jadi({ bayang: false }); scene.add(kelompok, dasarL); L.cermin.push(dasarL);
  if (malam) for (const [x, y, z, c, i] of [[X - 1, 3, -4, 0xff5f9a, 26], [-X + 1, 3.5, -10, 0x4fa8ff, 30], [X - 1, 3, 8, 0xffc26b, 24], [-X + 1, 3.5, 6, 0xff7a4a, 24], [0, 6, -18, 0xb07aff, 34]] as [number, number, number, number, number][]) { const p = new THREE.PointLight(c, i, 20, 1.6); p.position.set(x, y, z); scene.add(p); }
  const mobil2 = (o.mobil ?? []).map(([jalur, z, v, tx], i) => { const m = mobil([0xe8e8e6, 0x2b4a7a, 0xa92e28, 0x1e5a3c, 0xd8c9a0][i % 5], tx); m.rotation.y = jalur > 0 ? Math.PI : 0; scene.add(m); return { m, jalur, z, v }; }); scene.userData.mobil = mobil2;
  const huj: THREE.LineSegments[] = []; if (o.waktu === "hujan") { const n = 2600, p = new Float32Array(n * 6), Q = acak(4); for (let i = 0; i < n; i++) { const x = (Q() - 0.5) * 16, y = Q() * 9, z = (Q() - 0.5) * 22, l = 0.22 + Q() * 0.22; p.set([x, y, z, x + 0.02, y + l, z], i * 6); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); for (let j = 0; j < 2; j++) { const s = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.34 })); s.frustumCulled = false; scene.add(s); huj.push(s); } }
  L.gerak = (t) => {
    jalankan(scene, o.lintas, t); if (o.silang) jalankan(scene, o.silang, t, 15, true);
    mobil2.forEach((q) => { q.m.visible = true; const P = Z1 - Z0, u = (((q.z + q.v * t) % P) + P) % P; q.m.position.set(q.jalur, -0.12, q.jalur > 0 ? Z1 - u : Z0 + u); });
    huj.forEach((s, j) => s.position.set(0, -(((t * 9 + j * 4.5) % 9)) + 4.5 * 0 + (j ? 9 : 0) * 0 + 0.001, j * 0.7)); huj.forEach((s) => { const c = S.kamera.position; s.position.x = c.x; s.position.z += c.z - 5; });
  };
  return L;
};

/* ---------- kota dari udara (pembuka, dan latar teras penutup) ---------- */
const bangunKota = (S: Studio, waktu: "pagi" | "senja", teras: boolean): Lokasi => {
  const scene = new THREE.Scene(), L = suasana(S, scene, waktu, teras ? 9 : 150), R = acak(8), k = new Kit(), Y0 = teras ? -62 : 0; scene.fog = new THREE.Fog(SUASANA[waktu].kabut[0], teras ? 60 : 120, teras ? 620 : 640);
  const bentuk: [number, number, number, number][] = [[12, 14, 12, 0], [12, 20, 15, 4], [18, 27, 15, 6], [15, 34, 15, 1], [21, 52, 18, 3], [18, 74, 18, 7], [24, 110, 24, 3], [15, 24, 12, 2], [15, 17, 18, 5]], posisi: THREE.Matrix4[][] = bentuk.map(() => []), warna: THREE.Color[][] = bentuk.map(() => []);
  const kosong = (x: number, z: number) => (Math.hypot(x - 30, z + 170) < 30) || (teras && Math.hypot(x, z) < 19);
  for (let i = -19; i <= 19; i++) for (let j = -19; j <= 19; j++) { const x = i * 25 + (R() - 0.5) * 4, z = j * 24 + (R() - 0.5) * 4, d = Math.hypot(x, z), u = R(), inti = Math.exp(-(((x + 90) ** 2 + (z + 210) ** 2) / 9000)) + Math.exp(-(((x - 130) ** 2 + (z + 120) ** 2) / 7000)) * 0.8; if (kosong(x, z) || (i % 5 === 0) || d > 470) continue; const b = u < inti * 0.75 ? 4 + Math.floor(R() * 3) : u < 0.3 ? 3 : [0, 1, 2, 7, 8][Math.floor(R() * 5)]; posisi[b].push(new THREE.Matrix4().compose(new THREE.Vector3(x, Y0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.floor(R() * 4) * (Math.PI / 2)), new THREE.Vector3(1, 0.8 + R() * 0.4, 1))); warna[b].push(new THREE.Color().setHSL(0.05 + R() * 0.1, R() * 0.12, 0.72 + R() * 0.25)); }
  bentuk.forEach(([w, h, d, f], i) => { const q = new Kit(); q.kotak(w, h, d, 0, 0, 0, 0xffffff, FASAD[f]); const g1 = (q.jadi().children[0] as THREE.Mesh).geometry, a = new Kit(); a.kotak(w + 0.3, 0.9, d + 0.3, 0, h, 0, 0x9a958c, "beton"); a.kotak(w * 0.4, 2.4, d * 0.35, w * 0.15, h + 0.9, 0, 0x8b8f92, "beton"); a.kotak(w * 0.2, 1.3, d * 0.2, -w * 0.25, h + 0.9, d * 0.2, 0xb5b9bb); const atas = a.jadi().children as THREE.Mesh[]; for (const [g, m] of [[g1, FASAD[f]], ...atas.map((e) => [e.geometry, e.material])] as [THREE.BufferGeometry, THREE.Material][]) { const im = new THREE.InstancedMesh(g, m, posisi[i].length); posisi[i].forEach((p, n) => { im.setMatrixAt(n, p); im.setColorAt(n, warna[i][n]); }); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); } });
  k.kotak(1100, 0.2, 1100, 0, Y0 - 0.25, 0, 0x84857f, "aspal"); for (let i = -15; i <= 15; i += 5) k.kotak(14, 0.06, 1000, i * 25, Y0, 0, 0x55575a); const Rr = acak(3); for (let i = -4; i <= 4; i++) for (let j = 0; j < 60; j++) { const z = -460 + j * 15 + Rr() * 6; k.kotak(1.7, 1.3, 4, i * 125 + (j % 2 ? 2.6 : -2.6), Y0 + 0.1, z, [0xe8e8e8, 0x333333, 0xb03028, 0x2d4f80, 0xd9b233][Math.floor(Rr() * 5)], "kilap"); k.kotak(1.5, 0.35, 0.2, i * 125 + (j % 2 ? 2.6 : -2.6), Y0 + 0.6, z + (j % 2 ? -2.1 : 2.1), waktu === "senja" ? [3, 2.4, 1.5] : [1, 0.9, 0.8], "lampu"); }
  for (let i = 0; i < 160; i++) { const x = (Rr() - 0.5) * 700, z = (Rr() - 0.5) * 700; if (!(teras && Math.hypot(x, z) < 24)) k.bola(3 + Rr() * 3, x, Y0 + 3, z, [0x5d7f3e, 0x6f9148, 0xe3a9b8][i % 3], "daun", [1, 0.8, 1], 7); }
  // menara rangka merah-putih
  k.di(30, Y0, -170, 0.3, () => { const H = 168, lebar = (u: number) => 19 * Math.pow(1 - u, 2.1) + 1.5, N = 15, col = (i: number) => (Math.floor(i / 2) % 2 ? 0xf3eee6 : 0xe2461f); for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N, wa = lebar(a), wb = lebar(b), ya = a * H, yb = b * H, c = col(i), P = (w: number, y: number, s: number): V3 => [[w, y, w], [w, y, -w], [-w, y, -w], [-w, y, w]][s] as V3; for (let s = 0; s < 4; s++) { const r = campur(1.0, 0.35, a); k.batang(P(wa, ya, s), P(wb, yb, s), r, c, "kilap", 5); k.batang(P(wa, ya, s), P(wb, yb, (s + 1) % 4), r * 0.45, c, "kilap", 4); k.batang(P(wa, ya, (s + 1) % 4), P(wb, yb, s), r * 0.45, c, "kilap", 4); k.batang(P(wb, yb, s), P(wb, yb, (s + 1) % 4), r * 0.5, c, "kilap", 4); } } k.kotak(13, 6, 13, 0, 70, 0, 0xf6f3ec, "kilap", { r: 1 }); k.kotak(13.2, 1.6, 13.2, 0, 72, 0, waktu === "senja" ? [2.4, 1.6, 0.8] : [0.5, 0.6, 0.7], "lampu"); k.kotak(6, 4, 6, 0, 118, 0, 0xf6f3ec, "kilap", { r: 0.8 }); k.tabung(0.8, 0.15, 32, 0, H, 0, 0xe2461f, "kilap"); });
  k.di(-210, Y0, -330, 0, () => { k.tabung(13, 5, 150, 0, 0, 0, 0xcfd6dc, "logam", { seg: 18 }); k.tabung(8, 8, 9, 0, 140, 0, 0xdfe5ea, "logam"); k.tabung(4, 2, 50, 0, 150, 0, 0xcfd6dc, "logam"); k.tabung(1, 0.2, 40, 0, 200, 0, 0xdfe5ea, "logam"); });
  scene.add(k.jadi());
  { const g = new THREE.ConeGeometry(190, 120, 64, 24, true), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 120 + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), s = y > 0.62 + 0.07 * Math.sin(a * 9) + 0.04 * Math.sin(a * 23); const f = (1 + 0.5 * (1 - y) ** 2.2) * (1 + 0.02 * Math.sin(a * 17)); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); if (y > 0.96) p.setY(i, 0.455 * 120); const q = new THREE.Color(s ? 0xf2f2f6 : waktu === "senja" ? 0xb8a3b0 : 0xd3dae3); c.set([q.r, q.g, q.b], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, color: waktu === "senja" ? 0xe0b0a0 : 0xe6ecf4 })); m.position.set(-120, Y0 + 56, -560); scene.add(m); }
  if (teras) {
    const a = new Kit(), b = new Kit(); b.kotak(16, 0.3, 12, 0, -0.3, 0, 0xa98a66, "kayu"); a.kotak(17, 60, 13, 0, -60.3, 0, 0xffffff, FASAD[3]); for (let x = -8; x <= 8; x += 1.6) { a.kotak(0.05, 1.1, 0.05, x, 0, -5.9, 0x2b2e31, "logam"); } for (const x of [-8, 8]) for (let z = -5.9; z <= 6; z += 1.7) a.kotak(0.05, 1.1, 0.05, x, 0, z, 0x2b2e31, "logam"); a.kotak(16.1, 0.06, 0.08, 0, 1.1, -5.9, 0x4a3524, "kayu"); for (const x of [-8, 8]) { a.kotak(0.08, 0.06, 12, x, 1.1, 0, 0x4a3524, "kayu"); a.kotak(0.015, 0.95, 11.8, x, 0.1, 0, 0xffffff, MAT.kaca); } a.kotak(16, 0.95, 0.015, 0, 0.1, -5.9, 0xffffff, MAT.kaca);
    for (const [x, z] of [[-6.6, -4.6], [6.6, -4.6], [-6.6, 3], [6.6, 3]]) { a.kotak(1.5, 0.55, 1, x, 0, z, 0xcfc8bb, "beton", { r: 0.04 }); for (let i = 0; i < 9; i++) a.bola(0.26 + (i % 3) * 0.05, x - 0.55 + (i % 5) * 0.27, 0.7 + (i % 3) * 0.1, z - 0.2 + (i % 2) * 0.35, [0x52743a, 0x6a8b45, 0xe7a7b9][i % 3], "daun", [1, 1, 1], 9); } a.kotak(2.4, 0.08, 0.5, -4.2, 0.42, -3.4, 0x9a7450, "kayu", { r: 0.02 }); for (const x of [-5.2, -3.2]) a.kotak(0.08, 0.42, 0.45, x, 0, -3.4, 0x2b2e31, "logam");
    for (const s of [-1, 1]) { a.tabung(0.03, 0.03, 3, s * 7.6, 0, -5.5, 0x2b2e31, "logam"); a.tabung(0.03, 0.03, 3, s * 7.6, 0, 5.5, 0x2b2e31, "logam"); for (let i = 0; i < 14; i++) { const u = (i + 0.5) / 14; a.bola(0.045, s * 7.6, 2.95 - Math.sin(Math.PI * u) * 0.5, -5.5 + u * 11, [3.4, 2.3, 1.1], "lampu", [1, 1, 1], 8); } } for (let i = 0; i < 18; i++) { const u = (i + 0.5) / 18; a.bola(0.045, -7.6 + u * 15.2, 2.95 - Math.sin(Math.PI * u) * 0.55, -5.5, [3.4, 2.3, 1.1], "lampu", [1, 1, 1], 8); }
    kabel(a, [-7.6, 3, -5.5], [7.6, 3, -5.5], 0.5); scene.add(a.jadi(), b.jadi());
  }
  if (!teras) L.gaya = { ...L.gaya, ao: 0 };
  return L;
};

/* ---------- ruang dalam: kerangka cahaya bersama ---------- */
const ruang = (S: Studio, o: { sinar: number; kuat: number; arah: V3; hemi: [number, number, number]; env: [number, number, number]; envK: number; lampu: { p: V3; s: V3; c: number; i: number }[]; gaya: Gaya; titik?: [number, number, number, number, number, number?][]; bayang?: number; latar?: number }): Lokasi => {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(o.latar ?? 0x0a0a0c); const l = new THREE.DirectionalLight(o.sinar, o.kuat); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012; l.shadow.radius = 4; scene.add(l, l.target, new THREE.HemisphereLight(...o.hemi));
  for (const [x, y, z, c, i, d] of o.titik ?? []) { const p = new THREE.PointLight(c, i, d ?? 7, 1.8); p.position.set(x, y, z); scene.add(p); }
  scene.environment = S.lingkungan(...o.env, o.lampu); scene.environmentIntensity = o.envK; return { scene, matahari: l, gaya: o.gaya, cermin: [], arahMatahari: o.arah, luasBayang: o.bayang ?? 4.5 };
};

/** Kamar dengan meja kerja; tokoh duduk di (0,0,0) menghadap +z, meja di depannya. */
const bangunKamar = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xffe4c4, kuat: 2.3, arah: [-0.55, 1, 0.85], hemi: [0x8a7a78, 0x6a4a34, 0.9], env: [0x5a4a40, 0x8a6a50, 0x3a2a20], envK: 0.55, lampu: [{ p: [-8, 8, 8], s: [5, 5, 5], c: 0xffcf95, i: 7 }, { p: [9, 3, -8], s: [3, 6, 3], c: 0x6f8fe0, i: 3 }], gaya: { ekspos: 1.15, hangat: -0.1, bloom: 0.6, fasad: 1.2 }, titik: [[-0.62, 1.28, 0.85, 0xffcf98, 3.2, 5], [1.9, 1.7, -2.2, 0xff9d55, 5, 6], [-2.3, 1.6, -1.8, 0x5f86ff, 4, 5]] }), k = new Kit(), lt = new Kit();
  lt.kotak(6, 0.1, 7, 0, -0.1, 0, 0x8d6a48, "kayu"); k.kotak(6, 2.9, 0.1, 0, 0, -3, 0xcdbfa9, "plester"); k.kotak(6, 2.9, 0.1, 0, 0, 3.2, 0xcdbfa9, "plester"); k.kotak(0.1, 2.9, 6.4, 3, 0, 0, 0xc4b49c, "plester"); k.kotak(0.1, 2.9, 6.4, -3, 0, 0, 0xc4b49c, "plester"); k.kotak(6, 0.1, 6.4, 0, 2.9, 0, 0xe0d6c6, "plester"); k.kotak(5.9, 0.1, 0.03, 0, 0, -2.94, 0x5b4030, "kayu");
  // meja + barang
  k.kotak(1.7, 0.045, 0.78, 0, 0.7, 0.72, 0xa0724a, "kayu", { r: 0.012 }); for (const x of [-0.78, 0.78]) for (const z of [0.4, 1.04]) k.kotak(0.05, 0.7, 0.05, x, 0, z, 0x6b482e, "kayu");
  k.tabung(0.09, 0.08, 0.02, -0.66, 0.745, 0.98, 0x1f2326, "kilap", { seg: 24 }); k.batang([-0.66, 0.76, 0.98], [-0.74, 1.08, 1.0], 0.009, 0x1f2326, "kilap"); k.batang([-0.74, 1.08, 1.0], [-0.6, 1.3, 0.94], 0.009, 0x1f2326, "kilap"); k.tambah(new THREE.CylinderGeometry(0.035, 0.1, 0.13, 24, 1, true), "kilap", -0.57, 1.29, 0.92, 0x2e5a4c, { rz: 0.35 }); k.bola(0.04, -0.58, 1.25, 0.915, [5, 3.4, 1.7], "lampu");
  k.tabung(0.036, 0.04, 0.09, 0.62, 0.745, 0.92, 0xe9e2d2, "kilap", { seg: 24 }); k.tambah(new THREE.TorusGeometry(0.026, 0.006, 8, 16), "kilap", 0.665, 0.79, 0.92, 0xe9e2d2); k.tabung(0.033, 0.033, 0.002, 0.62, 0.825, 0.92, 0x4a2a14, "kilap"); [0x2b4a6b, 0xc9a24a, 0x8c3b32].forEach((c, i) => k.kotak(0.17, 0.022, 0.24, 0.62, 0.745 + i * 0.022, 0.62, c, "doff", { ry: 0.1 * i - 0.1 }));
  // rak dan dinding
  k.kotak(1.5, 0.04, 0.26, 1.35, 1.45, -2.82, 0x8a6142, "kayu"); k.kotak(1.5, 0.04, 0.26, 1.35, 1.9, -2.82, 0x8a6142, "kayu"); const R = acak(6); for (const y of [1.49, 1.94]) { let x = 0.7; while (x < 1.95) { const w = 0.025 + R() * 0.03, h = 0.2 + R() * 0.1; k.kotak(w, h, 0.17, x, y, -2.84, new THREE.Color().setHSL(R(), 0.45, 0.42), "doff"); x += w + 0.004; if (R() < 0.08) x += 0.15; } }
  k.bidang(0.72, 1.0, -0.05, 1.72, -2.94, papanMat("", { w: 512, h: 720, gambar: (g, w, h) => { g.fillStyle = "#f2e3c6"; g.fillRect(0, 0, w, h); g.fillStyle = "#d8442f"; g.beginPath(); g.arc(w * 0.5, h * 0.34, 120, 0, 7); g.fill(); g.fillStyle = "#3a5a80"; g.beginPath(); g.moveTo(20, h * 0.72); g.lineTo(w * 0.5, h * 0.36); g.lineTo(w - 20, h * 0.72); g.fill(); g.fillStyle = "#f8f8f8"; g.beginPath(); g.moveTo(w * 0.38, h * 0.457); g.lineTo(w * 0.5, h * 0.36); g.lineTo(w * 0.62, h * 0.457); g.lineTo(w * 0.55, h * 0.44); g.lineTo(w * 0.5, h * 0.475); g.lineTo(w * 0.44, h * 0.44); g.fill(); g.fillStyle = "#22303f"; g.font = `92px ${HURUF_JP}`; g.textAlign = "center"; g.fillText("日本", w / 2, h * 0.88); } })); k.kotak(0.78, 1.06, 0.02, -0.05, 1.19, -2.965, 0x3a281c, "kayu");
  // jendela malam di kiri belakang
  k.kotak(1.5, 1.35, 0.04, -1.75, 0.95, -2.95, 0x4a3524, "kayu"); k.bidang(1.38, 1.23, -1.75, 1.625, -2.92, papanMat("", { w: 512, h: 456, lampu: 1.0, gambar: (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, "#0c1430"); q.addColorStop(1, "#3c2f5e"); g.fillStyle = q; g.fillRect(0, 0, w, h); const Q = acak(2); for (let i = 0; i < 14; i++) { const x = i * 38, hh = 120 + Q() * 190; g.fillStyle = `rgb(${14 + Q() * 16},${16 + Q() * 16},${34 + Q() * 20})`; g.fillRect(x, h - hh, 40, hh); for (let y = h - hh + 8; y < h; y += 14) for (let xx = x + 5; xx < x + 34; xx += 10) if (Q() < 0.45) { g.fillStyle = Q() < 0.7 ? "#ffd48a" : "#bfe0ff"; g.fillRect(xx, y, 5, 7); } } } })); k.kotak(0.04, 1.3, 0.05, -1.75, 0.98, -2.9, 0x4a3524, "kayu"); for (const x of [-2.62, -0.9]) for (let i = 0; i < 5; i++) k.kotak(0.06, 1.7, 0.05, x - 0.12 + i * 0.055, 0.75, -2.84 + (i % 2) * 0.03, 0xb7a48a, "kain", { r: 0.02 });
  // kasur, lampu lantai, tanaman
  k.kotak(1.1, 0.3, 2.1, 2.35, 0, -1.2, 0x7a5638, "kayu", { r: 0.02 }); k.kotak(1.06, 0.2, 2.06, 2.35, 0.3, -1.2, 0xe9e4da, "kain", { r: 0.07, seg: 3 }); k.kotak(1.1, 0.12, 1.4, 2.35, 0.44, -0.85, 0x50678a, "kain", { r: 0.05, seg: 3 }); k.kotak(0.7, 0.14, 0.4, 2.35, 0.5, -1.95, 0xf4f0e6, "kain", { r: 0.06, seg: 3 }); k.tabung(0.13, 0.13, 0.03, 1.55, 0, -2.5, 0x2a2420); k.tabung(0.012, 0.012, 1.45, 1.55, 0, -2.5, 0x2a2420); k.tabung(0.17, 0.13, 0.26, 1.55, 1.4, -2.5, [2.6, 1.6, 0.85], "lampu", { seg: 20 }); k.tabung(0.14, 0.18, 0.3, -2.5, 0, -2.3, 0xd8d0c2, "kilap"); for (let i = 0; i < 12; i++) { const a = i * 2.4, h = 0.6 + (i % 4) * 0.18; k.batang([-2.5, 0.28, -2.3], [-2.5 + Math.cos(a) * 0.16, h, -2.3 + Math.sin(a) * 0.16], 0.006, 0x4a6b38); k.bola(0.1, -2.5 + Math.cos(a) * 0.2, h + 0.06, -2.3 + Math.sin(a) * 0.2, 0x4c7a3a, "daun", [1, 0.25, 0.6], 8); }
  // kursi
  k.kotak(0.46, 0.05, 0.44, 0, 0.42, -0.06, 0x7a5638, "kayu", { r: 0.02 }); k.kotak(0.44, 0.04, 0.42, 0, 0.455, -0.06, 0x6a7a68, "kain", { r: 0.02 }); for (const x of [-0.19, 0.19]) { k.kotak(0.035, 0.42, 0.035, x, 0, 0.12, 0x6b482e, "kayu"); k.kotak(0.035, 0.92, 0.035, x, 0, -0.27, 0x6b482e, "kayu"); } for (const y of [0.64, 0.8]) k.kotak(0.4, 0.07, 0.02, 0, y, -0.27, 0x7a5638, "kayu", { r: 0.008 });
  const dl = lt.jadi(); L.scene.add(k.jadi(), dl); L.cermin.push(dl); return L;
};

/** Hotel kapsul: lorong sepanjang z, dua tingkat kapsul di kiri-kanan. */
const bangunKapsul = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xffe6c4, kuat: 1.5, arah: [0.25, 1, 0.5], hemi: [0xe8d6be, 0x8a6a4c, 1.25], env: [0xd8c4a8, 0xb0906c, 0x6a5038], envK: 0.6, lampu: [{ p: [0, 12, 0], s: [3, 1, 20], c: 0xffe2b8, i: 6 }], gaya: { ekspos: 1.05, hangat: 0.05, cermin: 0.55, bloom: 0.55 }, titik: [[1.9, 1.15, 0, 0xffc070, 2.2, 3], [1.9, 1.15, 1.3, 0xffc070, 2, 3], [-1.9, 1.15, -1.3, 0xffc070, 2, 3]] }), k = new Kit(), lt = new Kit();
  lt.kotak(2.3, 0.1, 16, 0, -0.1, 0, 0xb18a60, "kayu"); k.kotak(2.3, 0.1, 16, 0, 2.55, 0, 0xf2ebdf, "plester"); for (let z = -7; z <= 7; z += 2) { k.kotak(0.16, 0.03, 1.4, 0, 2.52, z, [2.4, 2.0, 1.45], "lampu"); }
  for (const s of [-1, 1]) for (let i = -6; i < 6; i++) { const z = i * 1.3 + 0.65; for (let b = 0; b < 2; b++) { const y = 0.28 + b * 1.14, x = s * 1.15, c = 0xefe3cd; const P = (w: number, h: number, d: number, dx: number, dy: number, dz: number, cc: THREE.ColorRepresentation | V3 = c, m: NamaMat = "kayu", r = 0) => k.kotak(w, h, d, x + s * dx, y + dy, z + dz, cc, m, r ? { r } : {});
      P(0.06, 0.09, 1.3, 0.03, -0.05, 0, 0xc39a6c); P(0.06, 0.09, 1.3, 0.03, 1.0, 0, 0xc39a6c); P(0.06, 1.05, 0.1, 0.03, 0, -0.6, 0xc39a6c); P(0.06, 1.05, 0.1, 0.03, 0, 0.6, 0xc39a6c); P(2, 0.04, 1.14, 1, 0, 0, 0xd8b88c); P(2, 0.04, 1.14, 1, 1.0, 0, c, "plester"); P(2, 1, 0.03, 1, 0, -0.56, c, "plester"); P(2, 1, 0.03, 1, 0, 0.56, c, "plester"); P(0.04, 1, 1.12, 1.98, 0, 0, 0xcfb28a); P(1.9, 0.12, 1.02, 1, 0.04, 0, 0xf5f2ea, "kain", 0.05); P(0.9, 0.08, 1.0, 0.75, 0.15, 0, (i + b) % 2 ? 0x6e86a4 : 0x8a9a78, "kain", 0.035); P(0.34, 0.11, 0.56, 1.72, 0.16, 0, 0xffffff, "kain", 0.05); P(0.5, 0.02, 0.05, 1.3, 0.9, -0.52, [3.2, 2.1, 1.1], "lampu"); P(0.02, 0.26, 0.42, 1.95, 0.5, 0.1, 0x14181c, "kilap");
      k.bidang(0.16, 0.11, x - s * 0.003, y + 0.98 + 0.045, z - 0.5, papanMat(String(200 + (i + 6) * 2 + b + (s > 0 ? 0 : 40)), { w: 128, h: 88, bg: "#3a281c", fg: "#ffe3b0", huruf: "'Plus Jakarta Sans'" }), { ry: (-s * Math.PI) / 2 }); if ((i * 7 + b * 3 + (s > 0 ? 1 : 0)) % 5 === 0 && !(s > 0 && i === 0)) for (let q = 0; q < 9; q++) P(0.03, 0.96, 0.12, 0.06 + (q % 2) * 0.02, 0.03, -0.5 + q * 0.125, 0x8d8272, "kain", 0.012); }
    k.batang([s * 1.1, 0.3, z + 0.62], [s * 1.1, 1.5, z + 0.62], 0.012, 0x3a3a3c, "logam"); for (let q = 0; q < 3; q++) k.batang([s * 1.1, 0.5 + q * 0.3, z + 0.52], [s * 1.1, 0.5 + q * 0.3, z + 0.72], 0.01, 0x3a3a3c, "logam"); k.kotak(0.5, 0.28, 1.3, s * 1.4, 0, z, 0xa57c52, "kayu"); }
  k.kotak(2.3, 2.6, 0.1, 0, 0, -8, 0x6b4a32, "kayu"); k.bidang(1.2, 0.5, 0, 1.9, -7.93, papanMat("お静かに", { bg: "#f4ead8", fg: "#3a281c", sub: "HARAP TENANG" })); k.kotak(0.9, 2.05, 0.06, 0, 0, -7.94, 0x8a6142, "kayu"); k.kotak(2.3, 2.6, 0.1, 0, 0, 8, 0x6b4a32, "kayu");
  const d = lt.jadi(); L.scene.add(k.jadi(), d); L.cermin.push(d); return L;
};

/** Bagian dalam minimarket. Rak dingin onigiri di dinding x=-3.9 menghadap +x. */
const bangunKonbini = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xffffff, kuat: 1.5, arah: [0.35, 1, 0.3], hemi: [0xf4f8ff, 0xb8b4ac, 1.7], env: [0xffffff, 0xd8dce0, 0x8a8a86], envK: 0.65, lampu: [{ p: [-4, 12, 0], s: [2, 1, 22], c: 0xffffff, i: 7 }, { p: [4, 12, 0], s: [2, 1, 22], c: 0xffffff, i: 7 }], gaya: { ekspos: 0.84, hangat: -0.05, cermin: 0.85, bloom: 0.35, kontras: 0.34 }, bayang: 5.5 }), k = new Kit(), lt = new Kit(), R = acak(31);
  lt.kotak(9, 0.1, 13, 0, -0.1, 0, 0xe6e6e2, "ubin"); k.kotak(9, 0.1, 13, 0, 2.9, 0, 0xf4f5f5, "plester"); k.kotak(0.1, 3, 13, -4.5, 0, 0, 0xeceae4, "plester"); k.kotak(0.1, 3, 13, 4.5, 0, 0, 0xeceae4, "plester"); k.kotak(9, 3, 0.1, 0, 0, -6.5, 0xeceae4, "plester"); for (const x of [-2.9, -0.2, 2.6]) for (let z = -5; z <= 5; z += 2.5) k.kotak(0.34, 0.03, 1.9, x, 2.88, z, [2.6, 2.7, 2.8], "lampu"); for (const [x, c] of [[-4.43, 0x1d8a4a], [4.43, 0x1d8a4a]]) { k.kotak(0.04, 0.12, 13, x, 2.62, 0, c); k.kotak(0.04, 0.12, 13, x, 2.48, 0, 0xd6336c); }
  // rak dingin bertingkat
  const nasi = (x: number, y: number, z: number, i: number) => { const g = new THREE.CylinderGeometry(0.052, 0.056, 0.055, 3); g.rotateX(Math.PI / 2); g.rotateZ(0); g.rotateY(Math.PI / 2); k.tambah(g, "kilap", x, y + 0.035, z, 0x1d2a22); k.kotak(0.003, 0.04, 0.045, x + 0.03, y + 0.012, z, [0xf2c230, 0xe4572e, 0x3a86c8, 0x7cb342, 0xffffff][i % 5]); };
  for (const [z0, z1, jenis] of [[-2, 1.6, 0], [1.7, 4.6, 1]] as [number, number, number][]) { const zc = (z0 + z1) / 2, D = z1 - z0; k.kotak(0.95, 0.34, D, -3.95, 0, zc, 0xd9dcde, "kilap"); k.kotak(0.08, 2.1, D, -4.4, 0.34, zc, 0xf4f6f7); k.kotak(0.9, 0.16, D, -3.98, 2.15, zc, 0xe9ecee, "kilap"); k.kotak(0.05, 0.03, D - 0.1, -3.56, 2.13, zc, [3, 3.1, 3.2], "lampu"); k.bidang(D * 0.8, 0.2, -3.525, 2.25, zc, papanMat(jenis ? "お弁当・サンドイッチ" : "おにぎり", { w: 1024, h: 110, bg: "#1d8a4a", fg: "#fff" }), { ry: Math.PI / 2 }); for (const z of [z0, z1]) k.kotak(0.9, 2.1, 0.03, -3.97, 0.2, z, 0xe3e6e8, "kilap");
    for (let b = 0; b < 4; b++) { const y = 0.42 + b * 0.43, dp = 0.78 - b * 0.1, xf = -4.36 + dp; k.kotak(dp, 0.025, D - 0.06, -4.36 + dp / 2, y, zc, 0xf3f5f6, "kilap"); k.kotak(0.01, 0.045, D - 0.06, xf + 0.004, y - 0.012, zc, 0xffffff); for (let z = z0 + 0.14, i = 0; z < z1 - 0.1; z += jenis ? 0.235 : 0.125, i++) { if (i % 3 === 1) k.bidang(0.09, 0.04, xf + 0.012, y + 0.01, z, papanMat(["128円", "138円", "150円", "498円", "550円"][(jenis ? 3 : 0) + (i % (jenis ? 2 : 3))], { w: 128, h: 56, bg: "#fffbe6", fg: "#c81e1e", huruf: "'Noto Sans JP'" }), { ry: Math.PI / 2 }); for (let d = 0; d < 3; d++) { const x = xf - 0.07 - d * (jenis ? 0.2 : 0.09); if (x < -4.3) break; if (!jenis) nasi(x, y + 0.025, z, i + b); else if (d < 2) { k.kotak(0.17, 0.045, 0.21, x - 0.02, y + 0.025, z, 0x17181a, "kilap", { r: 0.008 }); k.kotak(0.15, 0.012, 0.09, x - 0.02, y + 0.062, z - 0.045, 0xf7f5ee); k.kotak(0.07, 0.022, 0.07, x + 0.015, y + 0.062, z + 0.05, [0xb5652b, 0xd98a3a, 0xa33c2a][i % 3]); k.kotak(0.06, 0.02, 0.06, x - 0.06, y + 0.062, z + 0.05, [0x6fa53c, 0xf2c94c, 0xe8604c][(i + b) % 3]); } } } } }
  // rak tengah (lorong)
  for (const x of [-1.25, 1.35]) { for (const z of [-3.9, 3.4]) k.kotak(0.92, 1.5, 0.05, x, 0, z, 0xe9ebec, "kilap"); k.kotak(0.06, 1.5, 7.3, x, 0, -0.25, 0xe3e6e8); k.kotak(0.9, 0.12, 7.3, x, 0, -0.25, 0xcfd3d6, "kilap"); for (let b = 0; b < 4; b++) { const y = 0.12 + b * 0.36; k.kotak(0.86, 0.02, 7.25, x, y, -0.25, 0xf4f5f5, "kilap"); for (const s of [-1, 1]) { k.kotak(0.008, 0.04, 7.25, x + s * 0.434, y - 0.008, -0.25, [0xfff3b0, 0xffffff][b % 2]); let z = -3.8, i = Math.floor(R() * 32); while (z < 3.3) { const t = Math.floor(R() * 3), w = t === 0 ? 0.13 + R() * 0.07 : 0.075, h = t === 0 ? 0.16 + R() * 0.12 : t === 1 ? 0.24 : 0.13, n = 2 + Math.floor(R() * 3); i = (i + 1 + Math.floor(R() * 5)) % 32; for (let j = 0; j < n && z < 3.3; j++) { barang(k, t === 0 ? "kotak" : t === 1 ? "botol" : "kaleng", t === 0 ? 0.11 : w, h, w * 0.94, x + s * 0.34, y + 0.02, z, i, t === 0 ? (s * Math.PI) / 2 * 0 : 0); z += w + 0.008; } } } } k.bidang(0.8, 0.3, x, 2.15, 3.3, papanMat(x < 0 ? "お菓子" : "カップ麺", { w: 512, h: 192, bg: "#1d8a4a", fg: "#fff" })); k.bidang(0.8, 0.3, x, 2.15, 3.29, papanMat(x < 0 ? "お菓子" : "カップ麺", { w: 512, h: 192, bg: "#1d8a4a", fg: "#fff" }), { ry: Math.PI }); k.batang([x, 2.3, 3.3], [x, 2.9, 3.3], 0.006); }
  // lemari minuman di belakang
  for (let i = 0; i < 6; i++) { const x = -2.9 + i * 0.95; k.kotak(0.9, 2.2, 0.06, x, 0.1, -6.35, 0xf2f6f8); k.kotak(0.03, 2.1, 0.03, x - 0.42, 0.2, -5.72, [2.6, 2.8, 3], "lampu"); for (let b = 0; b < 5; b++) { k.kotak(0.88, 0.015, 0.5, x, 0.25 + b * 0.41, -6.05, 0xdfe4e7); for (let j = 0; j < 9; j++) barang(k, b % 2 ? "kaleng" : "botol", 0.075, b % 2 ? 0.13 : 0.27, 0.07, x - 0.38 + j * 0.094, 0.265 + b * 0.41, -5.87, (i * 5 + b * 3 + (j >> 1)) % 32); } k.kotak(0.9, 2.2, 0.02, x, 0.12, -5.68, 0xffffff, MAT.kaca); k.kotak(0.04, 2.25, 0.05, x - 0.47, 0.1, -5.68, 0x8b9196, "logam"); k.kotak(0.02, 0.5, 0.04, x + 0.36, 1, -5.64, 0x6a7075, "logam"); } k.kotak(6, 0.45, 0.8, -0.5, 2.35, -6.1, 0x1b6fb8); k.bidang(3, 0.34, -0.5, 2.58, -5.69, papanMat("ドリンク DRINK", { w: 1024, h: 120, bg: "#1b6fb8", fg: "#fff" }));
  // kasir
  k.kotak(0.8, 0.95, 4.2, 3.4, 0, 1.2, 0xf0efe9, "kilap", { r: 0.02 }); k.kotak(0.82, 0.16, 4.2, 3.4, 0.5, 1.2, 0x1d8a4a); k.kotak(0.36, 0.3, 0.4, 3.45, 0.95, 0.4, 0x2c3034, "kilap", { r: 0.03 }); k.kotak(0.7, 0.5, 0.6, 3.45, 0.95, 2.4, 0xffffff, MAT.kaca); for (let i = 0; i < 6; i++) k.bola(0.05, 3.3 + (i % 2) * 0.22, 1.02, 2.2 + (i >> 1) * 0.2, 0xc98a3c, "kilap", [1.3, 0.7, 0.9], 10); k.kotak(0.3, 1.5, 4.4, 4.3, 1, 1.2, 0xe4e2db); for (let b = 0; b < 3; b++) for (let i = 0; i < 26; i++) barang(k, "kotak", 0.1, 0.18, 0.09, 4.12, 1.05 + b * 0.42, -0.85 + i * 0.16, (i * 3 + b) % 32);
  for (let i = 0; i < 4; i++) k.bidang(0.6, 0.84, -4.44 * 0 + 4.44, 1.7, -5.4 + i * 0.75, reklame(i, 0.8), { ry: -Math.PI / 2 });
  // muka kaca dengan malam/siang di luar
  k.bidang(9, 3, 0, 1.5, 6.5, papanMat("", { w: 512, h: 170, lampu: 0.9, gambar: (g, w, h) => { g.fillStyle = "#b7c9d6"; g.fillRect(0, 0, w, h); const Q = acak(9); for (let i = 0; i < 20; i++) { g.fillStyle = `hsl(${Q() * 50 + 10},20%,${50 + Q() * 25}%)`; const a = 30 + Q() * 80; g.fillRect(i * 27, h - a - 24, 26, a); } g.fillStyle = "#6b6e70"; g.fillRect(0, h - 26, w, 26); } }), { ry: Math.PI }); for (let x = -4.5; x <= 4.5; x += 1.5) k.kotak(0.06, 3, 0.08, x, 0, 6.42, 0x9aa0a4, "logam");
  const d = lt.jadi({ bayang: false }); L.scene.add(k.jadi(), d); L.cermin.push(d); return L;
};

/** Kedai ramen: tokoh duduk di (0,0,0) menghadap +z ke meja panjang dan dapur. */
const bangunRamen = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xffe0bc, kuat: 2.2, arah: [0.4, 1, 0.75], hemi: [0xb08a68, 0x6a3e26, 0.95], env: [0x6a4a30, 0x9a6438, 0x3a2012], envK: 0.6, lampu: [{ p: [3, 11, 7], s: [12, 1, 2], c: 0xffc88a, i: 8 }], gaya: { ekspos: 1.1, hangat: -0.05, bloom: 0.6, cermin: 0 }, titik: [[-0.9, 1.75, 0.75, 0xffcc96, 3, 4], [0.9, 1.75, 0.75, 0xffcc96, 3, 4], [0, 2, 2.4, 0xfff0d8, 5, 5], [-1.5, 2, -2.2, 0xff7a3a, 5, 5]] }), k = new Kit();
  k.kotak(7, 0.1, 9, 0, -0.1, 0, 0x6b5a4c, "ubin"); k.kotak(7, 0.1, 9, 0, 2.7, 0, 0x4a3020, "kayu"); k.kotak(7, 2.7, 0.1, 0, 0, 3.6, 0xd8cdb8, "ubin"); k.kotak(0.1, 2.7, 9, 3.4, 0, 0, 0xb9966a, "kayu"); k.kotak(0.1, 2.7, 9, -3.4, 0, 0, 0xb9966a, "kayu"); k.kotak(7, 2.7, 0.1, 0, 0, -4, 0xc9a578, "kayu");
  k.kotak(5.6, 0.06, 0.52, 0, 0.94, 0.66, 0xb57a46, "kayu", { r: 0.015 }); k.kotak(5.6, 0.94, 0.1, 0, 0, 0.86, 0x5e3a22, "kayu"); k.kotak(5.6, 0.22, 0.28, 0, 0.94, 1.06, 0x7a4a2a, "kayu", { r: 0.01 }); for (let i = -3; i <= 3; i++) if (i) { k.tabung(0.17, 0.17, 0.06, i * 0.8, 0.6, -0.02, 0x9a2a20, "kilap", { seg: 20 }); k.tabung(0.03, 0.03, 0.6, i * 0.8, 0, -0.02, 0x8b8f92, "logam"); } k.tabung(0.18, 0.18, 0.06, 0, 0.6, -0.02, 0x9a2a20, "kilap", { seg: 24 }); k.tabung(0.03, 0.03, 0.6, 0, 0, -0.02, 0x8b8f92, "logam"); k.tabung(0.2, 0.2, 0.02, 0, 0, -0.02, 0x8b8f92, "logam");
  for (const x of [-1.25, 0.62, 2.1]) { k.tabung(0.045, 0.045, 0.13, x, 1.0, 0.8, 0x7a1f18, "kilap"); for (let i = 0; i < 7; i++) k.batang([x + Math.cos(i) * 0.02, 1.08, 0.8 + Math.sin(i) * 0.02], [x + Math.cos(i) * 0.035, 1.23, 0.8 + Math.sin(i) * 0.035], 0.0035, 0xd9b98a); k.tabung(0.03, 0.022, 0.13, x + 0.14, 1.0, 0.82, 0x2a1510, "kilap"); k.tabung(0.026, 0.02, 0.1, x + 0.22, 1.0, 0.82, 0xc8321f, "kilap"); k.kotak(0.1, 0.09, 0.1, x + 0.34, 1.0, 0.82, 0xf4f0e8, "doff", { r: 0.01 }); }
  // dapur
  k.kotak(5.6, 0.9, 0.7, 0, 0, 3.1, 0xb9bec2, "logam"); for (const x of [-1.4, 0.2, 1.5]) { k.tabung(0.24, 0.24, 0.42, x, 0.9, 3.05, 0xa9aeb2, "logam", { seg: 26 }); k.tambah(new THREE.TorusGeometry(0.24, 0.012, 8, 30), "logam", x, 1.32, 3.05, 0xc9ced2, { rx: Math.PI / 2 }); k.tabung(0.22, 0.22, 0.01, x, 1.27, 3.05, 0xa8672c, "kilap"); } k.kotak(5.6, 0.05, 0.35, 0, 1.75, 3.35, 0x7a4a2a, "kayu"); for (let i = 0; i < 16; i++) k.tabung(0.04, 0.085, 0.07 + (i % 3) * 0.04, -2.5 + i * 0.33, 1.8, 3.35, [0x8e1f1a, 0xf0ece2, 0x24405f][i % 3], "kilap"); k.kotak(5.6, 0.35, 0.8, 0, 2.3, 3.1, 0x9ca2a6, "logam");
  const menu = ["醤油ラーメン 850円", "味噌ラーメン 900円", "塩ラーメン 850円", "餃子 400円", "替え玉 150円", "チャーハン 700円", "生ビール 550円"]; menu.forEach((m, i) => k.bidang(0.24, 0.86, -3.34, 1.75, -2.2 + i * 0.42, papanMat(m.replace(" ", ""), { w: 128, h: 458, bg: "#f6ecd2", fg: i % 3 ? "#2a1a10" : "#b3201a", tegak: true }), { ry: Math.PI / 2 })); menu.forEach((m, i) => k.bidang(0.24, 0.8, -1.9 + i * 0.63, 1.85, -3.93, papanMat(m.replace(" ", ""), { w: 128, h: 426, bg: "#f6ecd2", fg: i % 2 ? "#2a1a10" : "#b3201a", tegak: true })));
  for (let i = -2; i <= 2; i++) { const x = i * 1.15; k.bola(0.17, x, 2.12, -0.9, [1.9, 0.5, 0.22], "lampu", [1, 1.3, 1], 20); for (const y of [1.9, 2.33]) k.tabung(0.085, 0.085, 0.03, x, y, -0.9, 0x1a120e, "doff"); k.batang([x, 2.36, -0.9], [x, 2.7, -0.9], 0.006); } for (const x of [-0.9, 0.9]) { k.batang([x, 1.95, 0.75], [x, 2.7, 0.75], 0.006); k.tambah(new THREE.CylinderGeometry(0.05, 0.17, 0.13, 24, 1, true), "kilap", x, 1.92, 0.75, 0x1d1a18); k.bola(0.04, x, 1.87, 0.75, [5, 3.4, 1.8], "lampu"); }
  for (const [x, z] of [[-1.9, -2.4], [1.5, -2.5]]) { k.kotak(1.1, 0.05, 0.7, x, 0.72, z, 0xa06a3c, "kayu"); k.kotak(0.08, 0.72, 0.08, x, 0, z, 0x3a2418, "kayu"); for (const s of [-1, 1]) { k.kotak(0.36, 0.05, 0.36, x + s * 0.3, 0.44, z + 0.62, 0x7a4a2a, "kayu"); k.kotak(0.05, 0.44, 0.05, x + s * 0.3, 0, z + 0.62, 0x3a2418); } k.tabung(0.05, 0.11, 0.08, x - 0.2, 0.77, z, 0x8e1f1a, "kilap"); k.tabung(0.03, 0.036, 0.12, x + 0.2, 0.77, z + 0.1, 0xd9e6ea, "kilap"); } for (let i = 0; i < 5; i++) k.kotak(0.32, 0.55, 0.015, 2.0 + i * 0.01 * 0 + (i - 2) * 0.33, 1.75, -3.85, 0x9a2018, "kain"); k.bidang(1.6, 0.45, 2.0, 2.02, -3.83, papanMat("営業中", { bg: "#9a2018", fg: "#fff" }));
  L.scene.add(k.jadi()); const uap = [-1.4, 0.2, 1.5].map((x) => { const a = awanUap(7, 0.17, 0xffe9d0, 0.14); a.position.set(x, 1.35, 3.0); L.scene.add(a); return a; }); L.gerak = (t) => { uap.forEach((u, i) => u.userData.gerak(t + i * 1.7)); const koki = figuran[5]; L.scene.add(koki.akar); koki.mulai().di(-0.95 + Math.sin(t * 0.3) * 0.15, 2.35, Math.PI * 0.96).berdiri(t).badan(0.22); koki.tangan("R", [-0.16, 1.04, 0.38 + Math.sin(t * 3.2) * 0.05], { jari: [0.3, -0.5, 0.8], telapak: [0.6, -0.6, 0], gaya: "pegang" }).tangan("L", [0.18, 1.02, 0.36], { jari: [-0.3, -0.4, 0.8], telapak: [-0.5, -0.7, 0], gaya: "pegang" }).kepala(0.25); koki.selesai(t); const tamu = figuran[1]; L.scene.add(tamu.akar); tamu.mulai().di(1.62, -0.02, 0).duduk(0.66, t, { maju: 0.3 }).badan(0.1); tamu.tangan("R", [-0.12, 1.08 + Math.max(0, Math.sin(t * 1.4)) * 0.16, 0.36], { jari: [0.5, 0, 0.8], telapak: [0.4, -0.8, 0], gaya: "jepit" }).tangan("L", [0.15, 1.04, 0.42], { jari: [-0.4, 0, 0.9], telapak: [-0.8, 0, 0], gaya: "pegang" }).kepala(0.3); tamu.selesai(t); }; return L;
};

const rambuStasiun = (jp: string, en: string, kode: string, warna: string, lampu = 0.95) => papanMat("", { w: 1024, h: 256, lampu, gambar: (g, w, h) => { g.fillStyle = "#15171b"; g.fillRect(0, 0, w, h); g.fillStyle = warna; g.beginPath(); g.arc(120, h / 2, 82, 0, 7); g.fill(); g.fillStyle = "#fff"; g.font = "800 84px 'Plus Jakarta Sans'"; g.textAlign = "center"; g.fillText(kode, 120, h / 2 + 30); g.textAlign = "left"; g.font = `96px ${HURUF_JP}`; g.fillText(jp, 240, 128); g.font = "800 50px 'Plus Jakarta Sans'"; g.fillStyle = "#cfd6dd"; g.fillText(en, 244, 204); } });
/** Aula stasiun: gerbang tiket di z=0, tokoh datang dari z negatif. */
const bangunStasiun = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xf4f8ff, kuat: 1.6, arah: [0.3, 1, -0.45], hemi: [0xe6eef8, 0x9a9a98, 1.45], env: [0xf0f6ff, 0xc4ccd4, 0x7c8086], envK: 0.7, lampu: [{ p: [-4, 12, 0], s: [1, 1, 24], c: 0xffffff, i: 8 }, { p: [4, 12, 0], s: [1, 1, 24], c: 0xffffff, i: 8 }], gaya: { ekspos: 0.88, hangat: -0.12, cermin: 0.9, bloom: 0.4, kontras: 0.34 }, bayang: 8 }), k = new Kit(), lt = new Kit();
  lt.kotak(14, 0.1, 34, 0, -0.1, 0, 0xd2d4d4, "ubin"); for (let z = -16; z < 16; z += 0.301) for (const x of [1.25]) if (Math.abs(z) > 1) lt.kotak(0.3, 0.008, 0.29, x, 0, z, 0xe3b21c, "ubin"); k.kotak(14, 0.1, 34, 0, 3.6, 0, 0xe9edf0, "plester"); for (const x of [-4, 0, 4]) k.kotak(0.18, 0.03, 32, x, 3.58, 0, [2.8, 2.9, 3], "lampu"); for (let z = -16; z <= 16; z += 2) k.kotak(14, 0.07, 0.12, 0, 3.55, z, 0xb9c0c6, "logam"); for (const s of [-1, 1]) { k.kotak(0.1, 3.6, 34, s * 7, 0, 0, 0xdadfe2, "ubin"); k.kotak(0.04, 0.3, 34, s * 6.94, 1.1, 0, 0x2f9e5a); for (const z of [-11, -5.5, 5.5, 11]) { k.kotak(0.7, 3.6, 0.7, s * 3.9, 0, z, 0xe7eaec, "ubin", {}); k.bidang(0.56, 0.8, s * 3.9, 1.75, z - 0.36, reklame(Math.abs(z * 2 + s) % 8, 0.85), { ry: Math.PI }); k.bidang(0.56, 0.8, s * 3.9, 1.75, z + 0.36, reklame(Math.abs(z * 3 + s) % 8, 0.85)); } }
  // gerbang
  const daun: THREE.Group[] = []; for (let i = -3; i <= 3; i++) { const x = i * 0.95 - 0.475; k.kotak(0.24, 0.98, 1.7, x, 0, 0, 0xcfd4d8, "logam", { r: 0.04 }); k.kotak(0.245, 0.05, 1.5, x, 0.94, 0, 0x2b3036, "kilap", { r: 0.02 }); k.kotak(0.17, 0.02, 0.2, x, 0.985, -0.6, [0.15, 0.75, 1.7], "lampu", { r: 0.008 }); k.kotak(0.15, 0.14, 0.01, x, 0.72, -0.855, i % 3 === 0 ? [1.8, 0.2, 0.15] : [0.15, 1.7, 0.6], "lampu"); if (i < 3) { const g = new THREE.Group(); for (const s of [-1, 1]) { const kk = new Kit(); kk.kotak(0.3, 0.34, 0.025, s * -0.15, 0, 0, 0xe06a2a, "kilap", { r: 0.02 }); const d = kk.jadi(); d.position.set(x + 0.475 + s * 0.355, 0.5, 0.3); d.userData.s = s; g.add(d); } daun.push(g); L.scene.add(g); } } L.scene.userData.daun = daun;
  k.kotak(7.4, 0.62, 0.16, 0, 2.55, 0, 0x15171b); k.bidang(3.1, 0.58, -1.7, 2.86, -0.09, rambuStasiun("渋谷方面", "for Shibuya", "G", "#f39800"), { ry: Math.PI }); k.bidang(3.1, 0.58, 1.75, 2.86, -0.09, rambuStasiun("新宿方面", "for Shinjuku", "M", "#e60012"), { ry: Math.PI }); k.bidang(3.1, 0.58, -1.7, 2.86, 0.09, rambuStasiun("出口", "Exit", "↑", "#0a8f4d")); k.bidang(3.1, 0.58, 1.75, 2.86, 0.09, rambuStasiun("きっぷ", "Tickets", "¥", "#1b6fb8")); for (const x of [-3.5, 3.5]) k.batang([x, 3.17, 0], [x, 3.6, 0], 0.03, 0x555a5e, "logam");
  // peta jalur di dinding kanan (x=+6.9 menghadap -x)
  const peta = papanMat("", { w: 1400, h: 800, lampu: 1.0, gambar: (g, w, h) => { g.fillStyle = "#f8f9fa"; g.fillRect(0, 0, w, h); g.fillStyle = "#1b3f7a"; g.fillRect(0, 0, w, 92); g.fillStyle = "#fff"; g.font = `56px ${HURUF_JP}`; g.fillText("路線図  Peta Jalur", 40, 66); const jalur: [string, [number, number][]][] = [["#f39800", [[80, 640], [330, 640], [470, 500], [800, 500], [930, 370], [1310, 370]]], ["#e60012", [[120, 200], [360, 200], [560, 400], [560, 700], [1180, 700]]], ["#009bbf", [[980, 140], [980, 420], [760, 640], [760, 760]]], ["#00a650", [[300, 140], [300, 430], [470, 600], [900, 600], [1060, 440], [1060, 250], [880, 160], [420, 160], [300, 280]]], ["#8f76d6", [[180, 740], [180, 420], [420, 300], [1240, 300], [1320, 200]]]]; for (const [c, p] of jalur) { g.strokeStyle = c; g.lineWidth = 17; g.lineJoin = "round"; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); p.forEach(([x, y]) => { g.fillStyle = "#fff"; g.strokeStyle = "#222"; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); g.stroke(); }); } g.fillStyle = "#111"; g.font = `34px ${HURUF_JP}`; for (const [t, x, y] of [["渋谷", 345, 690], ["新宿", 250, 385], ["秋葉原", 1085, 430], ["上野", 1080, 240], ["東京", 920, 560], ["品川", 590, 750], ["池袋", 430, 140], ["浅草", 1250, 345]] as [string, number, number][]) g.fillText(t, x, y); } });
  k.kotak(0.1, 1.9, 3.3, 6.9, 0.75, -7.5, 0x2b3036, "logam"); k.bidang(3.15, 1.8, 6.84, 1.7, -7.5, peta, { ry: -Math.PI / 2 }); for (let i = 0; i < 4; i++) { const z = -12.4 - i * 1.05 + 9 * 0; k.kotak(0.5, 1.95, 0.95, -6.7, 0, z + 5, 0xe8ecee, "kilap", { r: 0.02 }); k.bidang(0.62, 0.42, -6.44, 1.38, z + 5, papanMat("きっぷ", { w: 512, h: 346, bg: "#1b6fb8", fg: "#fff", sub: "TICKET", lampu: 1.1 }), { ry: Math.PI / 2 }); k.kotak(0.02, 0.1, 0.3, -6.44, 0.85, z + 5, 0x22262a); } k.kotak(0.3, 0.5, 4.4, -6.8, 2.1, -9, 0x1b6fb8); k.bidang(4, 0.4, -6.64, 2.35, -9, papanMat("きっぷうりば  Tickets", { w: 1024, h: 102, bg: "#1b6fb8", fg: "#fff", lampu: 0.9 }), { ry: Math.PI / 2 }); k.kotak(14, 3.6, 0.1, 0, 0, 17, 0xcfd5d9, "ubin"); k.kotak(14, 3.6, 0.1, 0, 0, -17, 0xcfd5d9, "ubin"); for (const x of [-4, 0, 4]) { k.bidang(1.6, 2.1, x, 1.7, 16.9, reklame(x + 5, 0.9), { ry: Math.PI }); k.bidang(1.6, 2.1, x, 1.7, -16.9, reklame(x + 6, 0.9)); }
  const d = lt.jadi({ bayang: false }); L.scene.add(k.jadi(), d); L.cermin.push(d); const li: Lintas[] = [{ i: 0, x: -1.9, z: 3, arah: 1, v: 1.35 }, { i: 1, x: -0.95, z: 14, arah: -1, v: 1.2 }, { i: 2, x: 1.9, z: 20, arah: 1, v: 1.3 }, { i: 4, x: -2.85, z: 25, arah: -1, v: 1.25 }, { i: 6, x: 2.6, z: 9, arah: -1, v: 1.4 }, { i: 7, x: -1.9, z: 21, arah: 1, v: 1.3 }]; L.gerak = (t) => jalankan(L.scene, li, t, 30); return L;
};

/** Peron; kereta di sisi x<-1.2. */
const bangunPeron = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xfff2da, kuat: 2.6, arah: [0.75, 1, 0.5], hemi: [0xcfe0f2, 0x8a8a88, 1.35], env: [0xcfe2f6, 0xd8dadb, 0x77777a], envK: 0.75, lampu: [{ p: [3, 12, 0], s: [1, 1, 24], c: 0xffffff, i: 6 }], gaya: { ekspos: 0.9, hangat: 0.05, cermin: 0.45, kontras: 0.34 }, bayang: 9, latar: 0xbfd0dc }), k = new Kit(), lt = new Kit(); L.scene.fog = new THREE.Fog(0xbfd0dc, 18, 90);
  lt.kotak(6, 1.1, 60, 1.8, -1.1, 0, 0xb9bbba, "trotoar"); lt.kotak(0.32, 0.01, 60, -0.35, 0, 0, 0xe3b21c, "trotoar"); lt.kotak(0.14, 0.012, 60, -1.1, 0, 0, 0xf2f2ee); k.kotak(5, 0.1, 60, -3.7, -1.25, 0, 0x6a655e, "aspal"); k.kotak(6.2, 0.12, 60, 1.6, 3.5, 0, 0xd4dade, "logam"); k.kotak(0.16, 0.03, 58, 0.4, 3.46, 0, [2.4, 2.5, 2.6], "lampu"); for (let z = -27; z <= 27; z += 6) { k.kotak(0.3, 3.5, 0.3, 2.6, 0, z, 0x4f6e62, "kilap"); k.batang([2.6, 3, z], [-0.6, 3.5, z], 0.05, 0x4f6e62, "kilap"); } k.kotak(0.1, 2.6, 60, 4.75, 0, 0, 0xdadfe2, "ubin"); for (let z = -25; z < 26; z += 4) k.bidang(1.5, 1.05, 4.68, 1.6, z, reklame(Math.abs(z) % 8, 0.9), { ry: -Math.PI / 2 }); for (const z of [-4.5, 9]) { k.kotak(0.42, 0.06, 1.9, 3.9, 0.42, z, 0x3a78a8, "kilap", { r: 0.02 }); k.kotak(0.05, 0.42, 1.9, 4.12, 0.48, z, 0x3a78a8, "kilap", { r: 0.02 }); }
  const papan = (z: number, jp: string, en: string, kode: string, w: string) => { k.kotak(2.5, 0.64, 0.12, 0.9, 2.55, z, 0x15171b); k.bidang(2.44, 0.6, 0.9, 2.87, z + 0.065, rambuStasiun(jp, en, kode, w)); k.bidang(2.44, 0.6, 0.9, 2.87, z - 0.065, rambuStasiun(jp, en, kode, w), { ry: Math.PI }); for (const x of [-0.1, 1.9]) k.batang([x, 3.19, z], [x, 3.5, z], 0.02, 0x555a5e, "logam"); }; papan(-3.4, "渋谷", "Shibuya", "G01", "#f39800"); papan(6, "新宿", "Shinjuku", "M08", "#e60012"); k.di(4.0, 0, 3, -Math.PI / 2, () => mesinMinuman(k, 0xe8ecee, false));
  const R = acak(3); for (let i = 0; i < 16; i++) k.kotak(9, 8 + R() * 22, 8, -18 - (i % 2) * 11, -2, -60 + i * 8, 0xffffff, FASAD[i % 8]); k.kotak(0.1, 2.2, 60, -6.6, -1.2, 0, 0xa5a29a, "beton");
  const ker = new THREE.Group(), q = new Kit(); for (let g = -1; g <= 1; g++) { const z0 = g * 15; q.kotak(0.06, 0.95, 14.7, -1.28, -0.02 - 0.1, z0, 0xdfe3e6, "logam"); q.kotak(2.7, 0.25, 14.7, -2.65, 2.5, z0, 0xc9ced2, "logam", { r: 0.1 }); q.kotak(0.065, 0.14, 14.7, -1.275, 0.55, z0, 0xf39800, "kilap"); q.kotak(0.065, 0.1, 14.7, -1.275, 2.36, z0, 0xf39800, "kilap"); q.kotak(0.06, 2.6, 14.7, -3.98, -0.1, z0, 0xdfe3e6, "logam"); q.kotak(2.7, 0.1, 14.7, -2.63, -0.12, z0, 0x8a8f94); q.kotak(0.3, 0.02, 14, -2.6, 2.46, z0, [2.6, 2.6, 2.5], "lampu"); q.kotak(0.5, 0.45, 14, -3.65, 0, z0, 0x2f7a5c, "kain", { r: 0.05 }); q.kotak(0.12, 0.5, 14, -3.88, 0.45, z0, 0x2f7a5c, "kain", { r: 0.04 }); for (let d = -2; d <= 2; d++) { const zc = z0 + d * 3.1; q.kotak(0.06, 1.6, 0.9, -1.28, 0.8, zc + 1.55, 0xdfe3e6, "logam"); if (d < 2) { /* jendela di antara pintu */ } for (const s of [-1, 1]) q.kotak(0.03, 1.95, 0.66, -1.33, 0, zc + s * (g === 0 && d === 0 ? 1.0 : 0.33), 0xcfd4d8, "logam"); for (const s of [-1, 1]) q.kotak(0.035, 0.8, 0.42, -1.325, 0.95, zc + s * (g === 0 && d === 0 ? 1.0 : 0.33), 0x26333c, "kilap"); q.kotak(0.05, 0.9, 0.75, -1.262, 1.0, zc + 1.55, 0x1f2b33, "kilap", { r: 0.02 }); } } ker.add(q.jadi()); L.scene.add(ker); L.scene.userData.kereta = ker;
  for (const x of [-3.5, -2.1]) k.kotak(0.08, 0.14, 60, x, -1.15, 0, 0x9a8f86, "logam"); const d = lt.jadi({ bayang: false }); L.scene.add(k.jadi(), d); L.cermin.push(d); return L;
};

/** Dalam gerbong, memanjang z. */
const bangunGerbong = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xfff0d2, kuat: 2.4, arah: [1, 0.75, 0.25], hemi: [0xeef4fa, 0xa09a94, 1.35], env: [0xf4f8fc, 0xcdd6dc, 0x85827e], envK: 0.65, lampu: [{ p: [0, 12, 0], s: [1, 1, 24], c: 0xffffff, i: 7 }], gaya: { ekspos: 0.88, hangat: 0.08, bloom: 0.45, kontras: 0.34 }, bayang: 5, latar: 0xbfd0dc }), k = new Kit(), R = acak(2);
  k.kotak(2.8, 0.1, 16, 0, -0.1, 0, 0x8d8a86, "ubin"); k.kotak(2.8, 0.08, 16, 0, 2.28, 0, 0xf1f2f2, "plester"); for (const x of [-0.5, 0.5]) k.kotak(0.16, 0.02, 15, x, 2.26, 0, [2.6, 2.6, 2.5], "lampu");
  for (const s of [-1, 1]) { k.kotak(0.06, 0.85, 16, s * 1.4, 0, 0, 0xe4e4e0, "kilap"); k.kotak(0.06, 0.42, 16, s * 1.4, 1.86, 0, 0xe4e4e0, "kilap"); for (const zc of [-6, -2, 2, 6]) { const pintu = zc === 2; void pintu; k.kotak(0.06, 1.1, 0.42, s * 1.4, 0.8, zc - 1.75, 0xe4e4e0, "kilap"); k.kotak(0.06, 1.1, 0.18, s * 1.4, 0.8, zc + 1.75, 0xe4e4e0, "kilap"); k.kotak(0.05, 1.05, 0.05, s * 1.39, 0.82, zc, 0xc5c9cc, "logam"); k.kotak(0.02, 1.02, 3.2, s * 1.4, 0.85, zc, 0xffffff, MAT.kaca); k.kotak(0.46, 0.13, 2.9, s * 1.13, 0.36, zc, 0x2f7a5c, "kain", { r: 0.05, seg: 3 }); k.kotak(0.1, 0.48, 2.9, s * 1.32, 0.48, zc, 0x2f7a5c, "kain", { r: 0.04, seg: 3 }); k.kotak(0.4, 0.34, 2.8, s * 1.14, 0, zc, 0xbfc3c5, "logam"); for (const e of [-1.5, 1.5]) { k.batang([s * 0.9, 0.3, zc + e], [s * 0.9, 2.28, zc + e], 0.016, 0xd6dadd, "logam"); k.kotak(0.45, 0.6, 0.03, s * 1.15, 0.45, zc + e, 0xe9e9e6, "kilap", { r: 0.01 }); } }
    k.batang([s * 0.62, 1.98, -8], [s * 0.62, 1.98, 8], 0.014, 0xd6dadd, "logam"); for (let z = -7.6; z < 8; z += 0.42) { k.batang([s * 0.62, 1.98, z], [s * 0.62, 1.74, z], 0.009, 0x8a8a86, "kain"); k.tambah(new THREE.TorusGeometry(0.05, 0.009, 8, 18), "kilap", s * 0.62, 1.69, z, 0xf2f2ee, { ry: 0.3 }); } for (let z = -7; z < 8; z += 1.1) k.bidang(0.95, 0.3, s * 1.365, 2.07, z, reklame(Math.floor(R() * 8), 0.75), { ry: (-s * Math.PI) / 2 }); }
  for (let z = -6; z <= 6; z += 2.4) { k.bidang(0.5, 0.36, 0, 2.05, z, papanMat("夏の旅", { bg: "#3a86c8", fg: "#fff", lampu: 0.8 })); k.bidang(0.5, 0.36, 0, 2.05, z - 0.01, papanMat("新発売", { bg: "#e4572e", fg: "#fff", lampu: 0.8 }), { ry: Math.PI }); } for (const z of [-8, 8]) { k.kotak(2.8, 2.3, 0.06, 0, 0, z, 0xe4e4e0, "kilap"); k.kotak(0.75, 1.9, 0.08, 0, 0, z, 0xc5c9cc, "logam"); k.bidang(0.5, 0.9, 0, 1.35, z > 0 ? z - 0.05 : z + 0.05, "kilap", { ry: z > 0 ? Math.PI : 0 }, 0x33434c); }
  L.scene.add(k.jadi()); const [c, g] = kanvas(2048, 512), q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, "#8fc0ea"); q.addColorStop(0.7, "#e9eef0"); g.fillStyle = q; g.fillRect(0, 0, 2048, 512); for (let l = 0; l < 2; l++) for (let x = 0; x < 2048; x += 60 + l * 30) { const h = 120 + R() * (l ? 200 : 260); g.fillStyle = `hsl(${20 + R() * 190},${8 + R() * 18}%,${l ? 52 + R() * 20 : 72 + R() * 10}%)`; g.fillRect(x, 512 - h, 56 + l * 30, h); g.fillStyle = "rgba(40,55,70,.45)"; for (let y = 512 - h + 12; y < 500; y += 24) for (let xx = x + 7; xx < x + 48 + l * 30; xx += 15) g.fillRect(xx, y, 9, 13); } g.fillStyle = "#6d8a4c"; for (let x = 0; x < 2048; x += 40) { g.beginPath(); g.arc(x, 512, 26 + R() * 24, 0, 7); g.fill(); }
  const luar = [-1, 1].map((s) => { const t = jadiTekstur(c); t.repeat.set(1, 1); const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 12), new THREE.MeshBasicMaterial({ map: t })); (m.material as THREE.MeshBasicMaterial).color.setScalar(1.25); m.position.set(s * 9, 2.2, 0); m.rotation.y = (-s * Math.PI) / 2; L.scene.add(m); return { t, s }; });
  L.gerak = (t) => { luar.forEach((o) => (o.t.offset.x = -o.s * t * 0.19)); [[6, -1.02, 1.1], [3, -1.02, 2.4], [2, -1.02, -1.3], [9, 1.02, -2.7], [0, 1.02, 2.7], [5, 1.02, 1.6]].forEach(([i, x, z]) => { const o = figuran[i], s = Math.sign(x); L.scene.add(o.akar); o.mulai().di(x, z, -s * Math.PI / 2).duduk(0.44, t, { maju: 0.36, buka: 0.09 }); if (i % 3 === 0) { o.tangan("R", [-0.05, 0.84, 0.32], { jari: [0.3, 0.5, 0.7], telapak: [0.5, 0.3, -0.7], gaya: "pegang" }).kepala(0.42); } else o.kepala(0.1 + goyang(t * 0.2, i) * 0.1, goyang(t * 0.15, i + 3) * 0.4); o.selesai(t); }); const o = figuran[7]; L.scene.add(o.akar); o.mulai().di(0.42, -2.9, 0.5).berdiri(t).tangan("R", [-0.2, 1.72, 0.1], { jari: [0, 1, 0.1], telapak: [0, 0.1, 1], gaya: "kepal", siku: [-1, -0.3, 0.2] }).selesai(t); }; return L;
};

/** Figur koleksi generik (bukan tokoh berhak cipta). */
const figurin = (k: Kit, x: number, y: number, z: number, i: number, s: number, ry = 0, rinci = false) => { const R = acak(i * 13 + 2), h = R(), C = (a: number, b = 0.7, c = 0.5) => new THREE.Color().setHSL((h + a) % 1, b, c), S = rinci ? 22 : 8; k.di(x, y, z, ry, () => { k.tabung(0.05 * s, 0.05 * s, 0.01 * s, 0, 0, 0, 0x22242a, "kilap", { seg: S + 4 }); for (const q of [-1, 1]) { k.batang([q * 0.018 * s, 0.01 * s, q * 0.008 * s], [q * 0.014 * s, 0.1 * s, 0], 0.011 * s, 0xf2cdb2, "kilap", S); k.tabung(0.016 * s, 0.014 * s, 0.04 * s, q * 0.018 * s, 0.01 * s, q * 0.008 * s, C(0.5, 0.5, 0.25), "kilap", { seg: S }); } k.tabung(0.045 * s, 0.019 * s, 0.05 * s, 0, 0.09 * s, 0, C(0), "kilap", { seg: S + 4 }); k.tabung(0.02 * s, 0.026 * s, 0.055 * s, 0, 0.135 * s, 0, C(0.1, 0.4, 0.85), "kilap", { seg: S }); const a = R() * 0.08; k.batang([0.025 * s, 0.182 * s, 0], [0.065 * s, (0.17 + a) * s, 0.03 * s], 0.008 * s, 0xf2cdb2, "kilap", S); k.batang([-0.025 * s, 0.182 * s, 0], [-0.06 * s, 0.14 * s, 0.02 * s], 0.008 * s, 0xf2cdb2, "kilap", S); if (i % 2) k.batang([0.065 * s, (0.13 + a) * s, 0.05 * s], [0.07 * s, (0.33 + a) * s, 0.01 * s], 0.005 * s, 0xd9dde2, "logam", 5); k.bola(0.034 * s, 0, 0.228 * s, 0, 0xf7d6bd, "kilap", [0.95, 1.05, 0.95], S + 4); k.bola(0.039 * s, 0, 0.236 * s, -0.007 * s, C(0.33, 0.75, 0.45), "kilap", [1, 1.02, 0.98], S + 4); for (const q of [-1, 1]) { k.bola(0.0062 * s, q * 0.0125 * s, 0.226 * s, 0.0295 * s, C(0.6, 0.8, 0.22), "kilap", [0.8, 1.35, 0.5], S); k.batang([q * 0.032 * s, 0.24 * s, -0.01 * s], [q * 0.058 * s, 0.15 * s, -0.02 * s], 0.011 * s, C(0.33, 0.75, 0.45), "kilap", S); } for (let j = -2; j <= 2; j++) k.bola(0.012 * s, j * 0.012 * s, 0.25 * s, 0.027 * s, C(0.33, 0.75, 0.42), "kilap", [0.8, 1.5, 0.6], S); }); };
/** Toko figur: lemari pajang di x=-1.6 menghadap +x, gachapon di x=+1.6 menghadap -x. */
const bangunTokoFigur = (S: Studio): Lokasi => {
  const L = ruang(S, { sinar: 0xfff4ee, kuat: 1.5, arah: [0.3, 1, 0.45], hemi: [0xf4ecff, 0xa88ab0, 1.25], env: [0xffffff, 0xd8c8e8, 0x6a5a78], envK: 0.7, lampu: [{ p: [0, 12, 0], s: [3, 1, 22], c: 0xfff6ff, i: 7 }, { p: [-10, 3, 0], s: [1, 4, 16], c: 0xff7ac0, i: 3 }, { p: [10, 3, 0], s: [1, 4, 16], c: 0x6ac8ff, i: 3 }], gaya: { ekspos: 0.92, cermin: 0.8, bloom: 0.55, jenuh: 1.15 }, titik: [[-0.9, 1.9, 3, 0xff8ac8, 4, 5], [0.9, 1.9, -3, 0x6ac8ff, 4, 5]] }), k = new Kit(), lt = new Kit();
  lt.kotak(4.4, 0.1, 14, 0, -0.1, 0, 0xdcd4e2, "ubin"); k.kotak(4.4, 0.1, 14, 0, 2.7, 0, 0xf4f0f8, "plester"); for (const z of [-5, -2.5, 0, 2.5, 5]) k.kotak(1.6, 0.03, 0.16, 0, 2.67, z, [2.8, 2.7, 2.9], "lampu");
  for (let u = -4; u <= 4; u++) { const z = u * 1.4; k.kotak(0.5, 2.5, 0.05, -1.95, 0, z - 0.7, 0x2a2433, "kilap"); k.kotak(0.04, 2.5, 1.4, -2.18, 0, z, 0xe8e0f0, "doff"); k.kotak(0.5, 0.35, 1.4, -1.95, 0, z, 0x3a3048, "kilap"); for (let b = 0; b < 5; b++) { const y = 0.36 + b * 0.43; k.kotak(0.46, 0.012, 1.34, -1.95, y, z, 0xd8e6ee, "kilap"); k.kotak(0.02, 0.015, 1.34, -1.72, y + 0.405, z, [2.4, 2.2, 2.6], "lampu"); for (let i = 0; i < 7; i++) figurin(k, -1.86 - (i % 2) * 0.14, y + 0.012, z - 0.57 + i * 0.19, (u + 4) * 35 + b * 7 + i, 1.05 + (i % 3) * 0.12, Math.PI / 2 + ((i % 3) - 1) * 0.25); k.bidang(0.16, 0.06, -1.712, y + 0.03, z - 0.3, papanMat(["¥9.800", "¥12.800", "¥15.400"][(u + b + 9) % 3], { w: 192, h: 72, bg: "#ffe600", fg: "#c81e1e", huruf: "'Plus Jakarta Sans'" }), { ry: Math.PI / 2 }); } if (Math.abs(u) !== 0) k.kotak(0.012, 2.1, 1.34, -1.7, 0.36, z, 0xffffff, MAT.kaca); }
  for (let i = 0; i < 18; i++) for (let b = 0; b < 2; b++) { const z = -5.6 + i * 0.62, y = 0.12 + b * 0.92, c = [0xe5322d, 0x2b7fd6, 0xf2b705, 0x36a852, 0xe0479e, 0xf4f4f4][(i + b * 2) % 6]; k.kotak(0.42, 0.88, 0.58, 1.95, y, z, c, "kilap", { r: 0.03 }); k.kotak(0.02, 0.4, 0.48, 1.735, y + 0.42, z, 0xf8fbff, "doff"); const Q = acak(i * 9 + b); for (let j = 0; j < 20; j++) { const g = new THREE.SphereGeometry(0.036, 9, 7); k.tambah(g, "kilap", 1.71 - Q() * 0.01, y + 0.47 + Math.floor(j / 6) * 0.062, z - 0.19 + (j % 6) * 0.074 + (Math.floor(j / 6) % 2) * 0.03, [0xff6b6b, 0x4dabf7, 0xffd43b, 0x69db7c, 0xda77f2][Math.floor(Q() * 5)]); } k.kotak(0.01, 0.42, 0.5, 1.66, y + 0.41, z, 0xffffff, MAT.kaca); for (const e of [-0.26, 0.26]) k.kotak(0.1, 0.44, 0.03, 1.7, y + 0.4, z + e, c, "kilap"); k.tambah(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 22), "logam", 1.73, y + 0.24, z + 0.1, 0xe4e6e8, { rz: Math.PI / 2 }); if (!(i === 9 && b === 1)) k.kotak(0.045, 0.026, 0.13, 1.71, y + 0.227, z + 0.1, 0xc8ccd0, "logam", { r: 0.01 }); k.kotak(0.03, 0.17, 0.2, 1.735, y + 0.06, z - 0.13, 0x1c1c20, "doff"); k.bidang(0.2, 0.13, 1.733, y + 0.33, z - 0.13, papanMat("300円", { w: 192, h: 124, bg: "#fff", fg: "#e5322d" }), { ry: -Math.PI / 2 }); }
  k.kotak(0.1, 0.75, 11.4, 2.15, 1.96, 0, 0xe5322d, "kilap"); for (const z of [-3.4, 0.2, 3.8]) k.bidang(2.9, 0.6, 2.09, 2.33, z, papanMat("ガチャガチャ", { w: 1024, h: 212, bg: "#e5322d", fg: "#ffe600", lampu: 1.3 }), { ry: -Math.PI / 2 }); k.kotak(4.4, 2.7, 0.1, 0, 0, -6.6, 0x3a3048, "plester"); k.bidang(1.5, 1.9, -0.5, 1.45, -6.53, reklame(2, 1.2)); k.bidang(1.0, 1.4, 1.0, 1.4, -6.53, reklame(5, 1.2)); k.kotak(4.4, 2.7, 0.1, 0, 0, 6.6, 0x3a3048, "plester"); k.bidang(1.5, 1.9, 0.4, 1.45, 6.53, reklame(3, 1.2), { ry: Math.PI });
  const d = lt.jadi({ bayang: false }); L.scene.add(k.jadi(), d); L.cermin.push(d); const kn = new Kit(); kn.kotak(0.045, 0.026, 0.13, 0, -0.013, 0, 0xe8ecf0, "logam", { r: 0.01 }); const kenop = kn.jadi(); kenop.position.set(1.71, 0.12 + 0.92 + 0.24, -5.6 + 9 * 0.62 + 0.1); L.scene.add(kenop); L.scene.userData.kenop = kenop; L.gerak = (t) => { const o = figuran[8]; L.scene.add(o.akar); o.mulai().di(-0.75, -3.6, -Math.PI / 2 + 0.2).berdiri(t).tangan("R", [-0.15, 1.15 + goyang(t * 0.4) * 0.03, 0.34], { gaya: "tunjuk", jari: [0.1, 0.3, 1], telapak: [0.6, -0.7, 0] }).selesai(t); }; return L;
};

/** Taman kecil saat senja: bangku, lampu, mesin minuman. */
const bangunTaman = (S: Studio): Lokasi => {
  const scene = new THREE.Scene(), L = suasana(S, scene, "senja", 9), k = new Kit(), R = acak(44); L.gaya = { ...L.gaya, hangat: 0.15, ekspos: 0.86, jenuh: 0.96, fasad: 0.9, cermin: 0.3, basah: 0.3 };
  const lt = new Kit(); lt.kotak(60, 0.1, 60, 0, -0.1, 0, 0x8f897c, "trotoar"); k.kotak(46, 0.12, 9, 0, 0, -8, 0x6a7f48, "daun"); for (let i = 0; i < 900; i++) { const x = (R() - 0.5) * 24, z = -3.7 - R() * 8; k.kotak(0.012, 0.1 + R() * 0.12, 0.012, x, 0.1, z, [0x6f8f46, 0x86a552, 0x567a38][i % 3], "daun", { rz: (R() - 0.5) * 0.6 }); }
  for (let i = 0; i < 9; i++) k.kotak(1.9, 0.035, 0.05, 0, 0.43, -0.24 + i * 0.06, 0x9a6a42, "kayu", { r: 0.008 }); for (let i = 0; i < 4; i++) k.kotak(1.9, 0.07, 0.03, 0, 0.56 + i * 0.1, -0.3 - i * 0.02, 0x9a6a42, "kayu", { r: 0.008 }); for (const x of [-0.8, 0.8]) { k.kotak(0.06, 0.43, 0.5, x, 0, 0, 0x26292c, "logam"); k.kotak(0.06, 0.55, 0.05, x, 0.43, -0.32, 0x26292c, "logam"); }
  for (const [x, z, b] of [[-3.4, -4.2, 1], [3.2, -5.4, 2], [-7, -6, 3], [7.5, -4.6, 4]]) scene.add(pohon(k, x, z, 5.2, [0xf0b6c6, 0xf6cbd6, 0xe59ab1, 0xfadfe6], b * 7, 1.15)); for (let i = 0; i < 260; i++) k.kotak(0.03, 0.002, 0.022, (R() - 0.5) * 12, 0.002, -3 + R() * 7, 0xf3b9c8, "daun", { ry: R() * 6 });
  for (const x of [-1.7, 4.6]) { k.tabung(0.05, 0.035, 3.3, x, 0, -1.2, 0x2a2d30, "logam"); k.bola(0.17, x, 3.42, -1.2, [5, 3.5, 1.9], "lampu"); const p = new THREE.PointLight(0xffc27a, 16, 9, 1.7); p.position.set(x, 3.2, -1.0); scene.add(p); } k.di(2.5, 0, -1.6, -0.2, () => mesinMinuman(k, 0xe8ecee, true)); { const p = new THREE.PointLight(0xbfdcff, 5, 5, 1.8); p.position.set(2.4, 1.4, -0.6); scene.add(p); } for (let i = 0; i < 22; i++) k.kotak(8, 12 + R() * 30, 8, -60 + i * 6, 0, -32 - (i % 3) * 9, 0xffffff, FASAD[i % 8]); const d = lt.jadi({ bayang: false }); scene.add(k.jadi(), d); L.cermin.push(d);
  const kelopak = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.025), new THREE.MeshStandardMaterial({ color: 0xf6cbd6, side: THREE.DoubleSide })); scene.add(m); return m; }); L.gerak = (t) => kelopak.forEach((m, i) => { const u = (t * 0.11 + i * 0.137) % 1; m.position.set(-4 + ((i * 1.7) % 8) + Math.sin(t + i) * 0.4 + u * 1.5, 4.5 * (1 - u), -3 + ((i * 0.9) % 5)); m.rotation.set(t * 2 + i, t * 1.4 + i * 2, 0); }); return L;
};

/* ================================================================== */
/* 7. BIDIKAN: gerak tokoh + kamera, memakai waktu narasi asli (detik)  */
/* ================================================================== */

type NamaLokasi = "kotaPagi" | "teras" | "jalan" | "jalanSenja" | "hujan" | "shibuya" | "shinjuku" | "akiba" | "kamar" | "kapsul" | "konbini" | "ramen" | "stasiun" | "peron" | "gerbong" | "figur" | "taman";
const lintasBiasa = (b: number, n: number, dalam = 6.25, luar = -5.4, payung = false): Lintas[] => { const R = acak(b), urut = [0, 1, 2, 4, 3, 7, 5, 8, 9, 6]; return Array.from({ length: n }, (_, j) => ({ i: urut[(j + b) % 10], x: j % 3 === 0 ? dalam : luar + (j % 2 ? 0 : -0.8), z: j * 6.3 + R() * 3, arah: (j % 2 ? 1 : -1) as 1 | -1, v: 1.05 + R() * 0.35, payung })); };
const PEMBANGUN: Record<NamaLokasi, (S: Studio) => Lokasi> = {
  kotaPagi: (S) => bangunKota(S, "pagi", false), teras: (S) => bangunKota(S, "senja", true),
  jalan: (S) => bangunJalan(S, { waktu: "pagi", benih: 5, gaya: "kota", lebar: 4, lintas: lintasBiasa(1, 8), mobil: [[2, 10, 7, true], [-2, 30, 6.5, false], [2, 52, 7, false], [-2, 75, 6.5, false]] }),
  jalanSenja: (S) => bangunJalan(S, { waktu: "senja", benih: 5, gaya: "kota", lebar: 4, lintas: lintasBiasa(4, 7), mobil: [[2, 20, 6.5, false], [-2, 40, 6, true], [2, 75, 6.5, false]] }),
  hujan: (S) => bangunJalan(S, { waktu: "hujan", benih: 14, gaya: "kota", lebar: 4, lintas: lintasBiasa(2, 7, 6.2, -5.4, true), mobil: [[2, 20, 5.5, true], [-2, 50, 5.5, false]] }),
  shibuya: (S) => bangunJalan(S, { waktu: "siang", benih: 21, gaya: "persimpangan", lebar: 8.5, lintas: [], silang: Array.from({ length: 10 }, (_, j) => ({ i: j, x: [-2.5, -6.2, -4, -8, -1, -5.2, -7.2, -3.2, 1.8, -9.5][j], z: j * 2.9, arah: (j % 2 ? 1 : -1) as 1 | -1, v: 1.2 + (j % 3) * 0.12 })) }),
  shinjuku: (S) => bangunJalan(S, { waktu: "malam", benih: 33, gaya: "persimpangan", lebar: 5.5, lintas: lintasBiasa(7, 8, 7.9, -7.2), mobil: [[2.8, 10, 6, true], [-2.8, 40, 6, true], [2.8, 60, 6, false]] }),
  akiba: (S) => bangunJalan(S, { waktu: "malam", benih: 8, gaya: "akiba", lebar: 3.6, lintas: lintasBiasa(3, 9, 5.9, -4.9), mobil: [[1.9, 30, 4, false]] }),
  kamar: bangunKamar, kapsul: bangunKapsul, konbini: bangunKonbini, ramen: bangunRamen, stasiun: bangunStasiun, peron: bangunPeron, gerbong: bangunGerbong, figur: bangunTokoFigur, taman: bangunTaman,
};

type Kerja = { t: number; u: number; p: number; d: number; T: Orang; L: Lokasi; lev: number; benda: (n: string, induk?: THREE.Object3D) => THREE.Object3D };
type Bidikan = { a: number; lokasi: NamaLokasi; main: (k: Kerja) => Kamera & { gaya?: Gaya }; nama: string };

const BENDA: Record<string, () => THREE.Object3D> = {
  dompet, kipasRp: () => kipas("rp", 10), kipasYen: () => kipas("yen", 9), onigiri: () => onigiri(1.15), onigiri2: () => onigiri(1.15), kantong1: () => kantong(0xfdfdfd), kantong2: () => kantong(0xfdf3f6), kantong3: () => kantong(0xf3faf4), kantong4: () => kantong(0xfdfdfd), koper, payung, mangkuk, sumpit: () => sumpit(true),
  kartu: () => { const k = new Kit(); k.kotak(0.088, 0.055, 0.0022, 0, -0.0275, 0, 0x36a852, "kilap", { r: 0.001 }); k.bidang(0.084, 0.051, 0, 0, 0.0014, papanMat("IC CARD", { w: 256, h: 155, bg: "#2f9e5a", fg: "#fff", huruf: "'Plus Jakarta Sans'" })); return k.jadi(); },
  figur: () => { const k = new Kit(); figurin(k, 0, 0, 0, 6, 1.25, 0, true); return k.jadi(); }, hargaFigur: () => { const g = labelHarga("¥38.000", 0.1, 0.045, "#ffe600", "#c81e1e"); return g; }, hargaOnigiri: () => labelHarga("¥180", 0.055, 0.028),
  bola: () => { const k = new Kit(); const a = new THREE.SphereGeometry(0.034, 24, 9, 0, 7, 0, Math.PI / 2), b = new THREE.SphereGeometry(0.034, 24, 9, 0, 7, Math.PI / 2, Math.PI / 2); k.tambah(a, "kilap", 0, 0, 0, 0xf4f4f8); k.tambah(b, "kilap", 0, 0, 0, 0xff5d8f); return k.jadi(); },
  bento: () => { const k = new Kit(); k.kotak(0.24, 0.04, 0.17, 0, 0, 0, 0x17181a, "kilap", { r: 0.01 }); k.kotak(0.11, 0.02, 0.14, -0.055, 0.028, 0, 0xf8f6ef, "doff", { r: 0.006 }); k.bola(0.011, -0.055, 0.05, 0, 0xc8323a, "kilap"); for (let i = 0; i < 4; i++) k.kotak(0.045, 0.026, 0.022, 0.035, 0.032, -0.05 + i * 0.024, 0xb5652b, "doff", { r: 0.008 }); k.bola(0.02, 0.085, 0.044, -0.045, 0xf2c94c, "kilap", [1, 0.8, 1]); k.bola(0.016, 0.085, 0.046, 0, 0xe0433a, "kilap"); for (let i = 0; i < 5; i++) k.bola(0.013, 0.075 + (i % 2) * 0.02, 0.044, 0.035 + i * 0.007, 0x5f9c3a, "doff"); return k.jadi(); },
  kotakFigur1: () => kotakFigur(0), kotakFigur2: () => kotakFigur(3), kotakFigur3: () => kotakFigur(5), taiyaki: () => { const k = new Kit(); k.bola(0.05, 0, 0, 0, 0xc98440, "doff", [1.25, 0.8, 0.42], 20); k.kotak(0.05, 0.07, 0.02, -0.075, -0.035, 0, 0xc07a38, "doff", { r: 0.01, rz: 0.2 }); k.bola(0.006, 0.04, 0.012, 0.02, 0x4a2a14); k.kotak(0.1, 0.07, 0.05, 0, -0.07, 0, 0xf4efe4, "doff", { r: 0.008 }); return k.jadi(); },
  minuman: () => { const k = new Kit(); barang(k, "botol", 0.062, 0.2, 0.06, 0, -0.1, 0, 0); return k.jadi(); },
  mejaUang: () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) { const b = bendel("rp"); b.position.set(-0.42 + (i % 3) * 0.165, 0.745 + Math.floor(i / 3) * 0.018, 0.86 - Math.floor(i / 3) * 0.02); b.rotation.y = (i - 2) * 0.05; g.add(b); } return g; },
  mejaYen: () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const l = lembar("yen", 0.004); l.rotation.set(-Math.PI / 2, 0, -0.5 + i * 0.13); l.position.set(0.2 + i * 0.016, 0.748 + i * 0.0016, 0.72); g.add(l); } const b = bendel("yen"); b.position.set(0.3, 0.745, 0.94); b.rotation.y = 0.2; g.add(b); return g; },
  kertas: () => { const k = new Kit(); k.bidang(0.3, 0.21, 0, 0, 0, papanMat("", { w: 800, h: 560, bg: "#fbf8ef", gambar: (g, w) => { g.strokeStyle = "#c9d6e6"; for (let y = 60; y < 560; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = "#26324a"; g.font = "800 40px 'Plus Jakarta Sans'"; ["Modal        20.000.000", "Darurat     - 2.000.000", "Sisa          18.000.000", "≈ ¥158.000", "", "Hemat      16-19 hari", "Santai      12-15 hari"].forEach((s, i) => g.fillText(s, 60, 98 + i * 60)); } }), { rx: -Math.PI / 2 }); return k.jadi(); },
  pena: () => { const k = new Kit(); k.batang([0, -0.06, 0], [0, 0.08, 0], 0.0042, 0x22406f, "kilap", 10); k.batang([0, -0.072, 0], [0, -0.06, 0], 0.002, 0xcccccc, "logam", 8); return k.jadi(); },
  tiket: () => { const k = new Kit(); k.kotak(0.21, 0.002, 0.09, 0.03, 0.012, 0.01, 0xffffff); k.bidang(0.21, 0.09, 0.03, 0.0146, 0.01, papanMat("", { w: 840, h: 360, bg: "#f7fafc", gambar: (g, w, h) => { g.fillStyle = "#1f5fae"; g.fillRect(0, 0, w, 84); g.fillStyle = "#fff"; g.font = "800 46px 'Plus Jakarta Sans'"; g.fillText("BOARDING PASS", 30, 58); g.fillStyle = "#16233a"; g.font = "800 96px 'Plus Jakarta Sans'"; g.fillText("CGK → HND", 30, 214); g.font = "500 38px 'Plus Jakarta Sans'"; g.fillText("Jakarta  ke  Tokyo", 34, 290); for (let i = 0; i < 40; i++) g.fillRect(w - 190 + i * 4, 120, i % 3 ? 2 : 3, h - 160); } }), { rx: -Math.PI / 2 }); k.kotak(0.125, 0.011, 0.088, -0.13, 0, 0.0, 0x1d5a4c, "doff", { r: 0.003, ry: 0.3 }); k.bidang(0.07, 0.035, -0.13, 0.0118, 0, papanMat("PASPOR", { w: 256, h: 128, bg: "#1d5a4c", fg: "#e9cf8a", huruf: "'Plus Jakarta Sans'" }), { rx: -Math.PI / 2, rz: 0, ry: 0.3 }); return k.jadi(); },
};
const kotakFigur = (i: number) => { const k = new Kit(); k.kotak(0.17, 0.25, 0.12, 0, 0, 0, [0x3a86c8, 0xe0479e, 0xf2b705, 0x7a2bd6, 0x36a852, 0xe5322d][i], "kilap", { r: 0.004 }); k.kotak(0.13, 0.17, 0.004, 0, 0.055, 0.06, 0x14161c, "kilap"); figurin(k, 0, 0.06, 0.066, i * 5 + 1, 0.55, 0); k.bidang(0.15, 0.04, 0, 0.028, 0.0615, papanMat("限定版", { w: 384, h: 102, bg: "#fff", fg: "#c81e1e" })); return k.jadi(); };

const PI = Math.PI;
const kam = (p: V3, t: V3, o: Partial<Kamera> = {}) => ({ p, t, ...o });
/** Gerak tangan saat bercerita. */
const gestur = (T: Orang, t: number, w = 1, sisi: Sisi[] = ["R", "L"]) => { for (const s of sisi) { const k = s === "L" ? 1 : -1, a = goyang(t * 0.85, k * 3 + 20), b = goyang(t * 0.95, k * 5 + 30), on = w * jepit(0.72 + goyang(t * 0.32, k + 9) * 0.55); T.tangan(s, [k * (0.2 + 0.06 * a), 1.08 + 0.07 * b, 0.3 + 0.05 * goyang(t, k + 2)], { w: on, jari: [-k * 0.45, 0.35 + 0.3 * b, 0.9], telapak: [-k * 0.35, 0.75, 0.15 - 0.3 * a], gaya: "rileks", siku: [k * 0.5, -0.9, -0.3] }); } };
/** Memegang benda di titik p (lokal tokoh) dengan satu tangan dari samping bawah. */
const pegang = (k: Kerja, s: Sisi, nama: string, p: V3, o: { rot?: V3; w?: number; dari?: "bawah" | "samping"; skala?: number } = {}) => {
  const g = s === "L" ? 1 : -1, b = k.benda(nama, k.T.akar), bawah = o.dari === "bawah"; b.position.set(...p); b.rotation.set(...(o.rot ?? [0, 0, 0]));
  k.T.tangan(s, bawah ? [p[0] + g * 0.045, p[1] - 0.075, p[2] - 0.075] : [p[0] + g * 0.07, p[1] - 0.075, p[2] - 0.055], { w: o.w ?? 1, jari: bawah ? [-g * 0.45, 0.25, 0.85] : [-g * 0.38, 0.72, 0.55], telapak: bawah ? [-g * 0.1, 0.95, -0.2] : [-g * 0.85, -0.05, 0.5], gaya: bawah ? "rileks" : "pegang", siku: [g * 0.6, -0.85, -0.3] }); return b;
};
/** Titik mulut dalam koordinat lokal tokoh, sesudah badan dan kepala diposekan. */
const mulut = (T: Orang): V3 => { T.akar.updateMatrixWorld(true); return T.akar.worldToLocal(T.t.kepala.localToWorld(new THREE.Vector3(0, 0.03, 0.125))).toArray(); };
/** Dua tangan membuka dompet di depan dada. */
const bukaDompet = (k: Kerja, p: V3, uang = 1, miring = -0.5) => { const d = k.benda("dompet", k.T.akar); d.position.set(...p); d.rotation.set(miring, PI, 0); d.userData.uang.visible = uang > 0.01; d.userData.uang.position.y = (uang - 1) * 0.07; for (const s of ["L", "R"] as Sisi[]) { const g = s === "L" ? 1 : -1; k.T.tangan(s, [p[0] + g * 0.145, p[1] - 0.045, p[2] - 0.085], { jari: [-g * 0.5, 0.5, 0.75], telapak: [-g * 0.72, 0.2, 0.25], gaya: "pegang", siku: [g * 0.55, -0.85, -0.3] }); } return d; };
/** Menghitung lembar uang: tangan kiri memegang kipas, tangan kanan menarik satu-satu. */
const hitungUang = (k: Kerja, jenis: "kipasRp" | "kipasYen", p: V3, irama = 1.5) => { const f = (k.t * irama) % 1, a = Math.sin(PI * f); pegang(k, "L", jenis, [p[0] + 0.05, p[1], p[2]], { rot: [-0.35, PI, 0.1] }).scale.setScalar(1); k.T.tangan("R", [p[0] - 0.09 - a * 0.1, p[1] + 0.03 + a * 0.03, p[2] - 0.03 - a * 0.03], { jari: [0.6, 0.45, 0.6], telapak: [0.6, -0.5, 0.3], gaya: "jepit", siku: [-0.6, -0.8, -0.3] }); };


const BIDIKAN: Bidikan[] = [
  /* ---------------- 1. Pembuka ---------------- */
  { a: 0, nama: "Tokyo dari udara", lokasi: "kotaPagi", main: ({ p }) => { const e = halus(-0.25, 1.2, p); return kam([campur(-75, -28, e), campur(128, 92, e), campur(95, 15, e)], [campur(10, 26, e), campur(55, 62, e), -170], { fov: 38, fokus: 200, bukaan: 0 }); } },
  { a: 3.3, nama: "Turun ke jalanan", lokasi: "jalan", main: ({ T, t, p, u }) => { const L2 = 2.4, d = L2 * (1 - (1 - jepit(u / 2.7)) ** 1.6), jl = 1 - halus(1.9, 2.7, u); T.di(4.95 + (L2 - d) * Math.sin(0.35), -7.7 - (L2 - d) * Math.cos(0.35), -0.35); if (jl < 1) T.berdiri(t); if (jl > 0) T.jalan(d, { w: jl }); T.kepala(-0.12, goyang(t * 0.35, 3) * 0.5 + 0.3 - p * 0.3).lirik(0.1, -0.1).wajah({ senyum: 0.35, alisNaik: 0.3 }); T.badan(0, -0.1); const e = halus(-0.1, 1.05, p); return kam([campur(1.1, 3.55, e), campur(4.6, 1.5, e), campur(2.0, -4.75, e)], [campur(4.2, 4.95, e), campur(2.3, 1.32, e), campur(-11.5, -7.7, e)], { fov: campur(42, 34, e), fokus: v3([campur(1.1, 3.55, e), campur(4.6, 1.5, e), campur(2.0, -4.75, e)]).distanceTo(v3([4.95, 1.4, -7.7])), bukaan: 0.12 + e * 0.2, roll: 0.02 * Math.sin(u) }); } },
  { a: 7.45, nama: "Seminggu? Dua minggu?", lokasi: "jalan", main: ({ T, t, u, p, lev }) => { const satu = puncak(0, 0.25, 0.95, 1.25, u), dua = puncak(1.0, 1.25, 2.1, 2.4, u); T.di(4.95, -7.7, -0.35).berdiri(t).bicara(lev, t, 0.9).tatap([3.9, 1.72, -6.1]).wajah({ alisNaik: 0.5, senyum: 0.15 }).kepala(0, 0, satu * 0.12 - dua * 0.12); T.tangan("R", [-0.2, 1.32, 0.3], { w: Math.max(satu, dua), jari: [0.1, 1, 0.1], telapak: [0.1, 0, 1], gaya: dua > satu ? "dua" : "tunjuk", siku: [-0.6, -0.8, -0.2] }); return kam([campur(4.1, 4.2, p), 1.5, campur(-5.75, -5.95, p)], [4.97, 1.6, -7.7], { fov: 33, bukaan: 0.42 }); } },
  { a: 9.6, nama: "Dompet dan uang", lokasi: "jalan", main: (k) => { const { T, t, u, p, lev } = k, e = halus(0, 0.7, u); T.di(4.95, -7.7, -0.35).berdiri(t); bukaDompet(k, [0, campur(1.02, 1.2, e), 0.34], halus(0.3, 1.1, u)); T.kepala(0.42 * (1 - halus(3.2, 4, u)), 0, 0.03).lirik(0, 0.25 * (1 - halus(3.2, 4, u))).wajah({ senyum: 0.25 + 0.5 * halus(3.0, 3.8, u), alisNaik: 0.25 }); if (u > 3.2) T.bicara(lev, t, halus(3.2, 3.8, u)); const s = halus(1.6, 3.9, u); return kam([campur(4.6, 4.15, s), campur(1.72, 1.52, s), campur(-6.48, -6.05, s)], [campur(4.9, 4.94, s), campur(1.3, 1.62, s), campur(-7.38, -7.65, s)], { fov: campur(33, 32, s), bukaan: 0.45, fokus: campur(1.05, 1.62, s) + p * 0 }); } },
  { a: 14.95, nama: "Kilas: tempat tinggal", lokasi: "kapsul", main: ({ T, p }) => { T.di(-0.1, -3.4 + p * 1.2, 0).jalan(p * 1.2, { ayun: 0.8 }).tatap([1.5, 1.2, -0.6], 0.7).wajah({ senyum: 0.3 }); return kam([0.35, 1.35, 1.1 - p * 0.35], [0.12, 1.12, -4], { fov: 42, fokus: 3.6, bukaan: 0.15 }); } },
  { a: 16.45, nama: "Kilas: makanan", lokasi: "ramen", main: (k) => { const { T, t, p } = k; T.duduk(0.66, t, { maju: 0.28 }); k.benda("mangkuk").position.set(0, 1.0, 0.6); T.badan(0.14).kepala(0.24).wajah({ senyum: 0.6 }).tangan("L", [0.17, 1.03, 0.52], { jari: [-0.4, 0.1, 0.9], telapak: [-0.8, 0.1, 0], gaya: "pegang" }).tangan("R", [-0.18, 1.1, 0.48], { jari: [0.5, -0.1, 0.8], telapak: [0.5, -0.7, 0], gaya: "jepit" }); return kam([0.32 - p * 0.15, 1.52, 1.5], [0, 1.17, 0.42], { fov: 36, fokus: 0.95, bukaan: 0.4 }); } },
  { a: 17.4, nama: "Kilas: transportasi", lokasi: "peron", main: ({ T, t, p, L }) => { L.scene.userData.kereta.position.z = -26 * (1 - p) ** 1.1 - 3; T.di(0.55, 0.4, -PI / 2 + 0.35).berdiri(t).tatap([-1.5, 1.5, -6], 0.7).wajah({ senyum: 0.25 }); return kam([2.0 - p * 0.2, 1.35, 3.9], [-0.35, 1.3, -2.5], { fov: 40, fokus: 3.6, bukaan: 0.2 }); } },
  { a: 18.6, nama: "Kilas: godaan belanja", lokasi: "akiba", main: ({ T, p }) => { T.di(0.3, 1.2 - p * 1.1, PI).jalan(p * 1.1 + 0.4).tatap([-4, 5, -9], 0.5).wajah({ senyum: 0.6, melotot: 0.3 }); return kam([-0.55 + p * 0.25, 0.75, 4.9 - p * 1.0], [0.25, 2.25, -3], { fov: 46, fokus: 3.6, bukaan: 0.14 }); } },
  { a: 20.05, nama: "Dompet menangis", lokasi: "akiba", main: (k) => { const { T, t, u, p } = k; T.di(4.7, 2.2, -0.2).berdiri(t); bukaDompet(k, [0, 1.24, 0.33], 0); T.badan(0.1).bahu(-0.08).kepala(0.32 + Math.sin(u * 2.2) * 0.03, Math.sin(u * 3.2) * 0.1).lirik(0, 0.25).wajah({ cemberut: 0.85, alisDalam: 1, buka: 0.12 }); return kam([4.35, 1.66, campur(4.0, 3.75, p)], [4.7, 1.4, 2.3], { fov: 30, bukaan: 0.45 }); } },
  /* ---------------- 2. Uang dan kurs ---------------- */
  { a: 21.8, nama: "Duduk di meja", lokasi: "kamar", main: (k) => { const { T, t, p } = k; T.duduk(0.47, t); k.benda("mejaUang"); hitungUang(k, "kipasRp", [0, 1.02, 0.42]); T.kepala(0.3).lirik(0, 0.2).wajah({ senyum: 0.3 }); const e = halus(-0.3, 1.2, p); return kam([campur(1.15, 0.72, e), campur(1.72, 1.5, e), campur(3.0, 2.45, e)], [0, 1.02, 0.2], { fov: 36, bukaan: 0.25 }); } },
  { a: 23.4, nama: "Menghitung rupiah", lokasi: "kamar", main: (k) => { const { T, t, p } = k; T.duduk(0.47, t); k.benda("mejaUang"); hitungUang(k, "kipasRp", [0, 1.02, 0.42], 1.7); T.kepala(0.4).lirik(0, 0.25).wajah({ senyum: 0.25 }); return kam([campur(-0.35, -0.12, p), 1.42, 1.28], [0.02, 1.0, 0.4], { fov: 27, fokus: 0.97, bukaan: 0.4 }); } },
  { a: 27.15, nama: "Rupiah menjadi yen", lokasi: "kamar", main: (k) => { const { T, t, u, p } = k, yenKah = u > 0.55; T.duduk(0.47, t); k.benda("mejaUang"); if (yenKah) k.benda("mejaYen"); hitungUang(k, yenKah ? "kipasYen" : "kipasRp", [0, 1.04, 0.42], 1.3); T.kepala(0.34 - 0.2 * halus(1, 2, u)).wajah({ senyum: 0.3 + 0.4 * halus(0.8, 1.6, u), alisNaik: 0.7 * puncak(0.5, 0.8, 2, 2.6, u) }); const e = halus(-0.1, 1.1, p); return kam([campur(0.3, 0.0, e), campur(1.34, 1.46, e), campur(1.34, 1.72, e)], [0, campur(1.02, 1.18, e), 0.3], { fov: 32, bukaan: 0.35 }); } },
  { a: 31.45, nama: "Senang dulu", lokasi: "kamar", main: (k) => { const { T, t, u, lev, p } = k, turun = halus(1.0, 1.5, u); T.duduk(0.47, t).bicara(lev, t, 0.9); k.benda("mejaUang"); pegang(k, "L", "kipasYen", [0.16, campur(1.3, 1.16, turun), 0.36], { rot: [-0.1, 0.25, -0.1] }); T.badan(-0.05 + turun * 0.06).kepala(-0.05 + turun * 0.1, 0.08).wajah({ senyum: 0.95 * (1 - turun), melotot: 0.4 * (1 - turun), alisNaik: 0.8 * (1 - turun), alisTurun: 0.5 * turun, cemberut: 0.25 * turun }); T.tangan("R", [-0.2, 1.3, 0.28], { w: 1 - turun, gaya: "kepal", jari: [0.2, 1, 0], telapak: [1, 0, 0.2] }); return kam([campur(0.1, 0.05, p), 1.3, campur(1.62, 1.35, p)], [0.02, 1.2, 0.1], { fov: 36, bukaan: 0.4 }); } },
  { a: 33.9, nama: "Harus pintar mengatur", lokasi: "kamar", main: (k) => { const { T, t, lev, p } = k; T.duduk(0.47, t).bicara(lev, t); k.benda("mejaUang"); k.benda("mejaYen"); T.tatap([1.0 - p * 0.8, 1.35, 1.9], 0.85).wajah({ alisTurun: 0.55, sipit: 0.2 }); gestur(T, t, 0.9, ["R"]); T.tangan("L", [0.2, 0.83, 0.5], { jari: [-0.3, 0, 1], telapak: [0, -1, 0], gaya: "rileks" }); const a = campur(0.66, 0.08, halus(-0.2, 1.1, p)); return kam([Math.sin(a) * 1.95, campur(1.5, 1.32, p), 0.1 + Math.cos(a) * 1.95], [0, 1.12, 0.15], { fov: 33, bukaan: 0.32 }); } },
  /* ---------------- 3. Tempat tinggal ---------------- */
  { a: 38.1, nama: "Berjalan membawa koper", lokasi: "jalan", main: (k) => { const { T, u, L, p } = k, hz = L.scene.userData.hostel as number, d = u * 1.25, z = hz + 3.6 - d; T.di(5.5, z, PI).jalan(d, { ayun: 0.9 }).tatap([7, 2.6, hz], 0.55).wajah({ senyum: 0.3 }); const kp = k.benda("koper", T.akar); kp.position.set(-0.3, 0, -0.3); kp.rotation.set(-0.38, 0, 0); T.tangan("R", [-0.26, 0.86, -0.2], { jari: [0.1, -0.9, -0.2], telapak: [0, -0.2, -1], gaya: "kepal", siku: [-0.5, 0.2, -1] }); return kam([2.2 + p * 0.5, 1.15, z - 1.5 - p * 0.5], [5.7, 1.2, z - 0.25], { fov: 36, bukaan: 0.28 }); } },
  { a: 40.2, nama: "Masuk hostel", lokasi: "jalan", main: (k) => { const { T, u, L, p } = k, hz = L.scene.userData.hostel as number, d = u * 1.15, x = 5.1 + d; T.di(x, hz, PI / 2).jalan(d + 0.5, { ayun: 0.85 }).kepala(-0.12); const kp = k.benda("koper", T.akar); kp.position.set(-0.3, 0, -0.3); kp.rotation.set(-0.38, 0, 0); T.tangan("R", [-0.26, 0.86, -0.2], { jari: [0.1, -0.9, -0.2], telapak: [0, -0.2, -1], gaya: "kepal", siku: [-0.5, 0.2, -1] }); return kam([campur(0.9, 2.4, p), campur(0.8, 1.2, p), hz + 0.9], [7.2, campur(1.9, 1.5, p), hz], { fov: 42, fokus: x - 1.4, bukaan: 0.2 }); } },
  { a: 42.2, nama: "Lorong hotel kapsul", lokasi: "kapsul", main: (k) => { const { T, u, p } = k, d = u * 1.0, z = -4.3 + d; T.di(-0.15, z, 0).jalan(d, { ayun: 0.7, langkah: 1.2 }).tatap([1.3, 1.5, z + 1.6], 0.6).wajah({ senyum: 0.35, alisNaik: 0.4 }); const kp = k.benda("koper", T.akar); kp.position.set(-0.28, 0, -0.3); kp.rotation.set(-0.38, 0, 0); T.tangan("R", [-0.25, 0.86, -0.2], { jari: [0.1, -0.9, -0.2], telapak: [0, -0.2, -1], gaya: "kepal", siku: [-0.5, 0.2, -1] }); return kam([0.42, 1.32, z + campur(3.1, 2.5, p)], [0.0, 1.16, z], { fov: 38, bukaan: 0.28 }); } },
  { a: 44.9, nama: "Melihat ranjang kapsul", lokasi: "kapsul", main: (k) => { const { T, t, u, p } = k, b = halus(0.2, 1.1, u); T.di(0.32, 0.55, PI / 2 - 0.15).berdiri(t).badan(0.34 * b).tatap([2.1, 0.75, 0.75], 0.9).wajah({ senyum: 0.45 * b, alisNaik: 0.7 * b, melotot: 0.25 * b }); T.tangan("R", [-0.24, 1.18, 0.5], { w: b, jari: [0, 0.7, 0.8], telapak: [0, -0.3, 1], gaya: "buka" }); const kp = k.benda("koper"); kp.position.set(-0.45, 0, 1.25); kp.rotation.set(0, 0.6, 0); return kam([-0.55 + p * 0.12, 1.55, -1.5 + p * 0.3], [1.1, 1.0, 0.85], { fov: 44, fokus: 2.2, bukaan: 0.22 }); } },
  { a: 47.1, nama: "Duduk di kapsul", lokasi: "kapsul", main: (k) => { const { T, t, u, p, lev } = k, s = halus(0.1, 1.3, u); T.di(1.02 - 0.28 * (1 - s), 0.65, -PI / 2).duduk(0.44, t, { maju: 0.4, w: s }).bicara(lev, t, halus(1.4, 2, u) * 0.8).kepala(0, 0.45 * Math.sin(u * 0.9) * (1 - halus(3.2, 4, u))).wajah({ senyum: 0.35 }); for (const q of ["L", "R"] as Sisi[]) T.tangan(q, [(q === "L" ? 1 : -1) * 0.3, 0.6, 0.05], { w: s * (1 - halus(2.2, 3, u)), jari: [0, -0.2, 1], telapak: [0, -1, 0], gaya: "rileks" }); const kp = k.benda("koper"); kp.position.set(0.35, 0, 1.5); kp.rotation.set(0, -0.4, 0); return kam([campur(-0.92, -0.85, p), campur(1.25, 1.15, p), campur(-0.55, 0.1, p)], [1.0, 0.92, 0.68], { fov: 45, bukaan: 0.28 }); } },
  { a: 52.15, nama: "Menghitung dengan jari", lokasi: "kapsul", main: (k) => { const { T, t, u, lev, p } = k; T.di(1.02, 0.65, -PI / 2).duduk(0.44, t).bicara(lev, t, 0.9).tatap([-0.9, 1.25, 0.5], 0.9).wajah({ alisDalam: 0.3, alisTurun: 0.2 }); const n = Math.floor(u / 0.8) % 2; T.tangan("L", [0.13, 1.0, 0.34], { jari: [-0.3, 0.9, 0.3], telapak: [-0.2, 0.2, -1], gaya: n ? "buka" : "dua" }).tangan("R", [-0.05 + 0.02 * Math.sin(u * 7), 1.05, 0.36], { jari: [0.75, 0.35, 0.3], telapak: [0.2, -0.5, 0.6], gaya: "tunjuk" }); const kp = k.benda("koper"); kp.position.set(0.35, 0, 1.5); kp.rotation.set(0, -0.4, 0); return kam([campur(-0.75, -0.55, p), 1.22, campur(0.35, 0.62, p)], [1.0, 1.07, 0.65], { fov: 36, bukaan: 0.36 }); } },
  /* ---------------- 4. Makanan ---------------- */
  { a: 56.05, nama: "Menuju minimarket", lokasi: "jalan", main: (k) => { const { T, u, L, p } = k, kz = L.scene.userData.konbini as number, d = u * 1.3, x = 4.5 + d; for (const q of L.scene.userData.mobil as { m: THREE.Object3D }[]) q.m.visible = false; T.di(x, kz, PI / 2).jalan(d + 0.3).tatap([9, 2.6, kz], 0.5).wajah({ senyum: 0.3 }); return kam([campur(-1.6, -0.4, p), campur(0.9, 1.3, p), kz + campur(3.4, 2.2, p)], [6.8, 1.9, kz - 0.1], { fov: 42, fokus: v3([x, 1, kz]).distanceTo(new THREE.Vector3(campur(-1.6, -0.4, p), 1, kz + 3)), bukaan: 0.14 }); } },
  { a: 58.05, nama: "Mengambil onigiri", lokasi: "konbini", main: (k) => { const { T, t, u, p } = k, r = halus(0.3, 1.0, u), b = halus(1.2, 1.9, u); T.di(-2.95, -0.3, -PI / 2).berdiri(t).badan(0.12 * r * (1 - b)).tatap([-3.75, 1.25, -0.25], 0.8).wajah({ senyum: 0.4 }); if (b > 0.05) pegang(k, "R", "onigiri", [campur(-0.1, -0.06, b), campur(1.3, 1.24, b), campur(0.66, 0.34, b)], { rot: [0, 0.3, 0] }); else T.tangan("R", [-0.14, 1.22, campur(0.3, 0.6, r)], { jari: [0.1, 0.1, 1], telapak: [0.7, -0.5, 0], gaya: r > 0.9 ? "pegang" : "buka", w: r }); return kam([campur(-3.3, -3.0, p), 1.62, campur(1.45, 1.25, p)], [-3.15, 1.28, -0.3], { fov: 38, bukaan: 0.32 }); } },
  { a: 60.4, nama: "Onigiri atau bento?", lokasi: "konbini", main: (k) => { const { T, t, u, p } = k, a = Math.sin(u * 2.1), kiri = a > 0; T.di(-2.2, 1.4, 0.15).berdiri(t); pegang(k, "R", "onigiri", [-0.2, 1.22 + 0.05 * Math.max(0, -a), 0.38], { rot: [0, 0.1, 0] }); pegang(k, "L", "bento", [0.22, 1.14 + 0.05 * Math.max(0, a), 0.38], { rot: [0.45, 0, 0], dari: "bawah" }); T.kepala(0.2, a * 0.35, a * 0.06).lirik(a * 0.25, 0.15).wajah({ alisNaik: 0.3, monyong: 0.5, alisDalam: kiri ? 0.3 : 0 }); return kam([campur(-2.05, -1.95, p), 1.42, campur(3.35, 3.1, p)], [-2.18, 1.28, 1.45], { fov: 34, bukaan: 0.42 }); } },
  { a: 63.8, nama: "Menikmati ramen", lokasi: "ramen", main: (k) => { const { T, t, u, p } = k, s = (u * 0.42) % 1, naik = puncak(0.15, 0.4, 0.62, 0.8, s); T.duduk(0.66, t, { maju: 0.28 }); k.benda("mangkuk").position.set(0, 1.0, 0.6); const uap = k.benda("uap"); uap.position.set(0, 1.08, 0.6); uap.userData.gerak(t); T.badan(0.2 + 0.05 * (1 - naik)).kepala(0.24 - naik * 0.06); const sm = k.benda("sumpit", T.akar), ml = mulut(T); const q: V3 = [campur(-0.015, ml[0] - 0.1, naik), campur(1.17, ml[1] + 0.03, naik), campur(0.56, ml[2] + 0.015, naik)]; sm.position.set(...q); sm.rotation.set(0.5 - naik * 0.1, 0, 0.8 + naik * 0.35); const mi = sm.getObjectByName("mi"); if (mi) { mi.visible = s > 0.14 && s < 0.66; const th = sm.rotation.z; mi.rotation.z = -th; mi.position.set(0.098 * Math.sin(th), 0.098 * Math.cos(th) - 0.098, 0); } T.wajah({ buka: 0.55 * puncak(0.32, 0.4, 0.5, 0.6, s), monyong: 0.7 * puncak(0.45, 0.52, 0.68, 0.75, s), senyum: 0.55 * (1 - naik), kedipL: 0.6 * puncak(0.66, 0.72, 0.92, 1, s), kedipR: 0.6 * puncak(0.66, 0.72, 0.92, 1, s) }); T.tangan("R", [q[0] - 0.2 - naik * 0.02, q[1] + 0.075 - naik * 0.045, q[2] - 0.01], { jari: [0.72, 0.28, 0.55], telapak: [0.35, -0.85, 0.1], gaya: "jepit", siku: [-0.8, -0.55, -0.1] }).tangan("L", [0.17, 1.03, 0.52], { jari: [-0.4, 0.1, 0.9], telapak: [-0.8, 0.1, 0], gaya: "pegang" }); return kam([campur(0.4, 0.18, p), campur(1.5, 1.42, p), campur(1.75, 1.5, p)], [0, 1.24, 0.28], { fov: 33, fokus: campur(1.45, 1.2, p), bukaan: 0.36 }); } },
  { a: 68.25, nama: "Kedai ramen", lokasi: "ramen", main: (k) => { const { T, t, u, p } = k; T.duduk(0.66, t, { maju: 0.28 }); k.benda("mangkuk").position.set(0, 1.0, 0.6); const uap = k.benda("uap"); uap.position.set(0, 1.08, 0.6); uap.userData.gerak(t); const sm = k.benda("sumpit", T.akar); sm.position.set(-0.03, 1.17 + 0.03 * Math.sin(u * 2), 0.55); sm.rotation.set(0.25, 0, 0.8); sm.getObjectByName("mi")!.visible = false; T.badan(0.14).tatap([-0.9, 1.5, 2.4], 0.6).wajah({ senyum: 0.75 }); T.tangan("R", [-0.22, 1.245 + 0.03 * Math.sin(u * 2), 0.5], { jari: [0.72, 0.2, 0.55], telapak: [0.35, -0.85, 0.1], gaya: "jepit", siku: [-0.8, -0.55, -0.1] }).tangan("L", [0.17, 1.03, 0.52], { jari: [-0.4, 0.1, 0.9], telapak: [-0.8, 0.1, 0], gaya: "pegang" }); return kam([campur(1.15, 0.75, p), campur(1.85, 1.72, p), campur(-1.5, -1.2, p)], [-0.15, 1.18, 0.9], { fov: 42, fokus: 1.9, bukaan: 0.24 }); } },
  { a: 72.3, nama: "Cuma beli satu onigiri", lokasi: "konbini", main: (k) => { const { T, t, u, p, lev } = k, a = halus(0.1, 0.7, u); T.di(-0.05, 1.9, 0.05).berdiri(t).bicara(lev, t, 0.9); pegang(k, "R", "onigiri", [-0.12, campur(1.1, 1.38, a), 0.4], { rot: [0, 0.05, 0] }); T.tatap([0.1, 1.5, 4.4], 0.9).wajah({ senyum: 0.6, alisNaik: 0.3 }); T.tangan("L", [0.27, 1.36, 0.3], { w: halus(1.3, 1.7, u), jari: [-0.3, 0.95, 0.1], telapak: [0, 0, 1], gaya: "tunjuk" }); return kam([campur(0.3, 0.16, p), 1.42, campur(4.0, 3.65, p)], [-0.03, 1.32, 1.95], { fov: 33, bukaan: 0.42 }); } },
  { a: 75.15, nama: "Pulang penuh belanjaan", lokasi: "jalan", main: (k) => { const { T, u, L, p } = k, kz = L.scene.userData.konbini as number, d = u * 0.95, x = 7.4 - d; T.di(x, kz, -PI / 2).jalan(d, { langkah: 1.05, ayun: 0.1 }).badan(0.03, 0, Math.sin(u * 5) * 0.05); ([["kantong1", "L", 0.33, 0.07], ["kantong2", "L", 0.4, -0.1], ["kantong3", "R", -0.33, 0.07], ["kantong4", "R", -0.4, -0.1]] as [string, Sisi, number, number][]).forEach(([n, , bx, bz], i) => { const b = k.benda(n, T.akar); b.position.set(bx, 0.74, 0.06 + bz); b.rotation.set(Math.sin(u * 5 + i) * 0.12, PI / 2 + i * 0.2, Math.sin(u * 5 + i * 2) * 0.1); }); for (const s of ["L", "R"] as Sisi[]) { const g = s === "L" ? 1 : -1; T.tangan(s, [g * 0.34, 0.83, 0.04], { jari: [0, -1, 0.1], telapak: [-g, 0, 0], gaya: "kepal", siku: [g * 0.6, 0, -1] }); } T.tatap([x - 3, 1.45, kz + 0.5], 0.85).wajah({ alisDalam: 0.7, senyum: 0.55, lebar: 0.5 }); return kam([campur(2.4, 2.2, p), 1.1, kz + 0.55], [7.2, 1.18, kz], { fov: 36, fokus: x - 2.3, bukaan: 0.28 }); } },
  /* ---------------- 5. Transportasi ---------------- */
  { a: 77.55, nama: "Aula stasiun", lokasi: "stasiun", main: ({ T, u, p }) => { const d = u * 1.3, z = -6.6 + d; T.di(0, z, 0).jalan(d).tatap([0.6, 2.7, 0], 0.45).wajah({ senyum: 0.25 }); return kam([campur(-1.3, -0.75, p), campur(2.2, 1.55, p), z - campur(4.2, 3.2, p)], [0.1, 1.5, z + 2.5], { fov: 44, fokus: 3.6, bukaan: 0.12 }); } },
  { a: 79.95, nama: "Membaca peta jalur", lokasi: "stasiun", main: ({ T, t, u, p }) => { T.di(4.9, -7.5, PI / 2).berdiri(t).kepala(-0.16, Math.sin(u * 1.3) * 0.25).wajah({ alisDalam: 0.3, monyong: 0.3 }); const g = Math.sin(u * 1.6) * 0.18; T.tangan("R", [-0.22 + g * 0.6, 1.62 + g * 0.3, 0.5], { w: halus(0.1, 0.7, u), jari: [0.15, 0.35, 1], telapak: [0.5, -0.8, 0], gaya: "tunjuk", siku: [-0.7, -0.7, 0] }); return kam([campur(3.25, 3.5, p), 1.82, campur(-6.35, -6.5, p)], [6.8, 1.62, -7.7], { fov: 42, fokus: 3.2, bukaan: 0.12 }); } },
  { a: 82.35, nama: "Tap kartu di gerbang", lokasi: "stasiun", main: (k) => { const { T, u, L, p } = k, d = u < 1.5 ? 1.1 * halus(-0.9, 1.1, u) : 1.1 + halus(1.3, 4.1, u) * 2.6, z = -2.05 + d, j = jepit(Math.abs(u - 1.15) * -1.6 + 1.6); T.di(0, z, 0).jalan(d, { langkah: 1.15, w: 1 - 0.55 * puncak(0.5, 1, 1.4, 1.8, u) }); T.tangan("R", [-0.3, 1.06 - 0.04 * puncak(0.9, 1.1, 1.3, 1.5, u), 0.44], { w: puncak(0.1, 0.8, 1.5, 2.1, u), jari: [-0.1, -0.1, 1], telapak: [0, -1, 0.1], gaya: "jepit" }); const kt = k.benda("kartu", T.soket.R); kt.position.set(0, 0.05, 0.02); kt.rotation.set(0, 0, 0); T.kepala(0.2 * j).wajah({ senyum: 0.3 }); for (const g of L.scene.userData.daun as THREE.Group[]) g.children.forEach((c) => (c.rotation.y = c.userData.s * 1.45 * (g === L.scene.userData.daun[3] ? halus(1.15, 1.55, u) : 0))); return kam([campur(1.15, 0.9, p), campur(1.5, 1.42, p), campur(1.5, 2.6, halus(0.25, 1, p))], [-0.1, 1.08, z + 0.2], { fov: 42, bukaan: 0.24 }); } },
  { a: 86.0, nama: "Naik kereta", lokasi: "peron", main: ({ T, t, u, p, L }) => { L.scene.userData.kereta.position.z = 0; const d = u * 1.2, x = 0.75 - d; T.di(x, 0, -PI / 2).jalan(d, { langkah: 1.2 }).wajah({ senyum: 0.3 }); const o = figuran[0]; L.scene.add(o.akar); o.mulai().di(0.4, -2.9, -PI / 2).berdiri(t).selesai(t); return kam([campur(2.3, 1.5, p), 1.42, campur(3.2, 2.5, p)], [-0.9, 1.25, -0.1], { fov: 42, fokus: 3.2, bukaan: 0.18 }); } },
  { a: 87.5, nama: "Di dalam kereta", lokasi: "gerbong", main: ({ T, t, p }) => { const g = goyang(t * 1.6, 3) * 0.02; T.di(-0.28, 0, 0.35).berdiri(t).badan(0, 0, g); T.tangan("L", [0.05 * 0 + -0.3 * 0 + 0.0, 1.66, 0.12], { w: 0 }); T.tangan("R", [-0.28, 1.62, 0.04], { jari: [0, 1, 0.1], telapak: [0, 0.1, 1], gaya: "kepal", siku: [-1, -0.3, 0.2] }).tatap([1.6, 1.5, 1.2], 0.7).wajah({ senyum: 0.3 }); return kam([campur(0.5, 0.35, p), 1.5 + g * 0.2, campur(2.9, 2.6, p)], [-0.12, 1.28, 0], { fov: 42, bukaan: 0.22, roll: g * 0.3 }); } },
  { a: 89.5, nama: "Shibuya", lokasi: "shibuya", main: ({ T, u, p }) => { const d = u * 1.25; T.di(-1.6 + d, 0.6, PI / 2 + 0.1).jalan(d).tatap([4, 5, 9], 0.45).wajah({ senyum: 0.55 }); return kam([campur(1.5, 2.1, p), campur(1.35, 1.15, p), campur(5.6, 4.7, p)], [-1.15 + d * 0.8, 1.95, -0.6], { fov: 48, fokus: 6, bukaan: 0.1 }); } },
  { a: 91.15, nama: "Shinjuku malam", lokasi: "shinjuku", main: ({ T, u, p }) => { const d = u * 1.2, z = 9.5 - d; T.di(7.1, z, PI).jalan(d).tatap([3, 5, z - 9], 0.4).wajah({ senyum: 0.45 }); return kam([campur(5.5, 5.8, p), 1.0, z - campur(3.3, 2.8, p)], [7.0, 1.5, z + 0.3], { fov: 44, bukaan: 0.22 }); } },
  { a: 92.65, nama: "Salah naik kereta", lokasi: "gerbong", main: ({ T, t, u, p }) => { const k = halus(0.75, 1.0, u); T.di(-0.1, 0.1, 0.1).berdiri(t).tatap([campur(1.4, 0.1, k), 1.85, campur(0.9, 3, k)], 0.9).badan(-0.07 * k).bahu(0.12 * k).wajah({ melotot: 0.95 * k, buka: 0.5 * k * (1 - 0.3 * halus(1.6, 2.2, u)), alisNaik: 0.9 * k, alisDalam: 0.5 * k, senyum: 0.3 * (1 - k) }); T.tangan("R", [-0.19, 1.62, 0.1], { w: halus(0.95, 1.35, u), jari: [0.35, 0.9, -0.15], telapak: [0.8, 0.1, -0.5], gaya: "buka", siku: [-1, -0.3, 0.2] }); return kam([campur(0.15, 0.06, p), 1.55, campur(1.75, 1.15, halus(0.2, 0.75, p))], [-0.08, 1.52, 0.1], { fov: 33, bukaan: 0.4 }); } },
  /* ---------------- 6. Belanja ---------------- */
  { a: 95.2, nama: "Bagian paling berbahaya", lokasi: "akiba", main: ({ T, t, p, lev }) => { T.di(0.2, 2.2, 0).berdiri(t).bicara(lev, t).kepala(0.1).tatap([0.1, 1.25, 4], 0.7).wajah({ alisTurun: 0.85, sipit: 0.35 }); T.tangan("R", [-0.14, 1.3, 0.38], { w: halus(0.1, 0.35, p), jari: [0.25, 0.85, 0.5], telapak: [0.3, -0.2, 1], gaya: "tunjuk" }); return kam([campur(0.32, 0.18, p), campur(1.1, 1.3, p), campur(4.3, 3.35, halus(0, 1, p))], [0.18, 1.47, 2.2], { fov: 32, bukaan: 0.42 }); } },
  { a: 97.35, nama: "Akihabara!", lokasi: "akiba", main: ({ T, u, p }) => { const d = u * 1.15, z = 0.5 - d, r = puncak(0.1, 0.5, 1.6, 2.2, u); T.di(0.2, z, PI).jalan(d).kepala(-0.25, Math.sin(u * 1.5) * 0.5).wajah({ senyum: 0.8 }); for (const s of ["L", "R"] as Sisi[]) { const g = s === "L" ? 1 : -1; T.tangan(s, [g * 0.62, 1.55, 0.05], { w: r, jari: [g * 0.6, 0.8, 0.1], telapak: [-g * 0.2, 0.4, 0.9], gaya: "buka", siku: [g * 0.5, -1, -0.2] }); } const e = halus(-0.15, 1.1, p); return kam([campur(-0.5, 0.9, e), campur(0.45, 1.9, e), z + campur(3.2, 4.0, e)], [0.2, campur(2.7, 2.2, e), z - 5], { fov: 50, fokus: 3.6, bukaan: 0.1 }); } },
  { a: 101.3, nama: "Memegang figure", lokasi: "figur", main: (k) => { const { T, t, u, p } = k, b = halus(0.1, 0.9, u); T.di(-0.95, 0.1, campur(-PI / 2, -0.25, b)).berdiri(t); pegang(k, "R", "figur", [campur(-0.08, 0.0, b), campur(1.2, 1.17, b), campur(0.52, 0.36, b)], { rot: [0, 0.4 + Math.sin(u * 1.2) * 0.8, 0], dari: "bawah" }); T.kepala(0.16, 0.05).lirik(0, 0.18).wajah({ senyum: 0.7, melotot: 0.45, alisNaik: 0.6 }); return kam([campur(-0.55, -0.75, p), 1.45, campur(1.75, 1.42, p)], [-0.97, 1.33, 0.15], { fov: 36, bukaan: 0.4 }); } },
  { a: 103.95, nama: "Memutar gachapon", lokasi: "figur", main: (k) => { const { T, t, u, L, p } = k, pt = halus(0.6, 2.2, u); T.di(1.1, 0.14, PI / 2).berdiri(t).badan(0.16); T.tangan("L", [-0.0 + 0.24, 1.0, 0.45], { jari: [-0.1, 0.2, 1], telapak: [-0.4, -0.8, 0], gaya: "rileks" }); const kn = L.scene.userData.kenop as THREE.Object3D; kn.rotation.x = -pt * PI * 2; T.tanganDunia("R", [1.56, 1.285 + 0.01 * Math.sin(pt * PI * 2), 0.09], { jari: [0.25 + 0.3 * Math.sin(pt * PI * 2), 0.5 * Math.cos(pt * PI * 2) * 0.6 + 0.1, 0.85], telapak: [0.75, -0.5, 0.1], gaya: "jepit", siku: [-0.7, -0.8, 0] }); T.tatap([1.72, 1.28, 0.08], 0.8).wajah({ senyum: 0.6, alisNaik: 0.5 }); return kam([campur(0.75, 1.0, p), campur(1.55, 1.48, p), campur(1.75, 1.45, p)], [campur(1.3, 1.4, p), 1.36, 0.05], { fov: 42, fokus: campur(1.8, 1.5, p), bukaan: 0.3 }); } },
  { a: 106.0, nama: "Dapat kapsul", lokasi: "figur", main: (k) => { const { T, t, u, p } = k; T.di(0.3, 0.2, 0.15).berdiri(t); pegang(k, "R", "bola", [-0.06, 1.34 + Math.abs(Math.sin(u * 3.5)) * 0.03, 0.34], { rot: [u, 0, 0.4] }); T.tatap([0.28, 1.35, 0.6], 0.5).wajah({ senyum: 0.95, melotot: 0.5, alisNaik: 0.8, buka: 0.2 }); return kam([campur(0.5, 0.42, p), 1.48, 1.72], [0.28, 1.4, 0.2], { fov: 31, bukaan: 0.42 }); } },
  { a: 107.4, nama: "Ingin membeli semuanya", lokasi: "figur", main: (k) => { const { T, t, u, p } = k, a = halus(0, 0.5, u); T.di(0, 0.3, 0).berdiri(t).badan(-0.07, 0, Math.sin(u * 4) * 0.03); ([["kotakFigur1", -0.1, 0.95, 0.33, 0.1], ["kotakFigur2", 0.1, 0.95, 0.33, -0.1], ["kotakFigur3", 0.0, 1.2, 0.33, 0.05]] as [string, number, number, number, number][]).forEach(([n, x, y, z, r], i) => { const b = k.benda(n, T.akar); b.position.set(x, y + (1 - pegas(u * 2 - i * 0.25)) * 0.35, z); b.rotation.set(0, r, Math.sin(u * 5 + i) * 0.03); }); for (const s of ["L", "R"] as Sisi[]) { const g = s === "L" ? 1 : -1; T.tangan(s, [g * 0.2, 0.93, 0.3], { jari: [-g * 0.5, 0.05, 0.8], telapak: [-g * 0.3, 0.9, 0], gaya: "rileks", siku: [g * 0.7, -0.6, -0.4] }); } T.kepala(-0.08, Math.sin(u * 3) * 0.35, 0.08 * a).wajah({ melotot: 0.8, senyum: 0.9, alisNaik: 0.7, buka: 0.15 }); return kam([0.12, 1.3, campur(2.5, 2.15, p)], [0, 1.28, 0.3], { fov: 38, bukaan: 0.36 }); } },
  { a: 109.9, nama: "Vending machine dan jajanan", lokasi: "akiba", main: (k) => { const { T, t, u, p } = k, a = halus(1.3, 2.0, u), m = halus(2.2, 2.8, u); T.di(5.55, 3.55, campur(PI / 2 + 0.12, 0.15, a)).berdiri(t); if (a < 0.5) { T.tangan("R", [-0.05, 1.28, 0.5], { w: puncak(0, 0.5, 0.9, 1.3, u), jari: [0.1, 0.2, 1], telapak: [0.3, -0.9, 0], gaya: "tunjuk" }).tatap([6.4, 1.35, 3.6], 0.8); } else { T.kepala(0.06); const ml = mulut(T); pegang(k, "R", "taiyaki", [campur(-0.14, ml[0] - 0.05, m), campur(1.2, ml[1] - 0.005, m), campur(0.4, ml[2] + 0.035, m)], { rot: [0, 0.3, 0.2] }); pegang(k, "L", "minuman", [0.2, 1.12, 0.33], {}); T.wajah({ buka: 0.55 * puncak(2.5, 2.75, 2.85, 3.0, u), monyong: 0.3 * halus(2.9, 3.1, u) }); } T.wajah({ senyum: 0.6, alisNaik: 0.4 }); return kam([campur(4.1, 4.75, p), campur(1.35, 1.48, p), campur(5.9, 5.6, p)], [5.7, 1.28, 3.6], { fov: 42, bukaan: 0.28 }); } },
  { a: 113.3, nama: "Menimbang anggaran", lokasi: "figur", main: (k) => { const { T, t, u, lev, p } = k; T.di(-0.1, 0.4, 0.1).berdiri(t).bicara(lev, t, 0.85); pegang(k, "L", "figur", [0.2, 1.16, 0.36], { rot: [0, -0.2, 0], dari: "bawah" }); const d = pegang(k, "R", "dompet", [-0.19, 1.16, 0.35], { rot: [-0.2, PI + 0.3, 0] }); d.userData.uang.visible = true; d.userData.uang.position.y = 0; const a = Math.sin(u * 1.35); T.kepala(0.14, a * 0.34, a * 0.05).lirik(a * 0.25, 0.1).wajah({ alisDalam: 0.5, alisTurun: 0.2 }); return kam([campur(0.45, 0.1, p), 1.42, campur(2.25, 1.95, p)], [-0.06, 1.28, 0.42], { fov: 36, bukaan: 0.38 }); } },
  { a: 118.1, nama: "Harga figure bikin kaget", lokasi: "figur", main: (k) => { const { T, t, u, p } = k, s = halus(1.05, 1.35, u), m = halus(2.2, 2.9, u); T.di(-0.15, 0.4, 0.08).berdiri(t); const f = pegang(k, "R", "figur", [campur(-0.08, -0.22, m), campur(1.26, 1.12, m), 0.38], { rot: [0, 0.2, 0], dari: "bawah" }); void f; const h = k.benda("hargaFigur", T.akar); h.position.set(campur(-0.08, -0.22, m), campur(1.235, 1.095, m), 0.475); h.rotation.set(-0.1, 0, Math.sin(u * 6) * 0.05); if (m > 0.02) { const d = k.benda("dompet", T.akar); d.userData.uang.visible = false; d.position.set(0.06, campur(0.55, 1.17, m), 0.24); d.rotation.set(-0.2, PI, 0.15); d.scale.setScalar(0.95); } T.tangan("L", [0.13, 1.14, 0.2], { w: m, jari: [-0.8, 0.45, 0.25], telapak: [-0.2, 0, -1], gaya: "pegang" }); T.badan(-0.09 * s).kepala(0.18 * (1 - s) + 0.05, -0.08, 0.06 * m).lirik(-0.05, 0.15).wajah({ senyum: 0.6 * (1 - s), melotot: 0.95 * s * (1 - 0.5 * m), alisNaik: 0.8 * s, alisDalam: 0.9 * m, buka: 0.5 * puncak(1.05, 1.3, 2.1, 2.6, u), cemberut: 0.75 * m }); const z = halus(0.9, 1.5, u); return kam([campur(-0.16, 0.02, z), campur(1.4, 1.46, z), campur(1.45, campur(1.85, 2.05, p), z)], [campur(-0.24, -0.13, z), campur(1.3, 1.34, z), 0.5], { fov: campur(24, 34, z), fokus: campur(0.62, campur(1.45, 1.62, p), z), bukaan: 0.36 }); } },
  /* ---------------- 7. Tantangan dan hitungan ---------------- */
  { a: 121.95, nama: "Berjalan sendirian", lokasi: "hujan", main: (k) => { const { T, u, p } = k, d = u * 1.0, z = 9.4 - d; T.di(5.3, z, PI).jalan(d, { langkah: 1.2, ayun: 0.6 }).kepala(0.12).wajah({ cemberut: 0.25, alisDalam: 0.3 }); const py = k.benda("payung", T.akar); py.position.set(-0.11, 1.08, 0.22); py.rotation.set(0.05, 0, 0.03); T.tangan("R", [-0.16, 1.11, 0.16], { jari: [0.5, 0.15, 0.8], telapak: [0.9, 0, -0.3], gaya: "kepal", siku: [-0.5, -1, -0.2] }); return kam([campur(3.1, 3.6, p), campur(1.9, 1.5, p), z - campur(4.9, 4.1, p)], [5.3, 1.25, z], { fov: 38, bukaan: 0.24 }); } },
  { a: 125.4, nama: "Bingung membaca papan", lokasi: "stasiun", main: ({ T, t, u, p }) => { T.di(-0.4, -2.9, 0.1).berdiri(t).kepala(-0.3, 0.25 * Math.sin(u * 2.3), 0.14).wajah({ alisTurun: 0.5, alisDalam: 0.5, sipit: 0.35, monyong: 0.3 }); T.tangan("R", [-0.17, 1.63, -0.02], { w: halus(0.1, 0.5, u), jari: [0.5, 0.7, -0.5], telapak: [0.6, -0.3, -0.5], gaya: "rileks", siku: [-1, -0.1, 0.2] }); return kam([campur(0.35, 0.2, p), 1.3, -4.75], [-0.45, 2.05, -1.6], { fov: 44, fokus: 2.0, bukaan: 0.1 }); } },
  { a: 127.0, nama: "Cuaca hujan", lokasi: "hujan", main: (k) => { const { T, t, p } = k; T.di(5.2, 2.5, 0.3).berdiri(t).kepala(-0.24, -0.2).lirik(-0.1, -0.2).wajah({ alisDalam: 0.5, cemberut: 0.3 }); const py = k.benda("payung", T.akar); py.position.set(-0.13, 1.13, 0.16); py.rotation.set(0.08, 0, 0.1); T.tangan("R", [-0.17, 1.15, 0.1], { jari: [0.5, 0.15, 0.8], telapak: [0.9, 0, -0.3], gaya: "kepal", siku: [-0.5, -1, -0.2] }).tangan("L", [0.3, 1.25, 0.48], { jari: [0.1, 0.1, 1], telapak: [0, 1, 0], gaya: "buka" }); return kam([campur(4.3, 4.45, p), 1.38, campur(4.75, 4.5, p)], [5.25, 1.45, 2.5], { fov: 36, bukaan: 0.34 }); } },
  { a: 128.35, nama: "Budaya yang berbeda", lokasi: "jalan", main: ({ T, t, u, p, L }) => { const a = figuran[6], b = figuran[1], s = puncak(0.1, 0.7, 1.0, 1.6, u); L.scene.add(a.akar, b.akar); T.di(6.2, 3.1, PI + 0.25).berdiri(t).tatap([5.6, 1.3, 0.8], 0.6).wajah({ alisNaik: 0.4, senyum: 0.2 }); a.mulai().di(4.65, 0.5, PI / 2).berdiri(t).badan(0.95 * s).panggul(0, 0, -0.07 * s, 0.12 * s).kepala(0.15 * s).selesai(t); b.mulai().di(5.75, 0.5, -PI / 2).berdiri(t).badan(0.8 * puncak(0.25, 0.85, 1.05, 1.7, u)).kepala(0.1).selesai(t); return kam([campur(4.6, 4.8, p), 1.62, 5.6], [5.42, 1.2, 0.6], { fov: 42, fokus: 4.8, bukaan: 0.28 }); } },
  { a: 129.9, nama: "Duduk sendirian", lokasi: "taman", main: ({ T, t, p }) => { T.di(-0.35, 0.05, 0).duduk(0.44, t).badan(0.16).kepala(0.24, 0.1).wajah({ alisDalam: 0.6, cemberut: 0.25 }); for (const s of ["L", "R"] as Sisi[]) { const g = s === "L" ? 1 : -1; T.tangan(s, [g * 0.045, 0.68, 0.42], { jari: [-g * 0.5, -0.2, 0.8], telapak: [-g * 0.85, 0.1, 0], gaya: "pegang" }); } const e = halus(-0.2, 1.2, p); return kam([campur(0.9, 1.7, e), campur(1.25, 1.5, e), campur(3.0, 4.6, e)], [campur(-0.25, 0.15, e), campur(0.95, 1.15, e), 0], { fov: 38, bukaan: 0.24 }); } },
  { a: 133.0, nama: "Menghormati antrean", lokasi: "peron", main: ({ T, t, p, L }) => { L.scene.userData.kereta.position.z = -60; [[6, 0.35], [2, 1.15], [5, 2.75], [7, 3.55]].forEach(([i, x]) => { const o = figuran[i]; L.scene.add(o.akar); o.mulai().di(x, 1.0, -PI / 2).berdiri(t).selesai(t); }); T.di(1.95, 1.0, -PI / 2).berdiri(t).tatap([-1, 1.5, campur(1, 3.4, halus(0.3, 0.8, p))], 0.5).wajah({ senyum: 0.35 }); return kam([campur(0.3, 1.0, p), 1.5, campur(5.0, 4.5, p)], [1.7, 1.25, 1.0], { fov: 40, bukaan: 0.22 }); } },
  { a: 135.95, nama: "Sekarang kita hitung", lokasi: "kamar", main: (k) => { const { T, t, u, p, lev } = k; T.duduk(0.47, t).bicara(lev, t, 0.5); k.benda("mejaUang"); const kt = k.benda("kertas"); kt.position.set(0.05, 0.748, 0.62); kt.rotation.y = PI + 0.08; const pn = k.benda("pena", T.akar), tx = -0.02 + 0.09 * (((u * 0.7) % 1) - 0.5) * -1, tz = 0.58 + 0.008 * Math.sin(u * 22); pn.position.set(tx - 0.012, 0.825, tz - 0.01); pn.rotation.set(-0.5, 0, 0.45); T.badan(0.14).kepala(0.32).lirik(0, 0.25).tangan("R", [tx - 0.075, 0.835, tz - 0.095], { jari: [0.5, -0.35, 0.75], telapak: [0.5, -0.7, -0.1], gaya: "jepit" }).tangan("L", [0.22, 0.79, 0.52], { jari: [-0.5, -0.05, 0.9], telapak: [0, -1, 0], gaya: "rileks" }).wajah({ alisTurun: 0.35 }); return kam([campur(-0.95, -0.6, p), campur(1.75, 1.6, p), campur(1.95, 2.05, p)], [0.02, 0.98, 0.35], { fov: 36, bukaan: 0.28 }); } },
  { a: 141.95, nama: "Dana darurat disisihkan", lokasi: "kamar", main: (k) => { const { T, t, u, p } = k, g = halus(0.3, 1.5, u); T.duduk(0.47, t).badan(0.1).kepala(0.34, -0.15 * g).lirik(0, 0.22); const m = k.benda("mejaUang"); void m; const b = k.benda("bendelDarurat"); b.position.set(campur(0.06, -0.22, g), 0.746, campur(0.6, 0.6, g)); b.rotation.y = g * 0.4; T.tangan("R", [campur(0.01, -0.26, g), 0.815, 0.49], { w: 1 - halus(1.7, 2.4, u), jari: [0.1, -0.2, 1], telapak: [0, -1, 0], gaya: "rileks" }); k.benda("mejaYen").position.y = halus(3.0, 3.4, u) > 0.5 ? 0 : -5; T.tangan("L", [0.24, 0.8, 0.56], { jari: [-0.3, -0.05, 1], telapak: [0, -1, 0] }); T.wajah({ senyum: 0.25 * halus(2.5, 3.5, u), alisNaik: 0.3 }); return kam([campur(0.65, 0.35, p), campur(1.55, 1.68, p), campur(2.0, 1.85, p)], [0, 0.95, 0.45], { fov: 42, bukaan: 0.28 }); } },
  { a: 148.75, nama: "Gaya hemat", lokasi: "konbini", main: (k) => { const { T, t, u, p } = k; T.di(-2.55, 0.6, -0.55).berdiri(t); pegang(k, "R", "onigiri", [-0.1, 1.25, 0.38], { rot: [0, 0.2, 0] }); T.tatap([-2.4, 1.5, 3], 0.75).wajah({ senyum: 0.6 }); const jp = halus(1.5, 2.1, u); T.tangan("L", [0.22, 1.18, 0.36], { w: jp, jari: [-0.55, 0.35, 0.5], telapak: [-0.75, 0, 0.2], gaya: "kepal" }); return kam([campur(-2.0, -2.35, p), 1.4, campur(3.3, 2.95, p)], [-2.55, 1.22, 0.6], { fov: 38, bukaan: 0.38 }); } },
  { a: 154.95, nama: "Gaya santai", lokasi: "shibuya", main: (k) => { const { T, u, p } = k, d = u * 1.15, x = -5.2 + d; T.di(x, 6.9 - 0 * d, PI / 2).jalan(d).tatap([x + 3.5, 1.9, 9], 0.5).wajah({ senyum: 0.8 }); pegang(k, "L", "minuman", [0.2, 1.16, 0.34]); return kam([x + campur(2.3, 1.7, p), 1.35, campur(10.2, 9.7, p)], [x + 0.35, 1.45, 6.4], { fov: 42, bukaan: 0.22 }); } },
  { a: 160.25, nama: "Tiket dan visa belum termasuk", lokasi: "kamar", main: (k) => { const { T, t, u, p, lev } = k; T.duduk(0.47, t).bicara(lev, t, 0.8); const tk = k.benda("tiket"); tk.position.set(0.02, 0.747, 0.68); tk.rotation.y = PI + 0.1; k.benda("mejaUang"); const g = halus(0.2, 0.8, u); T.tangan("R", [-0.06, 0.86, 0.56], { w: g, jari: [0.25, -0.5, 0.85], telapak: [0.2, -0.8, -0.3], gaya: "tunjuk" }).tangan("L", [0.24, 0.79, 0.52], { jari: [-0.4, -0.05, 1], telapak: [0, -1, 0] }); const l = halus(2.4, 3.2, u); T.badan(0.08).kepala(0.3 * (1 - l)).wajah({ alisTurun: 0.3, alisDalam: 0.2 }); if (l > 0) T.tatap([0.1, 1.45, 2.4], 0.9 * l); return kam([campur(0.25, 0.1, l), campur(1.62, 1.42, l), campur(1.42, 1.95, l)], [0.02, campur(0.78, 1.12, l), campur(0.62, 0.3, l)], { fov: campur(30, 33, l), bukaan: 0.3 + p * 0 }); } },
  { a: 166.65, nama: "Melihat uangnya lagi", lokasi: "kamar", main: (k) => { const { T, t, u, p, lev } = k; T.duduk(0.47, t).bicara(lev, t, 0.45); pegang(k, "L", "kipasYen", [0.12, 1.12, 0.38], { rot: [-0.3, PI, 0.1] }); k.benda("mejaUang"); T.badan(0.06).kepala(0.18, 0.12, 0.05); const ml = mulut(T); T.tangan("R", [ml[0] - 0.06, ml[1] - 0.15, ml[2] + 0.01], { w: halus(0.6, 1.4, u), jari: [0.35, 0.95, 0.05], telapak: [0.5, 0.1, -0.85], gaya: "kepal", siku: [-0.5, -1, 0.3] }).lirik(0.12, 0.2).wajah({ alisDalam: 0.5, monyong: 0.35 }); const e = halus(-0.1, 1.1, p); return kam([campur(-0.15, -0.95, e), campur(1.4, 1.75, e), campur(1.5, 2.9, e)], [0.02, campur(1.22, 1.05, e), 0.2], { fov: 36, bukaan: 0.32 }); } },
  /* ---------------- 8. Penutup ---------------- */
  { a: 171.75, nama: "Kalau suatu hari ke Jepang", lokasi: "jalanSenja", main: ({ T, t, u, p, L, lev }) => { const kz = L.scene.userData.konbini as number, d = u * 1.15, z = kz + 6.2 - d; T.di(5.4, z, PI).jalan(d, { ayun: 0.9 }).bicara(lev, t, 0.85).tatap([4.9, 1.5, z - 4], 0.8).wajah({ senyum: 0.3 }); return kam([campur(4.3, 4.75, p), campur(1.25, 1.42, p), z - campur(3.6, 2.7, p)], [5.4, 1.25, z], { fov: 38, bukaan: 0.28 }); } },
  { a: 176.95, nama: "Berhenti di minimarket", lokasi: "jalanSenja", main: ({ T, t, u, p, L, lev }) => { const kz = L.scene.userData.konbini as number, s = halus(0.3, 1.2, u); T.di(5.2, kz + 0.3, campur(PI, PI / 2, s)).berdiri(t).bicara(lev, t, 0.6).tatap([7.5, 1.6 + Math.sin(u) * 0.3, kz - 0.5], 0.6).wajah({ senyum: 0.25, alisNaik: 0.3 }); T.tangan("L", [0.18, 1.0, 0.18], { w: puncak(1.4, 2, 3, 3.5, u), jari: [-0.4, -0.2, 0.9], telapak: [-0.5, -0.5, -0.5], gaya: "rileks" }); return kam([campur(1.7, 2.6, p), campur(1.1, 1.35, p), kz + campur(3.6, 2.6, p)], [6.1, 1.5, kz], { fov: 42, fokus: 3.6, bukaan: 0.18 }); } },
  { a: 180.25, nama: "Menghitung harga onigiri", lokasi: "konbini", main: (k) => { const { T, t, u, p } = k, w = halus(1.5, 2.0, u), s = halus(2.3, 2.9, u); T.di(-2.6, 0.3, -0.15).berdiri(t); pegang(k, "R", "onigiri", [campur(-0.04, -0.17, w), campur(1.3, 1.24, w), 0.36], { rot: [0, 0.1, 0] }); const h = k.benda("hargaOnigiri", T.akar); h.position.set(campur(-0.03, -0.16, w), campur(1.338, 1.278, w), 0.39); h.rotation.set(-0.12, 0.1, 0.06); if (w > 0.02) { const d = pegang(k, "L", "dompet", [0.17, campur(0.98, 1.14, w), 0.34], { rot: [-0.3, PI - 0.3, 0], w }); d.userData.uang.visible = true; d.userData.uang.position.y = -0.035; } T.kepala(0.2 * (1 - s * 0.7), campur(-0.08, 0.16, w) * (1 - s), 0.05).lirik(campur(-0.1, 0.2, w) * (1 - s), 0.2 * (1 - s)).wajah({ sipit: 0.4 * (1 - w), alisTurun: 0.4 * (1 - w), alisDalam: 0.5 * w * (1 - s), senyum: 0.75 * s }); return kam([campur(-2.55, -2.4, p), 1.45, campur(1.5, 2.0, halus(0.15, 0.7, p))], [-2.62, campur(1.34, 1.33, p), 0.45], { fov: campur(28, 34, p), fokus: campur(0.85, 1.6, halus(0.15, 0.7, p)), bukaan: 0.38 }); } },
  { a: 183.35, nama: "Semoga kalian juga ke sini", lokasi: "teras", main: ({ T, u, p }) => { const d = u * 0.95, z = 2.9 - d; T.di(-0.2, z, PI).jalan(d, { langkah: 1.2 }).kepala(-0.05, 0.25 * Math.sin(u * 0.9)); const e = halus(-0.1, 1.1, p); return kam([campur(0.9, 0.35, e), campur(1.25, 1.9, e), z + campur(2.6, 3.3, e)], [-0.1, campur(1.5, 1.7, e), z - 4], { fov: 44, fokus: 3, bukaan: 0.1 }); } },
  { a: 186.65, nama: "Like, follow, komentar", lokasi: "teras", main: ({ T, t, u, p, lev }) => { const pt = halus(0, 0.9, u); T.di(-0.1, -1.4, campur(PI * 0.55, 0.05, pt)).berdiri(t).bicara(lev, t).tatap([0.1, 1.5, 2], 0.9).wajah({ senyum: 0.5 }); T.tangan("R", [-0.2, 1.24, 0.34], { w: puncak(0.6, 1.0, 1.5, 1.9, u), jari: [0.5, 0.3, 0.7], telapak: [0.9, 0, -0.2], gaya: "kepal" }); gestur(T, t, 0.85 * halus(1.5, 2.1, u)); return kam([campur(0.5, 0.15, p), 1.42, campur(1.25, 1.0, p)], [-0.08, 1.3, -1.4], { fov: 35, bukaan: 0.2 }); } },
  { a: 189.85, nama: "Menurut kalian cukup nggak?", lokasi: "teras", main: ({ T, t, u, p, lev }) => { T.di(-0.1, -1.4, 0.05).berdiri(t).bicara(lev, t, 1 - 0.8 * halus(3.3, 4.6, u)).tatap([0.05, 1.5 + p * 2, 4], 0.85).wajah({ senyum: 0.5 + 0.35 * halus(1.6, 2.4, u), alisNaik: 0.25 }); const l = halus(1.7, 2.3, u), a = Math.sin(u * 10); gestur(T, t, 0.85 * (1 - l)); T.tangan("R", [-0.34 + a * 0.05 * l, 1.66, 0.14], { w: l, jari: [a * 0.38, 1, 0.1], telapak: [0, 0, 1], gaya: "buka", siku: [-0.8, -0.8, 0] }); const e = Math.pow(halus(0.25, 1.25, p), 1.7), e2 = halus(0.55, 1.3, p); return kam([campur(0.15, 2.2, e), campur(1.42, 5.6, e), campur(1.0, 13.5, e)], [-0.08 + e * 0, campur(1.52, 2.8, e) + e2 * 2, -1.4 - e2 * 14], { fov: campur(35, 46, e), fokus: campur(2.4, 15.2, e), bukaan: 0.2 * (1 - e) }); } },
];
BENDA.uap = () => awanUap(6, 0.06, 0xfff2e0, 0.3); BENDA.bendelDarurat = () => bendel("rp");

/* ================================================================== */
/* 8. ANGKA DAN TEKS DI LAYAR                                           */
/* ================================================================== */

type Grafis = { a: number; b: number; dasar?: number; gambar: (g: CanvasRenderingContext2D, u: number, sisa: number) => void };
const HURUF = "'Plus Jakarta Sans',sans-serif", KUNING = "#ffd470", PUTIH = "#ffffff";
const tulis = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, o: { c?: string; a?: number; tebal?: number; rata?: CanvasTextAlign; maks?: number } = {}) => {
  g.save(); g.globalAlpha *= jepit(o.a ?? 1); g.font = `${o.tebal ?? 800} ${px}px ${HURUF}`; g.textAlign = o.rata ?? "center"; g.textBaseline = "alphabetic"; if (o.maks) { const w = g.measureText(s).width; if (w > o.maks) g.font = `${o.tebal ?? 800} ${(px * o.maks) / w}px ${HURUF}`; }
  g.shadowColor = "rgba(8,10,18,.62)"; g.shadowBlur = px * 0.3; g.shadowOffsetY = px * 0.045; g.fillStyle = o.c ?? PUTIH; g.fillText(s, x, y); g.shadowBlur = px * 0.08; g.fillText(s, x, y); g.restore();
};
/** Gelapkan lembut bagian atas supaya angka terbaca di atas gambar terang. */
const teduh = (g: CanvasRenderingContext2D, a: number, y0 = 150, y1 = 780) => { const q = g.createLinearGradient(0, y0 - 150, 0, y1); q.addColorStop(0, `rgba(10,12,22,${0.3 * a})`); q.addColorStop(0.55, `rgba(10,12,22,${0.34 * a})`); q.addColorStop(1, "rgba(10,12,22,0)"); g.fillStyle = q; g.fillRect(0, 0, LEBAR, y1); };
const masuk = (u: number, d = 0) => halus(d, d + 0.45, u);
/** Label kecil di atas, angka besar di bawahnya. */
const angka = (g: CanvasRenderingContext2D, u: number, sisa: number, label: string, nilai: string, o: { y?: number; c?: string; d?: number; px?: number } = {}) => { const d = o.d ?? 0, k = masuk(u, d) * halus(0, 0.3, sisa), y = o.y ?? 400, n = pegas(u - d); tulis(g, label, 540, y + 24 - (o.px ?? 122) * 0.98 + (1 - n) * 26, 50, { a: k, tebal: 500 }); tulis(g, nilai, 540, y + 24 + (1 - n) * 50, o.px ?? 122, { a: k, c: o.c ?? KUNING, maks: 960 }); };
const balok = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string, a = 1) => { if (w <= 0) return; g.save(); g.globalAlpha *= a; g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, Math.min(h / 2, 14, w / 2)); g.fill(); g.restore(); };

const GRAFIS: Grafis[] = [
  { a: 1.45, b: 4.3, gambar: (g, u, s) => { teduh(g, halus(0, 0.4, u) * halus(0, 0.3, s)); angka(g, u, s, "Kalau gue punya", "Rp20 juta", { px: 168, y: 430 }); tulis(g, "di Jepang?", 540, 540 + (1 - pegas(u - 0.5)) * 30, 74, { a: masuk(u, 0.5) * halus(0, 0.3, s) }); } },
  { a: 7.55, b: 9.55, gambar: (g, u, s) => { const dua = u > 1.07; angka(g, dua ? u - 1.07 : u, dua ? s : 1.07 - u, "Bertahan", dua ? "2 minggu?" : "1 minggu?", { y: 380, px: 140 }); } },
  { a: 10.5, b: 14.7, gambar: (g, u, s) => { teduh(g, halus(0, 0.4, u) * halus(0, 0.3, s)); angka(g, u, s, "Modal di dompet", rupiah(20e6 * halus(0.1, 1.5, u)), { y: 400 }); } },
  { a: 23.7, b: 31.3, dasar: 690, gambar: (g, u, s) => { const k = halus(0, 0.3, s), b = halus(3.6, 4.4, u); teduh(g, halus(0, 0.4, u) * k, 150, 900); angka(g, u, s, "¥1 kira-kira Rp114", rupiah(20e6 * halus(0.2, 2.6, u)), { y: 360, px: 112, c: PUTIH }); tulis(g, "≈", 540, 500, 88, { a: b * k }); tulis(g, yen(175000 * halus(3.7, 5.4, u)), 540, 656 + (1 - pegas(u - 3.7)) * 40, 168, { a: b * k, c: KUNING, maks: 960 }); } },
  { a: 43.3, b: 47.0, gambar: (g, u, s) => { teduh(g, halus(0, 0.4, u) * halus(0, 0.3, s)); angka(g, u, s, "Hostel atau hotel kapsul, per malam", "¥3.000–6.000", { y: 390 }); } },
  { a: 47.4, b: 55.7, dasar: 700, gambar: (g, u, s) => { const k = halus(0, 0.3, s); teduh(g, halus(0, 0.4, u) * k, 150, 860); angka(g, u, s, "Rata-rata per malam", "¥4.000", { y: 360, px: 104, c: PUTIH }); const n = jepit((u - 1.7) / 1.9) * 10, i = Math.floor(n); for (let j = 0; j < 10; j++) balok(g, 171 + j * 75, 440, 62, 26, j < n ? KUNING : "rgba(255,255,255,.3)", k * masuk(u, 1.4)); tulis(g, `${i} malam`, 540, 540, 52, { a: k * masuk(u, 1.5), tebal: 500 }); tulis(g, yen(4000 * i), 540, 666, 128, { a: k * masuk(u, 1.6), c: KUNING }); } },
  { a: 68.5, b: 72.2, gambar: (g, u, s) => { teduh(g, halus(0, 0.4, u) * halus(0, 0.3, s)); angka(g, u, s, "Makan per hari", "¥2.000–3.500", { y: 400 }); } },
  { a: 82.6, b: 86.2, gambar: (g, u, s) => { teduh(g, halus(0, 0.4, u) * halus(0, 0.3, s)); angka(g, u, s, "Transportasi per hari", "¥800–1.500", { y: 400 }); } },
  { a: 89.65, b: 91.1, gambar: (g, u, s) => angka(g, u, s, "Hari ini", "Shibuya", { y: 380, px: 140, c: PUTIH }) },
  { a: 91.25, b: 92.6, gambar: (g, u, s) => angka(g, u, s, "Besok", "Shinjuku", { y: 380, px: 140, c: PUTIH }) },
  { a: 114.6, b: 118.2, gambar: (g, u, s) => { teduh(g, halus(0, 0.4, u) * halus(0, 0.3, s)); angka(g, u, s, "Batas belanja dan hiburan", "¥15.000–20.000", { y: 400 }); } },
  { a: 137.4, b: 148.7, dasar: 740, gambar: (g, u, s) => { // 20 juta dibagi: darurat 2, sisa 18
    const k = halus(0, 0.3, s), X = 90, W = 900, c = halus(2.2, 3.1, u), j = c * 26, r = halus(4.7, 5.5, u), e = halus(7.0, 7.8, u); teduh(g, halus(0, 0.4, u) * k, 150, 1000);
    tulis(g, "Modal awal", X, 262, 46, { a: k * masuk(u), rata: "left", tebal: 500 }); tulis(g, "Rp20.000.000", X + W, 266, 66, { a: k * masuk(u), rata: "right" }); const m = halus(0.2, 1.2, u);
    balok(g, X, 300, (W * 0.9 - j / 2) * m, 44, KUNING, k); balok(g, X + W * 0.9 + j / 2, 300, Math.max(0, (W * m - W * 0.9) * 1 - j / 2), 44, c > 0.05 ? "#ff7d66" : KUNING, k);
    tulis(g, "Dana darurat", X, 430, 46, { a: k * c, rata: "left", tebal: 500 }); tulis(g, "− Rp2.000.000", X + W, 434, 66, { a: k * c, rata: "right", c: "#ff9a86" }); tulis(g, "Sisa anggaran", X, 540, 46, { a: k * r, rata: "left", tebal: 500 }); tulis(g, rupiah(campur(20e6, 18e6, r)), X + W, 544, 66, { a: k * r, rata: "right" }); tulis(g, `≈ ${yen(158000 * halus(7.0, 8.6, u))}`, 540, 716 + (1 - pegas(u - 7)) * 40, 150, { a: k * e, c: KUNING }); } },
  ...([["Gaya hemat", 16, 19, 149.3, 154.8, KUNING], ["Lebih santai", 12, 15, 155.3, 160.1, "#9fe3ff"]] as [string, number, number, number, number, string][]).map(([l, n0, n1, a, b, c]) => ({ a, b, dasar: 610, gambar: (g: CanvasRenderingContext2D, u: number, s: number) => { const k = halus(0, 0.3, s), n = jepit((u - 0.3) / 2.2) * n1; teduh(g, halus(0, 0.4, u) * k, 150, 860); angka(g, u, s, l, `${n0}–${n1} hari`, { y: 400, px: 150, c }); for (let j = 0; j < 20; j++) balok(g, 145 + (j % 10) * 80, 480 + Math.floor(j / 10) * 62, 66, 46, j < n ? c : "rgba(255,255,255,.24)", k * masuk(u, 0.15) * (j < n && j >= n0 ? 0.62 : 1)); } })),
  { a: 161.2, b: 166.4, dasar: 560, gambar: (g, u, s) => { const k = halus(0, 0.3, s); teduh(g, halus(0, 0.4, u) * k); tulis(g, "Belum termasuk", 540, 330, 60, { a: k * masuk(u), tebal: 500 }); tulis(g, "tiket pesawat PP", 540, 430, 92, { a: k * masuk(u, 0.5), c: KUNING }); tulis(g, "dan visa", 540, 530, 92, { a: k * masuk(u, 2.1), c: KUNING }); } },
  { a: 190.1, b: 999, gambar: (g, u) => { const A = halus(0.1, 0.7, u); teduh(g, A, 150, 900); const n = pegas(u - 0.1), m = halus(2.6, 3.2, u); tulis(g, "Rp20 juta di Jepang", 540, 330 + (1 - n) * 40, 94, { a: A, maks: 960 }); tulis(g, "cukup berapa hari?", 540, 446 + (1 - pegas(u - 0.5)) * 40, 94, { a: masuk(u, 0.5), c: KUNING, maks: 960 }); tulis(g, "Menurut lo, cukup nggak?", 540, 572 + (1 - pegas(u - 2.6)) * 30, 66, { a: m }); } },
];

/* ================================================================== */
/* 9. FILM: satu fungsi gambar(t) untuk pratinjau dan ekspor            */
/* ================================================================== */

const DURASI_ASLI = 195.05;
/** Awal tiap bagian pada narasi asli (detik), di tengah jeda antarbagian. */
const BAGIAN = [
  { judul: "Pembuka", a: 0 }, { judul: "Uang dan kurs", a: 21.8 }, { judul: "Tempat tinggal", a: 38.1 }, { judul: "Makanan", a: 56.05 },
  { judul: "Transportasi", a: 77.55 }, { judul: "Godaan belanja", a: 95.2 }, { judul: "Tantangan dan hitungan", a: 121.95 }, { judul: "Penutup", a: 171.75 },
];
const akhirBagian = (i: number) => BAGIAN[i + 1]?.a ?? DURASI_ASLI;
const SILANG = 0.4; // lama larut antarbagian

/** Keras-lembut suara per 1/60 detik, dipakai untuk gerak mulut. */
const amplop = (b: AudioBuffer) => {
  const d = b.getChannelData(0), n = Math.ceil(b.duration * 60), o = new Float32Array(n), s = b.sampleRate / 60; let m = 0;
  for (let i = 0; i < n; i++) { let e = 0; const a = Math.floor(i * s), z = Math.min(d.length, Math.floor((i + 1) * s)); for (let j = a; j < z; j++) e += d[j] * d[j]; o[i] = Math.sqrt(e / Math.max(1, z - a)); m = Math.max(m, o[i]); }
  const q = o.slice(); for (let i = 0; i < n; i++) { let s2 = 0, w = 0; for (let j = -3; j <= 3; j++) { const c = 4 - Math.abs(j); s2 += (o[i + j] ?? 0) * c; w += c; } q[i] = jepit(Math.pow(s2 / w / (m || 1), 0.6) * 1.5 - 0.15); } return q;
};

const SEMUA_HURUF_JEPANG = "〜いうえおかきぎくごさたちっつにのばぷまみめらりんアィイェオカガギクケゲコサスソチッテトドニハパビフプホマムメャュョラリルレン・ー万上中乳京人作具円出原口古司味品営噌図塩壱売夏大子定室容宿寿居屋川巻弁当抹文新方旅日時替最本東梅業気水池油浅渋焼版牛玉珈琲生発祭秋終線美肉花茶草菓葉薬街袋計谷路酒醤野限電静面食餃鮭麺";
const KUNCI: Partial<Record<NamaLokasi, [number, number]>> = { jalan: [0xfff0dc, 0.7], jalanSenja: [0xffe6cc, 1.2], teras: [0xffead6, 1.1], hujan: [0xeaf0f8, 1.1], shibuya: [0xfff2e2, 0.7], shinjuku: [0xffe6d4, 0.8], akiba: [0xfff0ea, 1.3], kamar: [0xffe2c4, 0.9], kapsul: [0xffdcb0, 0.8], konbini: [0xffffff, 0.35], ramen: [0xffe4c8, 0.8], stasiun: [0xf6f8ff, 0.5], peron: [0xfff2e0, 0.6], gerbong: [0xfff4e4, 0.5], figur: [0xffeef4, 0.5], taman: [0xffe4cc, 0.9] };
const MODEL_WARGA = [0, 1, 2, 3, 4, 5, 0, 1, 2, 3];

type AturKamera = { jarak: number; geser: number; tinggi: number; fov: number };

class Film {
  studio: Studio; tokoh!: Orang;
  private gl = document.createElement("canvas");
  private lokasi = new Map<NamaLokasi, Lokasi>(); private barang = new Map<string, THREE.Object3D>();
  /** Keras suara pada waktu narasi asli. */
  keras: (t: number) => number = () => 0;
  /** Penyesuaian kamera per bidikan dari panel kamera. */
  atur: Record<number, AturKamera> = {};
  constructor(w: number, h: number) { this.studio = new Studio(this.gl, w, h); }
  async siap(kabar: (s: string) => void = () => {}) {
    await Promise.all(["800 40px 'Plus Jakarta Sans'", "500 40px 'Plus Jakarta Sans'"].map((f) => document.fonts.load(f, "Rp¥0–≈")).concat(["700 40px 'Noto Sans JP'", "400 40px 'Dela Gothic One'"].map((f) => document.fonts.load(f, SEMUA_HURUF_JEPANG))));
    kabar("Memuat tokoh"); const L = new GLTFLoader(), muat = (n: string) => L.loadAsync(`${import.meta.env.BASE_URL}rp20juta/${n}.glb`).then((g) => g.scene);
    const [tk, ...wg] = await Promise.all(["tokoh", "warga1", "warga2", "warga3", "warga4", "warga5", "warga6"].map(muat));
    buatMaterial(); buatFasad(); this.tokoh = new Orang(tk, PALET_TOKOH, true, 3);
    figuran.length = 0; [0, 1, 2, 3, 4, 5, 0, 1, 2, 3].forEach((m, i) => figuran.push(new Orang(wg[MODEL_WARGA[i] ?? m], WARNA_WARGA[i], false, i * 7 + 11)));
  }
  /** Lampu kunci lembut di sisi kamera, mengikuti wajah tokoh seperti reflektor di lokasi syuting. */
  private kunci = new THREE.PointLight(0xffe6cc, 1, 5, 2);
  ambilLokasi(n: NamaLokasi) { let L = this.lokasi.get(n); if (!L) { L = PEMBANGUN[n](this.studio); this.lokasi.set(n, L); } return L; }
  private bidikan(i: number, t: number) {
    const b = BIDIKAN[i], z = BIDIKAN[i + 1]?.a ?? DURASI_ASLI, L = this.ambilLokasi(b.lokasi), T = this.tokoh, d = z - b.a, u = t - b.a;
    sapuFiguran(); this.barang.forEach((o) => o.removeFromParent()); T.akar.removeFromParent(); T.mulai(); L.scene.add(T.akar); T.di(0, 0); L.gerak?.(t);
    const benda = (n: string, induk: THREE.Object3D = L.scene) => { let o = this.barang.get(n); if (!o) { o = BENDA[n](); o.userData.skalaAsal = o.scale.clone(); this.barang.set(n, o); } o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.copy(o.userData.skalaAsal); induk.add(o); return o; };
    const k = b.main({ t, u, p: jepit(u / d), d, T, L, lev: this.keras(t), benda }); T.selesai(t);
    const at = this.atur[i]; if (at) { const p = v3(k.p), q = v3(k.t), d = p.clone().sub(q).multiplyScalar(at.jarak), s = new THREE.Vector3(d.z, 0, -d.x).normalize().multiplyScalar(at.geser); d.add(s); d.y += at.tinggi; if (k.fokus) k.fokus += q.distanceTo(q.clone().add(d)) - p.distanceTo(q); k.p = q.add(d).toArray() as V3; k.fov = (k.fov ?? 35) + at.fov; }
    // beri ruang untuk teks: dongakkan kamera bila kepala masuk ke daerah angka
    let naik = 0; const cam = this.studio.kamera, jr = v3(k.t).distanceTo(v3(k.p)), ty = Math.tan(((k.fov ?? 35) * Math.PI) / 360); cam.fov = k.fov ?? 35; cam.up.set(0, 1, 0); cam.position.set(...k.p); cam.lookAt(...k.t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    const atas = T.t.kepala.getWorldPosition(new THREE.Vector3()); atas.y += 0.2; const jauh = atas.distanceTo(cam.position), pr = atas.project(cam);
    if (b.lokasi !== "kotaPagi" && b.lokasi !== "teras" && pr.z < 1 && jauh < 6) for (const q of GRAFIS) { const w = halus(q.a - 0.9, q.a + 0.1, t) * (1 - halus(q.b, q.b + 0.8, t)); if (w > 0) naik = Math.max(naik, w * jepit(pr.y - (1 - (2 * (q.dasar ?? 470)) / TINGGI), 0, 0.72)); }
    k.t = [k.t[0], k.t[1] + naik * ty * jr, k.t[2]];
    const m = T.t.kepala.getWorldPosition(new THREE.Vector3()), c = v3(k.p), q = c.clone().sub(m); q.y = 0; q.normalize(); const [warna, kuat] = KUNCI[b.lokasi] ?? [0xfff0e0, 1]; L.scene.add(this.kunci);
    this.kunci.color.set(warna); this.kunci.intensity = kuat * 2.4; this.kunci.position.copy(m).addScaledVector(q, 1.25).add(new THREE.Vector3(q.z * 0.8, 0.45, -q.x * 0.8));
    this.studio.gambar(L, k, t, [0, 0, 0, 0], k.gaya);
  }
  /** Gambar satu frame ke kanvas 2D; `t` adalah waktu narasi asli. */
  gambar(g: CanvasRenderingContext2D, t: number, teks = true) {
    t = jepit(t, 0, DURASI_ASLI - 1e-3); let i = BIDIKAN.length - 1; while (i > 0 && BIDIKAN[i].a > t) i--;
    const W = g.canvas.width, H2 = g.canvas.height, awal = BAGIAN.some((b) => b.a > 0 && b.a === BIDIKAN[i].a) ? t - BIDIKAN[i].a : 9; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (awal < SILANG) { this.bidikan(i - 1, t); g.drawImage(this.gl, 0, 0, W, H2); g.globalAlpha = halus(0, 1, (awal + 1 / FPS) / SILANG); }
    this.bidikan(i, t); g.drawImage(this.gl, 0, 0, W, H2); g.globalAlpha = 1;
    g.setTransform(W / LEBAR, 0, 0, H2 / TINGGI, 0, 0);
    if (teks) for (const q of GRAFIS) if (t >= q.a && t < q.b) q.gambar(g, t - q.a, q.b - t);
    const gelap = Math.max(1 - halus(0, 0.5, t), halus(DURASI_ASLI - 0.55, DURASI_ASLI - 0.04, t)); if (gelap > 0) { g.fillStyle = `rgba(6,7,11,${gelap})`; g.fillRect(0, 0, LEBAR, TINGGI); }
  }
}

/* ================================================================== */
/* 10. PROYEK: audio, penanda waktu, dan pengiriman frame ke FFmpeg      */
/* ================================================================== */

type Klip = { id: number; nama: string; berkas: Blob; buffer: AudioBuffer; keras: Float32Array };
type Musik = { klip: Klip; vol: number }; type Efek = { klip: Klip; vol: number; mulai: number };
const NARASI_BAWAAN = `${import.meta.env.BASE_URL}rp20juta/narasi.wav`;
let nomorKlip = 0, ctxAudio: AudioContext | null = null;
const konteks = () => (ctxAudio ??= new AudioContext());
const bacaKlip = async (berkas: Blob, nama: string): Promise<Klip> => { const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await berkas.arrayBuffer()); return { id: ++nomorKlip, nama, berkas, buffer, keras: amplop(buffer) }; };
const jumlahDurasi = (k: Klip[]) => k.reduce((a, b) => a + b.buffer.duration, 0);

/** Awal tiap bagian. Delapan berkas = satu berkas per bagian; selain itu mengikuti perbandingan narasi asli. */
const tandaAwal = (k: Klip[]) => { if (k.length === BAGIAN.length) { let s = 0; return k.map((q) => { const a = s; s += q.buffer.duration; return a; }); } const f = jumlahDurasi(k) / DURASI_ASLI; return BAGIAN.map((b) => b.a * (Math.abs(f - 1) < 0.002 ? 1 : f)); };
/** Waktu keluaran -> waktu narasi asli, lurus di dalam tiap bagian. */
const keAsli = (tanda: number[], durasi: number, t: number) => { let i = tanda.length - 1; while (i > 0 && tanda[i] > t) i--; const a = tanda[i], z = tanda[i + 1] ?? durasi; return BAGIAN[i].a + (akhirBagian(i) - BAGIAN[i].a) * jepit((t - a) / Math.max(0.01, z - a)); };
const kerasPada = (k: Klip[], t: number) => { for (const q of k) { if (t < q.buffer.duration) return q.keras[Math.floor(t * 60)] ?? 0; t -= q.buffer.duration; } return 0; };

const minta = async (jalur: string, o?: RequestInit) => { let r: Response; try { r = await fetch(`/api/ekspor/${jalur}`, o); } catch { throw new Error("Server lokal tidak menjawab. Jalankan npm run studio:002 lalu coba lagi."); } if (!r.headers.get("content-type")?.includes("json")) throw new Error("Render butuh server lokal. Jalankan npm run studio:002 di komputer ini."); const j = await r.json(); if (!r.ok) throw new Error(j.galat); return j; };
/** Gambar `n` frame mulai dari `f0` dan kirim berurutan; dua kiriman berjalan sekaligus supaya gambar tidak menunggu. */
const kirimSegmen = async (film: Film, klip: Klip[], tanda: number[], teks: boolean, o: { id: string; seg: number; f0: number; n: number; loncat?: number; batal?: () => boolean; kabar?: (i: number) => void }) => {
  const c = document.createElement("canvas"); c.width = film.studio.w; c.height = film.studio.h; const g = c.getContext("2d", { alpha: false })!, durasi = jumlahDurasi(klip); let kirim: Promise<unknown> = Promise.resolve();
  for (let i = 0; i < o.n; i++) {
    if (o.batal?.()) break; const t = (o.f0 + i * (o.loncat ?? 1)) / FPS; film.keras = () => kerasPada(klip, t); film.gambar(g, keAsli(tanda, durasi, t), teks);
    const b = await new Promise<Blob>((ok, gagal) => c.toBlob((q) => (q ? ok(q) : gagal(new Error("Frame gagal dibuat"))), "image/jpeg", 0.96)); await kirim; kirim = minta(`${o.id}/frame/${o.seg}`, { method: "POST", body: b }); kirim.catch(() => {}); o.kabar?.(i + 1);
  }
  await kirim; await minta(`${o.id}/tutup/${o.seg}`, { method: "POST" });
};
const kirimAudio = async (id: string, klip: Klip[], vol: number, musik: Musik | null, efek: Efek[]) => {
  const kirim = (k: Klip, q: Record<string, string | number>) => minta(`${id}/audio?${new URLSearchParams(Object.entries({ ...q, kanal: k.buffer.numberOfChannels }).map(([a, b]) => [a, String(b)]))}`, { method: "POST", body: k.berkas });
  for (const [i, k] of klip.entries()) await kirim(k, { peran: "narasi", urut: i, vol }); if (musik) await kirim(musik.klip, { peran: "musik", urut: 0, vol: musik.vol }); for (const e of efek) await kirim(e.klip, { peran: "efek", urut: 0, vol: e.vol, mulai: e.mulai });
};

/** Pemutar Web Audio: memutar berkas asli apa adanya, sambung-menyambung. */
class Pemutar {
  private sumber: AudioBufferSourceNode[] = []; private gN: GainNode | null = null; private gM: GainNode | null = null; private gS: GainNode | null = null; private awal = 0; private t0 = 0; main = false;
  putar(t: number, klip: Klip[], musik: Musik | null, efek: Efek[], volNarasi: number, utama: number) {
    this.henti(); const c = konteks(); void c.resume(); const nol = c.currentTime + 0.06; this.gS = c.createGain(); this.gS.gain.value = utama; this.gS.connect(c.destination); this.gN = c.createGain(); this.gN.gain.value = volNarasi; this.gN.connect(this.gS); this.gM = c.createGain(); this.gM.gain.value = musik?.vol ?? 0; this.gM.connect(this.gS);
    const pasang = (b: AudioBuffer, mulai: number, ke: AudioNode, ulang = false) => { const s = c.createBufferSource(); s.buffer = b; s.loop = ulang; s.connect(ke); const d = t - mulai; if (ulang) s.start(nol, t % b.duration); else if (d >= b.duration) return; else s.start(nol + Math.max(0, -d), Math.max(0, d)); this.sumber.push(s); };
    let a = 0; for (const k of klip) { pasang(k.buffer, a, this.gN); a += k.buffer.duration; } if (musik) pasang(musik.klip.buffer, 0, this.gM, true); for (const e of efek) { const g = c.createGain(); g.gain.value = e.vol; g.connect(this.gS); pasang(e.klip.buffer, e.mulai, g); }
    this.awal = nol; this.t0 = t; this.main = true;
  }
  atur(volNarasi: number, musik: number, utama: number) { if (this.gN) this.gN.gain.value = volNarasi; if (this.gM) this.gM.gain.value = musik; if (this.gS) this.gS.gain.value = utama; }
  waktu() { return this.t0 + Math.max(0, konteks().currentTime - this.awal); }
  henti() { this.sumber.forEach((s) => { try { s.stop(); } catch { /* belum mulai */ } s.disconnect(); }); this.sumber = []; this.main = false; }
}

/* ================================================================== */
/* 11. STUDIO: halaman penyunting                                       */
/* ================================================================== */

const IKON = {
  putar: "M8 5.2v13.6L19 12z", jeda: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z", henti: "M6.5 6.5h11v11h-11z", ulang: "M5 12a7 7 0 1 0 2.3-5.2M5 4v4h4", suara: "M4 9.5v5h3.5L12 18V6L7.5 9.5zM15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11", bisu: "M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9.5l5 5M20.5 9.5l-5 5",
  naik: "M6 14.5 12 8.5l6 6", turun: "M6 9.5l6 6 6-6", buang: "M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7", ganti: "M4 9h13l-3.5-3.5M20 15H7l3.5 3.5", tambah: "M12 5v14M5 12h14", unduh: "M12 4v11M7 10.5l5 5 5-5M5 20h14", kiri: "M14.5 6l-6 6 6 6", kanan: "M9.5 6l6 6-6 6",
};
const Ikon = ({ n }: { n: keyof typeof IKON }) => <svg viewBox="0 0 24 24" aria-hidden="true" className={n === "putar" || n === "jeda" || n === "henti" ? "ikon isi" : "ikon"}><path d={IKON[n]} /></svg>;
const jam = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0").replace(".", ",")}`;
const detik = (t: number) => `${t.toFixed(1).replace(".", ",")} dtk`;
const WARNA_BAGIAN = ["#7fb3e6", "#ffd470", "#e39a6f", "#8fcf9a", "#6fcfcf", "#ee8fc0", "#a9a3ea", "#f0a95c"];

type Opsi<T> = { nilai: T; label: string; ket?: string };
function Pilih<T extends string | number>({ nilai, opsi, ubah, label }: { nilai: T; opsi: Opsi<T>[]; ubah: (v: T) => void; label: string }) {
  const [buka, setBuka] = useState(false), [sorot, setSorot] = useState(0), ref = useRef<HTMLDivElement>(null), i = Math.max(0, opsi.findIndex((o) => o.nilai === nilai));
  useEffect(() => { if (!buka) return; setSorot(i); const f = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setBuka(false); }; document.addEventListener("pointerdown", f); return () => document.removeEventListener("pointerdown", f); }, [buka, i]);
  const kunci = (e: React.KeyboardEvent) => { if (!buka) return; if (e.key === "Escape") setBuka(false); else if (e.key === "ArrowDown") setSorot((s) => Math.min(opsi.length - 1, s + 1)); else if (e.key === "ArrowUp") setSorot((s) => Math.max(0, s - 1)); else if (e.key === "Enter" || e.key === " ") { ubah(opsi[sorot].nilai); setBuka(false); } else return; e.preventDefault(); e.stopPropagation(); };
  return (
    <div className="pilih" ref={ref} onKeyDown={kunci}>
      <button type="button" className="pilih-tombol" aria-haspopup="listbox" aria-expanded={buka} aria-label={`${label}: ${opsi[i].label}`} onClick={() => setBuka(!buka)}><span>{opsi[i].label}</span><Ikon n="turun" /></button>
      {buka && <ul className="pilih-daftar" role="listbox" aria-label={label}>{opsi.map((o, j) => <li key={o.nilai} role="option" aria-selected={j === i} data-sorot={j === sorot || undefined} onPointerEnter={() => setSorot(j)} onClick={() => { ubah(o.nilai); setBuka(false); }}><span>{o.label}</span>{o.ket && <small>{o.ket}</small>}</li>)}</ul>}
    </div>
  );
}
const Geser = ({ label, nilai, min, maks, langkah, ubah, tampil }: { label: string; nilai: number; min: number; maks: number; langkah: number; ubah: (v: number) => void; tampil: (v: number) => string }) => (
  <label className="geser"><span>{label}</span><output>{tampil(nilai)}</output><input type="range" min={min} max={maks} step={langkah} value={nilai} style={{ "--isi": `${((nilai - min) / (maks - min)) * 100}%` } as React.CSSProperties} onChange={(e) => ubah(+e.target.value)} /></label>
);
/** Tombol unggah dengan input berkas asli di dalamnya. */
const Unggah = ({ banyak, pilih, children, kelas = "tombol", judul }: { banyak?: boolean; pilih: (f: File[]) => void; children: React.ReactNode; kelas?: string; judul?: string }) => (
  <label className={kelas} title={judul} aria-label={judul}>{children}<input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav" multiple={banyak} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) pilih(f); }} /></label>
);
/** Input detik yang baru berlaku saat selesai diketik. */
const Angka = ({ nilai, ubah, label }: { nilai: number; ubah: (v: number) => void; label: string }) => {
  const [teks, setTeks] = useState<string | null>(null), pakai = () => { if (teks !== null) { const v = parseFloat(teks.replace(",", ".")); if (Number.isFinite(v)) ubah(v); setTeks(null); } };
  return <input className="angka" inputMode="decimal" aria-label={label} value={teks ?? nilai.toFixed(1).replace(".", ",")} onChange={(e) => setTeks(e.target.value)} onBlur={pakai} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); e.stopPropagation(); }} />;
};

/* ---------- garis waktu ---------- */
function GarisWaktu({ klip, tanda, durasi, musik, efek, t, geser, pindahTanda }: { klip: Klip[]; tanda: number[]; durasi: number; musik: Musik | null; efek: Efek[]; t: number; geser: (t: number) => void; pindahTanda: (i: number, t: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), [lebar, setLebar] = useState(800), seret = useRef<number | null>(null), tinggi = 128 + (musik || efek.length ? 26 : 0);
  useEffect(() => { const o = new ResizeObserver(([e]) => setLebar(Math.max(200, e.contentRect.width))); o.observe(ref.current!.parentElement!); return () => o.disconnect(); }, []);
  useEffect(() => {
    const c = ref.current!, d = devicePixelRatio || 1; c.width = lebar * d; c.height = tinggi * d; const g = c.getContext("2d")!; g.scale(d, d); const x = (s: number) => (s / durasi) * lebar; g.clearRect(0, 0, lebar, tinggi); g.textBaseline = "middle";
    tanda.forEach((a, i) => { const z = tanda[i + 1] ?? durasi, w = x(z) - x(a) - 2; g.fillStyle = WARNA_BAGIAN[i]; g.beginPath(); g.roundRect(x(a) + 1, 4, w, 34, 5); g.fill(); g.save(); g.clip(); g.fillStyle = "#12151c"; g.font = "800 12px 'Plus Jakarta Sans'"; g.fillText(w > 90 ? `${i + 1}  ${BAGIAN[i].judul}` : String(i + 1), x(a) + 9, 21.5); g.restore();
      for (const b of BIDIKAN) if (b.a > BAGIAN[i].a && b.a < akhirBagian(i)) { g.fillStyle = "rgba(18,21,28,.35)"; g.fillRect(x(a + ((b.a - BAGIAN[i].a) / (akhirBagian(i) - BAGIAN[i].a)) * (z - a)), 30, 1, 8); } });
    let s = 0; for (const k of klip) { const x0 = x(s), w = x(k.buffer.duration); g.fillStyle = "#1e2430"; g.beginPath(); g.roundRect(x0 + 1, 46, w - 2, 74, 5); g.fill(); g.fillStyle = "#aeb9cc"; for (let px = 2; px < w - 3; px += 2) { const i0 = Math.floor((px / w) * k.keras.length), i1 = Math.max(i0 + 1, Math.floor(((px + 2) / w) * k.keras.length)); let m = 0; for (let i = i0; i < i1; i++) m = Math.max(m, k.keras[i]); const h = Math.max(1, m * 56); g.fillRect(x0 + px, 87 - h / 2, 1.4, h); } if (klip.length > 1 && w > 60) { g.save(); g.beginPath(); g.rect(x0, 46, w - 6, 16); g.clip(); g.fillStyle = "#e9edf4"; g.font = "500 11px 'Plus Jakarta Sans'"; g.fillText(k.nama, x0 + 8, 56); g.restore(); } s += k.buffer.duration; }
    if (musik) { g.fillStyle = "#3f6f5a"; g.beginPath(); g.roundRect(1, 126, lebar - 2, 22, 5); g.fill(); g.fillStyle = "#e9edf4"; g.font = "500 11px 'Plus Jakarta Sans'"; g.fillText(musik.klip.nama, 9, 137.5); } efek.forEach((e) => { g.fillStyle = "#c97b63"; g.beginPath(); g.roundRect(x(e.mulai), 126, Math.max(4, x(e.klip.buffer.duration)), 22, 4); g.fill(); });
  }, [klip, tanda, durasi, musik, efek, lebar, tinggi]);
  const diX = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { s: jepit((e.clientX - r.left) / r.width) * durasi, y: e.clientY - r.top, px: e.clientX - r.left }; };
  const dekat = (q: { y: number; px: number }) => (q.y < 42 ? tanda.findIndex((a, i) => i > 0 && Math.abs((a / durasi) * lebar - q.px) < 7) : -1);
  return (
    <div className="garis" style={{ height: tinggi }}>
      <canvas ref={ref} style={{ height: tinggi }} role="slider" aria-label="Garis waktu" aria-valuemin={0} aria-valuemax={Math.round(durasi)} aria-valuenow={Math.round(t)} tabIndex={0}
        onPointerDown={(e) => { const q = diX(e), i = dekat(q); seret.current = i > 0 ? i : 0; e.currentTarget.setPointerCapture(e.pointerId); if (i <= 0) geser(q.s); }}
        onPointerMove={(e) => { const q = diX(e); if (seret.current === null) { e.currentTarget.style.cursor = dekat(q) > 0 ? "ew-resize" : "pointer"; return; } if (seret.current > 0) pindahTanda(seret.current, q.s); else geser(q.s); }}
        onPointerUp={() => (seret.current = null)} onPointerCancel={() => (seret.current = null)} />
      <i className="jarum" style={{ transform: `translateX(${(t / durasi) * lebar}px)`, height: tinggi }} />
    </div>
  );
}

const UKURAN: Opsi<string>[] = [{ nilai: "1080x1920", label: "1080 × 1920", ket: "Reels dan TikTok" }, { nilai: "720x1280", label: "720 × 1280", ket: "lebih cepat" }, { nilai: "540x960", label: "540 × 960", ket: "uji coba" }];
const MUTU: Opsi<number>[] = [{ nilai: 0.2, label: "Ringan" }, { nilai: 0.35, label: "Sedang" }, { nilai: 0.5, label: "Tajam" }, { nilai: 1, label: "Penuh" }];
const KAMERA_NOL: AturKamera = { jarak: 1, geser: 0, tinggi: 0, fov: 0 };
const simpanan = (): Record<number, AturKamera> => { try { return JSON.parse(localStorage.getItem("rp20juta-kamera") ?? "{}"); } catch { return {}; } };

function StudioRp20() {
  const [klip, setKlip] = useState<Klip[]>([]), [tanda, setTanda] = useState<number[]>(BAGIAN.map((b) => b.a)), [musik, setMusik] = useState<Musik | null>(null), [efek, setEfek] = useState<Efek[]>([]);
  const [t, setT] = useState(0), [main, setMain] = useState(false), [volume, setVolume] = useState(1), [bisu, setBisu] = useState(false), [volNarasi, setVolNarasi] = useState(1), [ulang, setUlang] = useState(false), [teks, setTeks] = useState(true);
  const [mutu, setMutu] = useState(0.35), [ukuran, setUkuran] = useState("1080x1920"), [atur, setAtur] = useState(simpanan), [siap, setSiap] = useState("Memuat studio"), [galat, setGalat] = useState<string | null>(null), [render, setRender] = useState<{ i: number; n: number; mulai: number } | null>(null), [hasil, setHasil] = useState<{ id: string; berkas: string; ukuran: number } | null>(null), [panel, setPanel] = useState<"audio" | "kamera" | "putar">("audio");
  const kanvas = useRef<HTMLCanvasElement>(null), film = useRef<Film | null>(null), pemutar = useRef(new Pemutar()), batal = useRef(false), waktu = useRef(0);
  const durasi = useMemo(() => jumlahDurasi(klip) || DURASI_ASLI, [klip]), asli = keAsli(tanda, durasi, t); let iB = BIDIKAN.length - 1; while (iB > 0 && BIDIKAN[iB].a > asli) iB--; let iG = tanda.length - 1; while (iG > 0 && tanda[iG] > t) iG--;
  const kini = useRef({ klip, tanda, durasi, teks, ulang }); kini.current = { klip, tanda, durasi, teks, ulang };

  const lukis = useCallback((s: number) => { const f = film.current, c = kanvas.current; if (!f || !c) return; const k = kini.current; f.keras = () => kerasPada(k.klip, s); f.gambar(c.getContext("2d")!, keAsli(k.tanda, k.durasi, s), k.teks); }, []);
  const ke = useCallback((s: number) => { s = jepit(s, 0, kini.current.durasi - 0.001); waktu.current = s; setT(s); }, []);
  const putar = useCallback((s = waktu.current) => { if (s >= kini.current.durasi - 0.05) s = 0; ke(s); pemutar.current.putar(s, kini.current.klip, musik, efek, volNarasi, bisu ? 0 : volume); setMain(true); }, [ke, musik, efek, volNarasi, bisu, volume]);
  const jeda = useCallback(() => { pemutar.current.henti(); setMain(false); }, []);
  const lompat = (s: number) => { ke(s); if (main) putar(s); };

  useEffect(() => { let hidup = true; (async () => { const r = await fetch(NARASI_BAWAAN), k = await bacaKlip(await r.blob(), "narasi.wav"); if (!hidup) return; setKlip([k]); setTanda(tandaAwal([k])); const f = new Film(Math.round(LEBAR * 0.35), Math.round(TINGGI * 0.35)); await f.siap((s) => hidup && setSiap(s)); if (!hidup) return; film.current = f; setSiap(""); })().catch((e) => setGalat(`Studio gagal dimuat: ${e.message}`)); return () => { hidup = false; }; }, []);
  useEffect(() => { pemutar.current.atur(volNarasi, musik?.vol ?? 0, bisu ? 0 : volume); }, [volNarasi, musik, volume, bisu]);
  useEffect(() => { if (film.current) film.current.atur = atur; localStorage.setItem("rp20juta-kamera", JSON.stringify(atur)); }, [atur, siap]);
  // gambar ulang saat diam; detik 0 masih hitam karena fade-in, jadi yang tampil gambar sesaat sesudahnya
  useEffect(() => { if (siap || main || render) return; const h = requestAnimationFrame(() => { film.current!.studio.ubahUkuran(Math.round(LEBAR * mutu), Math.round(TINGGI * mutu)); const c = kanvas.current!; if (c.width !== film.current!.studio.w) { c.width = film.current!.studio.w; c.height = film.current!.studio.h; } lukis(t || 0.9); }); return () => cancelAnimationFrame(h); }, [t, siap, main, mutu, atur, teks, tanda, klip, render, lukis]);
  // putar: gambar selalu mengejar jam audio, frame yang terlambat dilewati
  useEffect(() => { if (!main) return; let h = 0; const f = () => { const s = pemutar.current.waktu(); if (s >= kini.current.durasi) { if (kini.current.ulang) putar(0); else { jeda(); ke(kini.current.durasi); return; } } else { ke(s); lukis(s); } h = requestAnimationFrame(f); }; h = requestAnimationFrame(f); return () => cancelAnimationFrame(h); }, [main, lukis, ke, jeda, putar]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (render || siap || (e.target as HTMLElement).closest("input,[role=listbox],.pilih")) return; if (e.key === " " && !(e.target as HTMLElement).closest("button")) { e.preventDefault(); if (main) jeda(); else putar(); } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); jeda(); ke(waktu.current + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 1 : 1 / FPS)); } }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); });

  const gantiKlip = (k: Klip[]) => { jeda(); setKlip(k); setTanda(tandaAwal(k)); setHasil(null); ke(0); };
  const baca = async (f: File[]) => { const o: Klip[] = []; for (const q of f) { try { o.push(await bacaKlip(q, q.name)); } catch { setGalat(`${q.name} tidak bisa dibaca. Pakai berkas MP3 atau WAV.`); } } return o; };
  const unggah = async (f: File[]) => { setGalat(null); const o = await baca(f.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))); if (o.length) gantiKlip(klip.length === 1 && klip[0].nama === "narasi.wav" ? o : [...klip, ...o]); };
  const tukar = (i: number, j: number) => { const k = [...klip]; [k[i], k[j]] = [k[j], k[i]]; gantiKlip(k); };
  const pindahTanda = (i: number, s: number) => { setHasil(null); setTanda((a) => { const b = [...a]; b[i] = jepit(s, b[i - 1] + 0.5, (b[i + 1] ?? durasi) - 0.5); return b; }); };
  const aturKamera = (p: Partial<AturKamera>) => { jeda(); setHasil(null); setAtur((a) => ({ ...a, [iB]: { ...(a[iB] ?? KAMERA_NOL), ...p } })); };
  const keBidikan = (i: number) => { const b = BIDIKAN[jepit(i, 0, BIDIKAN.length - 1)].a; let g = BAGIAN.length - 1; while (g > 0 && BAGIAN[g].a > b) g--; const z = tanda[g + 1] ?? durasi; jeda(); ke(tanda[g] + ((b - BAGIAN[g].a) / (akhirBagian(g) - BAGIAN[g].a)) * (z - tanda[g]) + 0.45); };

  const mulaiRender = async () => {
    jeda(); setGalat(null); setHasil(null); batal.current = false; const f = film.current!, [w, h] = ukuran.split("x").map(Number), n = Math.ceil(durasi * FPS - 1e-6), mulai = Date.now(); setRender({ i: 0, n, mulai }); let id = "";
    try {
      id = (await minta("mulai", { method: "POST", body: JSON.stringify({ fps: FPS }) })).id; f.studio.ubahUkuran(w, h);
      await kirimSegmen(f, klip, tanda, teks, { id, seg: 0, f0: 0, n, batal: () => batal.current, kabar: (i) => { if (i % 5 === 0 || i === n) setRender({ i, n, mulai }); } });
      if (batal.current) await minta(id, { method: "DELETE" }); else { await kirimAudio(id, klip, volNarasi, musik, efek); const j = await minta(`${id}/selesai`, { method: "POST", body: JSON.stringify({ durasi }) }); setHasil({ id, ...j }); }
    } catch (e) { setGalat(`Render gagal: ${(e as Error).message}`); if (id) minta(id, { method: "DELETE" }).catch(() => {}); } finally { setRender(null); }
  };
  const sisa = render && render.i > 10 ? ((Date.now() - render.mulai) / render.i) * (render.n - render.i) / 1000 : null, k = atur[iB] ?? KAMERA_NOL, mati = !!siap || !!render;

  return (
    <div className="studio">
      <header className="atas">
        <h1>Kalau gue punya Rp20 juta di Jepang, bisa hidup berapa hari?</h1>
        <div className="atas-aksi">
          <Pilih label="Resolusi video" nilai={ukuran} opsi={UKURAN} ubah={setUkuran} />
          {render ? <button className="tombol" onClick={() => (batal.current = true)}>Batalkan</button> : <button className="tombol utama" disabled={!!siap || !klip.length} onClick={mulaiRender}>Render MP4</button>}
          {hasil && <a className="tombol utama" href={`/api/ekspor/${hasil.id}/unduh`} download><Ikon n="unduh" />Ekspor {(hasil.ukuran / 1e6).toFixed(0)} MB</a>}
        </div>
      </header>
      {galat && <p className="pesan" role="alert">{galat}<button onClick={() => setGalat(null)}>Tutup</button></p>}
      {render && <div className="kemajuan" role="progressbar" aria-valuemin={0} aria-valuemax={render.n} aria-valuenow={render.i}><i style={{ width: `${(render.i / render.n) * 100}%` }} /><span>{render.i < render.n ? `Frame ${render.i} dari ${render.n}` : "Menyusun MP4 dan audio"}{sisa !== null && render.i < render.n ? `, sisa sekitar ${sisa > 90 ? `${Math.round(sisa / 60)} menit` : `${Math.round(sisa)} detik`}` : ""}</span></div>}
      {hasil && <p className="pesan jadi">Video tersimpan di {hasil.berkas}</p>}

      <section className="bagian" aria-label="Daftar bagian">
        <ol>{BAGIAN.map((b, i) => { const z = tanda[i + 1] ?? durasi; return (
          <li key={b.judul} data-aktif={i === iG || undefined} style={{ "--warna": WARNA_BAGIAN[i] } as React.CSSProperties}>
            <button disabled={mati} onClick={() => lompat(i ? tanda[i] + SILANG : 0)}><b>{i + 1}</b><span>{b.judul}<small>mulai {jam(tanda[i])}</small></span></button>
            {i < BAGIAN.length - 1 ? <Angka label={`Durasi ${b.judul} dalam detik`} nilai={z - tanda[i]} ubah={(v) => pindahTanda(i + 1, tanda[i] + v)} /> : <output className="angka">{(z - tanda[i]).toFixed(1).replace(".", ",")}</output>}
          </li>); })}</ol>
        <p className="catatan">Durasi dalam detik. Batas bagian mengikuti isi narasi bawaan; kalau audionya diganti, cocokkan sendiri dengan menggeser batas di garis waktu.</p>
      </section>

      <section className="layar" aria-label="Pratinjau">
        <div className="bingkai"><canvas ref={kanvas} width={378} height={672} />{siap && <span className="muat">{siap}</span>}</div>
        <div className="kendali">
          <button aria-label="Mulai dari awal" title="Mulai dari awal" disabled={mati} onClick={() => putar(0)}><Ikon n="ulang" /></button>
          <button className="besar" aria-label={main ? "Jeda" : "Putar"} title={main ? "Jeda" : "Putar"} disabled={mati} onClick={() => (main ? jeda() : putar())}><Ikon n={main ? "jeda" : "putar"} /></button>
          <button aria-label="Hentikan" title="Hentikan" disabled={mati} onClick={() => { jeda(); ke(0); }}><Ikon n="henti" /></button>
          <span className="jam">{jam(t)}<small> / {jam(durasi)}</small></span>
          <button aria-label={bisu ? "Bunyikan" : "Bisukan"} title={bisu ? "Bunyikan" : "Bisukan"} aria-pressed={bisu} onClick={() => setBisu(!bisu)}><Ikon n={bisu ? "bisu" : "suara"} /></button>
          <input type="range" aria-label="Volume pratinjau" min={0} max={1} step={0.01} value={bisu ? 0 : volume} style={{ "--isi": `${(bisu ? 0 : volume) * 100}%` } as React.CSSProperties} onChange={(e) => { setVolume(+e.target.value); setBisu(false); }} />
        </div>
      </section>

      <section className="panel">
        <div className="tab" role="tablist">{([["audio", "Audio"], ["kamera", "Kamera"], ["putar", "Pemutaran"]] as const).map(([n, l]) => <button key={n} role="tab" aria-selected={panel === n} onClick={() => setPanel(n)}>{l}</button>)}</div>
        {panel === "audio" && <div className="isi-panel">
          <div className="judul"><h2>Narasi</h2><Unggah banyak pilih={unggah}><Ikon n="tambah" />Unggah MP3 atau WAV</Unggah></div>
          <ul className="berkas">{klip.map((q, i) => <li key={q.id}><span className="nama" title={q.nama}>{q.nama}<small>{detik(q.buffer.duration)}</small></span>
            <button aria-label={`Putar ${q.nama}`} title="Putar dari berkas ini" disabled={mati} onClick={() => putar(jumlahDurasi(klip.slice(0, i)))}><Ikon n="putar" /></button>
            {i > 0 && <button aria-label={`Naikkan ${q.nama}`} title="Naikkan urutan" onClick={() => tukar(i, i - 1)}><Ikon n="naik" /></button>}
            {i < klip.length - 1 && <button aria-label={`Turunkan ${q.nama}`} title="Turunkan urutan" onClick={() => tukar(i, i + 1)}><Ikon n="turun" /></button>}
            <Unggah kelas="ikon-unggah" judul={`Ganti ${q.nama}`} pilih={async (f) => { const [o] = await baca(f); if (o) gantiKlip(klip.map((x) => (x.id === q.id ? o : x))); }}><Ikon n="ganti" /></Unggah>
            {klip.length > 1 && <button aria-label={`Hapus ${q.nama}`} title="Hapus dari daftar" onClick={() => gantiKlip(klip.filter((x) => x.id !== q.id))}><Ikon n="buang" /></button>}</li>)}</ul>
          <p className="catatan">{klip.length} berkas, total {jam(durasi)}. Berkas disambung sesuai urutan. Unggah 8 berkas untuk mengisi 8 bagian satu per satu.</p>
          <Geser label="Volume narasi" nilai={volNarasi} min={0} maks={1.5} langkah={0.01} ubah={(v) => { setVolNarasi(v); setHasil(null); }} tampil={(v) => `${Math.round(v * 100)}%`} />
          <div className="judul"><h2>Musik latar</h2>{!musik && <Unggah pilih={async ([f]) => { const [o] = await baca([f]); if (o) { jeda(); setHasil(null); setMusik({ klip: o, vol: 0.15 }); } }}><Ikon n="tambah" />Pilih musik</Unggah>}</div>
          {musik ? <><ul className="berkas"><li><span className="nama">{musik.klip.nama}<small>{detik(musik.klip.buffer.duration)}</small></span><button aria-label="Hapus musik" onClick={() => { jeda(); setHasil(null); setMusik(null); }}><Ikon n="buang" /></button></li></ul><Geser label="Volume musik" nilai={musik.vol} min={0} maks={0.6} langkah={0.01} ubah={(v) => { setHasil(null); setMusik({ ...musik, vol: v }); }} tampil={(v) => `${Math.round(v * 100)}%`} /></> : <p className="catatan">Kosong. Tidak ada musik yang dibuat otomatis.</p>}
          <div className="judul"><h2>Efek suara</h2><Unggah banyak pilih={async (f) => { const o = await baca(f); jeda(); setHasil(null); setEfek([...efek, ...o.map((q) => ({ klip: q, vol: 0.5, mulai: Math.round(waktu.current * 10) / 10 }))]); }}><Ikon n="tambah" />Tambah di {jam(t)}</Unggah></div>
          {efek.length > 0 && <ul className="berkas">{efek.map((q, i) => { const ubah = (p: Partial<Efek>) => { jeda(); setHasil(null); setEfek(efek.map((x, j) => (j === i ? { ...x, ...p } : x))); }; return <li key={q.klip.id} className="efek"><span className="nama">{q.klip.nama}<small>{detik(q.klip.buffer.duration)}</small></span><Angka label="Mulai pada detik" nilai={q.mulai} ubah={(v) => ubah({ mulai: jepit(v, 0, durasi) })} /><button aria-label={`Hapus ${q.klip.nama}`} onClick={() => { jeda(); setHasil(null); setEfek(efek.filter((_, j) => j !== i)); }}><Ikon n="buang" /></button><Geser label="Volume" nilai={q.vol} min={0} maks={1} langkah={0.01} ubah={(v) => ubah({ vol: v })} tampil={(v) => `${Math.round(v * 100)}%`} /></li>; })}</ul>}
        </div>}
        {panel === "kamera" && <div className="isi-panel">
          <div className="judul bidik"><button aria-label="Bidikan sebelumnya" disabled={mati || iB === 0} onClick={() => keBidikan(iB - 1)}><Ikon n="kiri" /></button><h2>{BIDIKAN[iB].nama}<small>Bidikan {iB + 1} dari {BIDIKAN.length}</small></h2><button aria-label="Bidikan berikutnya" disabled={mati || iB === BIDIKAN.length - 1} onClick={() => keBidikan(iB + 1)}><Ikon n="kanan" /></button></div>
          <Geser label="Jarak kamera" nilai={k.jarak} min={0.6} maks={1.8} langkah={0.01} ubah={(v) => aturKamera({ jarak: v })} tampil={(v) => `${Math.round(v * 100)}%`} />
          <Geser label="Geser kiri atau kanan" nilai={k.geser} min={-1.5} maks={1.5} langkah={0.01} ubah={(v) => aturKamera({ geser: v })} tampil={(v) => `${v.toFixed(2).replace(".", ",")} m`} />
          <Geser label="Tinggi" nilai={k.tinggi} min={-1} maks={1.5} langkah={0.01} ubah={(v) => aturKamera({ tinggi: v })} tampil={(v) => `${v.toFixed(2).replace(".", ",")} m`} />
          <Geser label="Sudut lensa" nilai={k.fov} min={-15} maks={20} langkah={0.5} ubah={(v) => aturKamera({ fov: v })} tampil={(v) => `${v > 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}°`} />
          {atur[iB] && <button className="tombol" onClick={() => setAtur((a) => { const b = { ...a }; delete b[iB]; return b; })}>Kembalikan kamera asli</button>}
          <p className="catatan">Perubahan hanya berlaku untuk bidikan ini dan ikut terbawa saat render.</p>
        </div>}
        {panel === "putar" && <div className="isi-panel">
          <div className="baris"><span>Ketajaman pratinjau</span><Pilih label="Ketajaman pratinjau" nilai={mutu} opsi={MUTU} ubah={(v) => { jeda(); setMutu(v); }} /></div>
          <label className="baris"><span>Ulangi otomatis</span><input type="checkbox" role="switch" checked={ulang} onChange={(e) => setUlang(e.target.checked)} /></label>
          <label className="baris"><span>Tampilkan angka dan teks</span><input type="checkbox" role="switch" checked={teks} onChange={(e) => { setTeks(e.target.checked); setHasil(null); }} /></label>
          <p className="catatan">Di komputer tanpa kartu grafis, pratinjau bisa patah-patah karena frame yang terlambat dilewati supaya tetap pas dengan suara. Hasil render tetap {FPS} fps penuh.</p>
        </div>}
      </section>

      <section className="waktu"><GarisWaktu klip={klip} tanda={tanda} durasi={durasi} musik={musik} efek={efek} t={t} geser={(s) => !mati && lompat(s)} pindahTanda={(i, s) => !mati && pindahTanda(i, s)} /></section>
    </div>
  );
}

/* ---------- pintu masuk: halaman penyunting, atau mesin ekspor untuk alat/ekspor.mjs ---------- */
if (new URLSearchParams(location.search).has("ekspor")) {
  const klip = [await bacaKlip(await (await fetch(NARASI_BAWAAN)).blob(), "narasi.wav")], tanda = tandaAwal(klip); let film: Film;
  Object.assign(window, { rp20: {
    durasi: jumlahDurasi(klip), siap: async (w: number, h: number) => { film = new Film(w, h); await film.siap(); },
    segmen: (id: string, seg: number, f0: number, n: number, loncat: number) => kirimSegmen(film, klip, tanda, true, { id, seg, f0, n, loncat }), kirimAudio: (id: string) => kirimAudio(id, klip, 1, null, []),
  } });
} else createRoot(document.getElementById("akar")!).render(<StudioRp20 />);
