import "@fontsource/fredoka/latin-700.css";
import { useFrame, useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  Composition,
  Html5Audio,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import "./AkhirTahun.css";
import { DURASI, HITUNG, LEDAKAN, PUNCAK, type Jenis } from "./jadwal";

const FPS = 30;
const V = THREE.Vector3;
type V3 = THREE.Vector3;
type Tiga = [number, number, number];

/* ================================================================== */
/* Matematika kecil                                                     */
/* ================================================================== */

const PI = Math.PI;
const klem = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const campur = (a: number, b: number, u: number) => a + (b - a) * u;
const halus = (x: number, a = 0, b = 1) => {
  const u = klem((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const sisa = (x: number, n: number) => ((x % n) + n) % n;
const acak = (n: number) => {
  const s = Math.sin(n * 91.345 + 47.853) * 47453.5453;
  return s - Math.floor(s);
};
/** Selisih sudut terpendek, supaya putaran 360° tidak terurai balik. */
const campurSudut = (a: number, b: number, u: number) =>
  a + (sisa(b - a + PI, 2 * PI) - PI) * u;

/* ================================================================== */
/* Pose dan gerakan joget (b = ketukan; 1 ketukan = 0,5 detik)          */
/* ================================================================== */

const POSE_DASAR = {
  x: 0, z: 0, turun: 0.03, lompat: 0, putar: 0,
  pinggulX: 0, pinggulY: 0, pinggulZ: 0,
  dadaX: 0, dadaY: 0, dadaZ: 0,
  kepalaX: 0, kepalaY: 0, kepalaZ: 0,
  // Tangan: relatif terhadap garis bahu. Kiri = +x.
  kiX: 0.3, kiY: -0.4, kiZ: 0.1, kaX: -0.3, kaY: -0.4, kaZ: 0.1,
  siKi: 0, siKa: 0, // arah siku: 0 ke bawah/belakang, 1 ke samping
  genggamKi: 0.35, genggamKa: 0.35, tunjukKi: 0, tunjukKa: 0,
  jempolKi: 0, jempolKa: 0,
  // Telapak kaki relatif terhadap titik berdiri.
  fkiX: 0.13, fkiY: 0, fkiZ: 0, fkaX: -0.13, fkaY: 0, fkaZ: 0,
};
type Pose = typeof POSE_DASAR;
type Kunci = keyof Pose;
const KUNCI = Object.keys(POSE_DASAR) as Kunci[];
const pose = (p: Partial<Pose>): Pose => ({ ...POSE_DASAR, ...p });

const PASANGAN = KUNCI.filter((k) => /ki(X|Y|Z)$|Ki$/.test(k)).map(
  (k) => [k, k.replace(/^ki/, "ka").replace(/^fki/, "fka").replace(/Ki$/, "Ka")] as [Kunci, Kunci],
);
const TANDA = ["x", "putar", "pinggulY", "pinggulZ", "dadaY", "dadaZ", "kepalaY", "kepalaZ", "kiX", "kaX", "fkiX", "fkaX"] as Kunci[];
const cermin = (p: Pose): Pose => {
  const h = { ...p };
  for (const [a, b] of PASANGAN) {
    h[a] = p[b];
    h[b] = p[a];
  }
  for (const k of TANDA) h[k] *= -1;
  return h;
};

/** Pantulan irama: paling rendah tepat pada ketukan. */
const pantul = (b: number) => 0.5 + 0.5 * Math.cos(2 * PI * b);
/** Ayunan kiri-kanan yang menahan sebentar di ujungnya. */
const ayun = (b: number, periode: number) =>
  Math.tanh(2.1 * Math.sin((2 * PI * b) / periode)) / Math.tanh(2.1);

/** Jalur berulang: [ketukan mulai pindah, lama, nilai tujuan]. */
const jalur = (b: number, periode: number, langkah: [number, number, number][]) => {
  const u = sisa(b, periode);
  let nilai = langkah[langkah.length - 1][2];
  let angkat = 0;
  for (const [mulai, lama, tujuan] of langkah) {
    if (u < mulai) break;
    const k = klem((u - mulai) / lama);
    angkat = k < 1 && Math.abs(tujuan - nilai) > 0.02 ? Math.sin(PI * k) : 0;
    nilai = campur(nilai, tujuan, halus(k));
  }
  return { nilai, angkat };
};

type Gerak = (b: number, mulai: number) => Pose;

const langkahTepuk: Gerak = (b) => {
  const ki = jalur(b, 4, [[0, 0.7, 0.42], [3, 0.7, -0.06]]);
  const ka = jalur(b, 4, [[1, 0.7, 0.08], [2, 0.7, -0.42]]);
  const x = jalur(b, 4, [[0, 1.5, 0.18], [2, 1.5, -0.18]]).nilai;
  const tepuk = halus(Math.abs(sisa(b, 2) - 1), 0.6, 0.08);
  const s = ayun(b + 0.2, 4);
  return pose({
    x, turun: 0.05 + 0.05 * pantul(b),
    pinggulZ: -0.1 * s, pinggulY: 0.16 * s, dadaY: 0.28 * s, dadaZ: 0.09 * s, dadaX: 0.06 + 0.05 * pantul(b),
    kepalaZ: 0.16 * s, kepalaX: 0.12 * pantul(b),
    kiX: campur(0.42, 0.025, tepuk), kiY: campur(-0.12, 0.06, tepuk), kiZ: campur(0.2, 0.36, tepuk),
    kaX: campur(-0.42, -0.025, tepuk), kaY: campur(-0.12, 0.06, tepuk), kaZ: campur(0.2, 0.36, tepuk),
    siKi: 0.5, siKa: 0.5, genggamKi: 0.1, genggamKa: 0.1,
    fkiX: ki.nilai, fkiY: 0.09 * ki.angkat, fkaX: ka.nilai, fkaY: 0.09 * ka.angkat,
  });
};

const ombakTangan: Gerak = (b) => {
  const s = ayun(b, 2);
  const s2 = ayun(b - 0.12, 2);
  return pose({
    x: 0.09 * s, turun: 0.045 + 0.045 * pantul(b),
    pinggulZ: -0.17 * s, pinggulX: 0.03, dadaZ: 0.17 * s, dadaY: 0.08 * s, kepalaZ: 0.2 * s, kepalaX: -0.1,
    kiX: 0.27 - 0.2 * s2, kiY: 0.47, kiZ: 0.06, kaX: -0.27 - 0.2 * s2, kaY: 0.47, kaZ: 0.06,
    siKi: 1, siKa: 1, genggamKi: 0.05, genggamKa: 0.05,
    fkiX: 0.23, fkiY: 0.04 * klem(s), fkaX: -0.23, fkaY: 0.04 * klem(-s),
  });
};

/** Goyang jempol khas dangdut. */
const goyangJempol: Gerak = (b) => {
  const s = Math.sin(PI * b);
  const c = Math.cos(PI * b);
  const g = Math.sin(2 * PI * b);
  return pose({
    x: 0.08 * s, z: 0.04 * c, turun: 0.1 + 0.03 * pantul(b),
    pinggulZ: -0.2 * s, pinggulY: 0.24 * c, pinggulX: -0.06, dadaZ: 0.09 * s, dadaY: -0.18 * c, dadaX: 0.1,
    kepalaZ: -0.17 * s, kepalaY: 0.14 * c, kepalaX: -0.04,
    kiX: 0.2 + 0.05 * s, kiY: 0.02 + 0.09 * s, kiZ: 0.4 + 0.04 * g,
    kaX: -0.2 + 0.05 * s, kaY: 0.02 - 0.09 * s, kaZ: 0.4 - 0.04 * g,
    siKi: 0.25, siKa: 0.25, genggamKi: 1, genggamKa: 1, jempolKi: 1, jempolKa: 1,
    fkiX: 0.18, fkiY: 0.035 * klem(-s), fkaX: -0.18, fkaY: 0.035 * klem(s),
  });
};

/** Tunjuk disko: tangan menyapu dari pinggul ke langit. */
const disko: Gerak = (b) => {
  const u = sisa(b, 8);
  const inti = () => {
    const a = jalur(b, 2, [[0.65, 0.45, 0], [1.65, 0.45, 1]]).nilai;
    return pose({
      x: campur(-0.05, 0.08, a), turun: 0.06 + 0.04 * pantul(b),
      pinggulZ: campur(0.17, -0.15, a), pinggulY: campur(0.15, -0.12, a),
      dadaZ: campur(-0.1, 0.12, a), dadaY: campur(0.32, -0.28, a), dadaX: campur(0.12, -0.05, a),
      kepalaY: campur(0.25, -0.35, a), kepalaX: campur(0.15, -0.22, a),
      kaX: campur(0.1, -0.42, a), kaY: campur(-0.36, 0.4, a), kaZ: campur(0.25, 0.12, a),
      siKa: campur(0.3, 0.9, a), genggamKa: 1, tunjukKa: 1,
      kiX: 0.23, kiY: -0.37, kiZ: 0.04, siKi: 1, genggamKi: 0.6,
      fkiX: 0.2, fkaX: -0.24, fkaY: 0.05 * (1 - a) * pantul(b + 0.5), fkaZ: 0.05,
    });
  };
  return u < 4 ? inti() : cermin(inti());
};

const lututTinggi: Gerak = (b) => {
  const u = sisa(b, 2);
  const ki = u < 1 ? Math.sin(PI * u) ** 1.2 : 0;
  const ka = u >= 1 ? Math.sin(PI * (u - 1)) ** 1.2 : 0;
  const s = Math.sin(PI * b);
  return pose({
    x: -0.07 * s, turun: 0.06 * pantul(b), lompat: 0.035 * (1 - pantul(b)),
    pinggulZ: 0.1 * s, pinggulY: -0.15 * s, dadaY: 0.3 * s, dadaX: 0.1, kepalaX: 0.08 * pantul(b), kepalaZ: -0.1 * s,
    kiX: 0.26, kiY: -0.14 - 0.2 * s, kiZ: 0.28 - 0.18 * s, kaX: -0.26, kaY: -0.14 + 0.2 * s, kaZ: 0.28 + 0.18 * s,
    genggamKi: 1, genggamKa: 1, siKi: 0.3, siKa: 0.3,
    fkiX: 0.12, fkiY: 0.36 * ki, fkiZ: 0.2 * ki, fkaX: -0.12, fkaY: 0.36 * ka, fkaZ: 0.2 * ka,
  });
};

const floss: Gerak = (b) => {
  const s = Math.tanh(2 * Math.sin(2 * PI * b)) / Math.tanh(2);
  // Lengan bergantian melewati depan dan belakang badan.
  const d = Math.tanh(3 * Math.cos(2 * PI * b));
  return pose({
    x: -0.07 * s, turun: 0.07 + 0.02 * pantul(b * 2),
    pinggulZ: 0.2 * s, pinggulX: 0.02, dadaZ: -0.05 * s, dadaX: 0.05, kepalaZ: 0.05 * s,
    kiX: 0.16 + 0.32 * s, kiY: -0.38, kiZ: 0.03 + 0.24 * d, kaX: -0.16 + 0.32 * s, kaY: -0.38, kaZ: 0.03 - 0.24 * d,
    genggamKi: 1, genggamKa: 1, siKi: 0.6, siKa: 0.6, fkiX: 0.2, fkaX: -0.2,
  });
};

/** Berputar 360° selama dua ketukan, lalu berpose. */
const putar: Gerak = (b) => {
  const u = sisa(b, 4);
  const k = halus(u, 0, 2);
  const buka = halus(u, 1.9, 2.4) * halus(u, 4, 3.5);
  const angkat = Math.sin(PI * klem(u / 2));
  return pose({
    putar: 2 * PI * k, turun: 0.04 + 0.04 * pantul(b), lompat: 0.03 * angkat,
    pinggulZ: 0.14 * buka, dadaZ: -0.12 * buka, kepalaZ: -0.14 * buka, kepalaX: -0.12 * buka,
    kiX: campur(0.45, 0.4, buka), kiY: campur(-0.02, 0.38, buka), kiZ: 0.12,
    kaX: campur(-0.45, -0.4, buka), kaY: campur(-0.02, 0.38, buka), kaZ: 0.12,
    siKi: 1, siKa: 1, genggamKi: 0, genggamKa: 0,
    fkiX: campur(0.08, 0.24, buka), fkiY: 0.07 * angkat * klem(Math.sin(2 * PI * u)),
    fkaX: campur(-0.08, -0.2, buka), fkaY: 0.07 * angkat * klem(-Math.sin(2 * PI * u)),
  });
};

const lompatTinju: Gerak = (b) => {
  const u = sisa(b, 1);
  const udara = u > 0.2 && u < 0.85 ? Math.sin((PI * (u - 0.2)) / 0.65) : 0;
  const tekan = pantul(b);
  return pose({
    turun: 0.02 + 0.14 * tekan ** 2, lompat: 0.27 * udara,
    dadaX: 0.16 * tekan - 0.06, kepalaX: -0.2 + 0.25 * tekan, kepalaZ: 0.08 * Math.sin(PI * b),
    kiX: 0.28, kiY: campur(0.48, 0.16, tekan), kiZ: 0.1 + 0.12 * tekan,
    kaX: -0.28, kaY: campur(0.48, 0.16, tekan), kaZ: 0.1 + 0.12 * tekan,
    siKi: 0.9, siKa: 0.9, genggamKi: 1, genggamKa: 1,
    fkiX: 0.18, fkiY: 0.09 * udara, fkiZ: -0.09 * udara, fkaX: -0.18, fkaY: 0.09 * udara, fkaZ: -0.09 * udara,
  });
};

/** Lengan bergulung di depan dada sambil condong ke samping. */
const gulung: Gerak = (b) => {
  const s = ayun(b, 4);
  const a = 2 * PI * b * 1.5;
  return pose({
    x: 0.12 * s, turun: 0.07 + 0.04 * pantul(b),
    pinggulZ: -0.13 * s, dadaZ: -0.12 * s, dadaY: 0.25 * s, dadaX: 0.08, kepalaZ: -0.12 * s, kepalaY: 0.12 * s,
    kiX: 0.07, kiY: 0.02 + 0.11 * Math.sin(a), kiZ: 0.33 + 0.1 * Math.cos(a),
    kaX: -0.07, kaY: 0.02 - 0.11 * Math.sin(a), kaZ: 0.33 - 0.1 * Math.cos(a),
    siKi: 1, siKa: 1, genggamKi: 0.9, genggamKa: 0.9,
    fkiX: 0.24, fkiY: 0.05 * klem(-s) * (1 - pantul(b)), fkaX: -0.24, fkaY: 0.05 * klem(s) * (1 - pantul(b)),
  });
};

/** Saling merangkul sambil menendang bergantian. */
const rangkul =
  (posisi: -1 | 0 | 1): Gerak =>
  (b) => {
    const u = sisa(b, 2);
    const giliran = sisa(Math.floor(b / 2), 2);
    const tendang = Math.sin(PI * klem((u - 0.45) / 1.1)) ** 1.3;
    const ki = giliran === 0 ? tendang : 0;
    const ka = giliran === 1 ? tendang : 0;
    const p = pose({
      turun: 0.02 + 0.05 * pantul(b), lompat: 0.05 * Math.max(0, Math.sin(2 * PI * (b - 0.2))) * (1 - tendang),
      pinggulY: 0.1 * (ka - ki), pinggulX: -0.08 * tendang, dadaX: -0.03, dadaZ: 0.05 * Math.sin((PI * b) / 2),
      kepalaZ: 0.12 * Math.sin((PI * b) / 2), kepalaX: -0.06 + 0.1 * pantul(b),
      kiX: 0.47, kiY: 0.07, kiZ: -0.09, kaX: -0.47, kaY: 0.07, kaZ: -0.09, siKi: 0.5, siKa: 0.5,
      fkiX: 0.11, fkiY: 0.44 * ki, fkiZ: 0.62 * ki, fkaX: -0.11, fkaY: 0.44 * ka, fkaZ: 0.62 * ka,
    });
    const lambai = 0.12 * Math.sin(PI * b);
    // Lengan di sisi luar barisan melambai ke langit.
    if (posisi === -1) Object.assign(p, { kaX: -0.33 + lambai, kaY: 0.44, kaZ: 0.08, siKa: 1, genggamKa: 0 });
    if (posisi === 1) Object.assign(p, { kiX: 0.33 + lambai, kiY: 0.44, kiZ: 0.08, siKi: 1, genggamKi: 0 });
    return p;
  };

/** Hitung mundur: makin merunduk, siap melompat. */
const siap: Gerak = (b, mulai) => {
  const k = klem((b - mulai) / 10);
  const hentak = Math.exp(-sisa(b, 2) * 3);
  const lepas = halus(b, mulai + 9.55, mulai + 10);
  const r = k * (1 - lepas);
  const getar = 0.012 * r * Math.sin(b * 31);
  return pose({
    turun: 0.05 + 0.2 * r + 0.05 * hentak, dadaX: 0.08 + 0.32 * r, kepalaX: -0.1 - 0.3 * r, kepalaZ: 0.07 * Math.sin(PI * b),
    kiX: 0.27, kiY: campur(campur(0.12, -0.12, k) + 0.12 * hentak, 0.45, lepas) + getar, kiZ: 0.25,
    kaX: -0.27, kaY: campur(campur(0.12, -0.12, k) + 0.12 * hentak, 0.45, lepas) - getar, kaZ: 0.25,
    siKi: 0.5, siKa: 0.5, genggamKi: 1, genggamKa: 1, fkiX: 0.21, fkaX: -0.21,
  });
};

// [ketukan mulai, [penari A, B, C]]
const SUSUNAN: [number, [Gerak, Gerak, Gerak]][] = [
  [-4, [ombakTangan, ombakTangan, ombakTangan]],
  [8, [langkahTepuk, langkahTepuk, langkahTepuk]],
  [16, [disko, langkahTepuk, floss]],
  [20, [disko, goyangJempol, ombakTangan]],
  [24, [gulung, lompatTinju, floss]],
  [28, [goyangJempol, goyangJempol, goyangJempol]],
  [36, [lututTinggi, lututTinggi, lututTinggi]],
  [40, [putar, putar, putar]],
  [44, [ombakTangan, ombakTangan, ombakTangan]],
  [48, [disko, disko, disko]],
  [56, [ombakTangan, ombakTangan, ombakTangan]],
  [60, [gulung, gulung, gulung]],
  [64, [floss, goyangJempol, floss]],
  [70, [siap, siap, siap]],
  [80, [lompatTinju, lompatTinju, lompatTinju]],
  [88, [lompatTinju, disko, ombakTangan]],
  [92, [goyangJempol, ombakTangan, goyangJempol]],
  [96, [langkahTepuk, langkahTepuk, langkahTepuk]],
  [104, [putar, putar, putar]],
  [108, [rangkul(-1), rangkul(0), rangkul(1)]],
];

const poseSaat = (siapa: number, t: number): Pose => {
  // Selisih reaksi beberapa milidetik membuat ketiganya tidak seperti robot.
  const b = t * 2 - [0.05, 0, 0.08][siapa];
  let i = SUSUNAN.length - 1;
  while (i > 0 && b < SUSUNAN[i][0]) i--;
  const [mulai, g] = SUSUNAN[i];
  const p = g[siapa](b, mulai);
  const u = halus(b - mulai, 0, mulai === 80 ? 0.2 : 0.8);
  if (u < 1 && i > 0) {
    const q = SUSUNAN[i - 1][1][siapa](b, SUSUNAN[i - 1][0]);
    for (const k of KUNCI) p[k] = k === "putar" ? campurSudut(q[k], p[k], u) : campur(q[k], p[k], u);
  }
  return p;
};

/** Titik berdiri tiap penari; merapat untuk rangkulan penutup. */
const tempatBerdiri = (siapa: number, t: number): Tiga => {
  const u = halus(t, 53.6, 54.1);
  const x = [-0.86, 0, 0.86][siapa];
  const z = [0, 0.42, 0][siapa];
  return [campur(x, (siapa - 1) * 0.68, u), 0, campur(z, 0.1, u)];
};

/* ================================================================== */
/* Rangka: pose -> posisi sendi di dunia                                */
/* ================================================================== */

const PAHA = 0.385;
const BETIS = 0.375;
const LENGAN = 0.27;
const HASTA = 0.255;
const MATA_KAKI = 0.085;
const TINGGI_BAHU = 0.42; // dari pinggul

type Anggota = { a: V3; b: V3; c: V3; kutub: V3 };

/** IK dua ruas: sendi tengah dari pangkal, tujuan, dan arah tekuk. */
const ik = (a: V3, tujuan: V3, l1: number, l2: number, kutub: V3): Anggota => {
  const arah = tujuan.clone().sub(a);
  const d = klem(arah.length(), 0.12, (l1 + l2) * 0.992);
  arah.normalize();
  const c = a.clone().addScaledVector(arah, d);
  const k = kutub.clone().addScaledVector(arah, -kutub.dot(arah)).normalize();
  const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - m * m));
  const b = a.clone().addScaledVector(arah, m).addScaledVector(k, h);
  return { a, b, c, kutub: k };
};

const eulerQ = (x: number, y: number, z: number) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, "YXZ"));

const rangka = (siapa: number, t: number, kamera?: V3) => {
  const p = poseSaat(siapa, t);
  const [x0, y0, z0] = tempatBerdiri(siapa, t);
  const akar = new V(x0, y0 + p.lompat, z0);
  const qAkar = eulerQ(0, p.putar, 0);
  const keDunia = (x: number, y: number, z: number) => new V(x, y, z).applyQuaternion(qAkar).add(akar);

  const kaki = (["ki", "ka"] as const).map((s) => {
    const y = p[`f${s}Y`];
    return keDunia(p[`f${s}X`], y + MATA_KAKI, p[`f${s}Z`]);
  });
  const qPinggul = qAkar.clone().multiply(eulerQ(p.pinggulX, p.pinggulY, p.pinggulZ));
  const qDada = qAkar.clone().multiply(eulerQ(p.dadaX, p.dadaY, p.dadaZ));

  // Pinggul setinggi mungkin tanpa membuat telapak kaki terangkat dari lantai.
  let tinggi = MATA_KAKI + PAHA + BETIS;
  const sendi = [0.088, -0.088];
  kaki.forEach((k, i) => {
    const s = keDunia(p.x, 0, p.z).add(new V(sendi[i], -0.04, 0).applyQuaternion(qPinggul));
    const datar = Math.hypot(k.x - s.x, k.z - s.z);
    const jangkau = Math.sqrt(Math.max(0.01, (0.985 * (PAHA + BETIS)) ** 2 - datar * datar));
    tinggi = Math.min(tinggi, k.y + jangkau - (s.y - akar.y) - akar.y + 0);
  });
  const pinggul = keDunia(p.x, tinggi - p.turun, p.z);

  const tungkai = kaki.map((k, i) =>
    ik(
      new V(sendi[i], -0.04, 0).applyQuaternion(qPinggul).add(pinggul),
      k, PAHA, BETIS,
      new V(i ? -0.22 : 0.22, 0.1, 1).applyQuaternion(qAkar),
    ),
  );

  // Tulang belakang: dada bertumpu di atas pinggang.
  const pinggang = new V(0, 0.15, 0).applyQuaternion(qPinggul).add(pinggul);
  const bahu = new V(0, TINGGI_BAHU - 0.15, 0).applyQuaternion(qDada).add(pinggang);
  const lengan = (["ki", "ka"] as const).map((s, i) => {
    const tanda = i ? -1 : 1;
    const naik = klem(p[`${s}Y`] / 0.45);
    const pangkal = new V(tanda * 0.158, -0.022 + 0.04 * naik, 0).applyQuaternion(qDada).add(bahu);
    const tangan = new V(p[`${s}X`], p[`${s}Y`], p[`${s}Z`]).applyQuaternion(qDada).add(bahu);
    const siku = i ? p.siKa : p.siKi;
    const kutub = new V(tanda * campur(0.45, 1, siku), campur(-1, -0.35, siku), -0.45).applyQuaternion(qDada);
    return ik(pangkal, tangan, LENGAN, HASTA, kutub);
  });

  const leher = new V(0, 0.075, 0.0).applyQuaternion(qDada).add(bahu);
  // Kepala menahan sebagian gerak dada dan sesekali melirik kamera.
  let qKepala = qAkar.clone().multiply(
    eulerQ(p.dadaX * 0.35 + p.kepalaX, p.dadaY * 0.4 + p.kepalaY, p.dadaZ * 0.3 + p.kepalaZ),
  );
  if (kamera) {
    const d = kamera.clone().sub(leher).applyQuaternion(qAkar.clone().invert());
    const sudut = Math.atan2(d.x, d.z);
    const angkat = Math.atan2(d.y - 0.15, Math.hypot(d.x, d.z));
    const minat = 0.6 * halus(Math.abs(sudut), 1.7, 1.0);
    const lirik = eulerQ(-klem(angkat, -0.35, 0.3) + p.kepalaX * 0.5, klem(sudut, -0.9, 0.9), p.dadaZ * 0.3 + p.kepalaZ);
    qKepala = qKepala.slerp(qAkar.clone().multiply(lirik), minat);
  }
  const kepala = new V(0, 0.215, 0.018).applyQuaternion(qKepala).add(leher);
  return { p, akar, qAkar, qPinggul, qDada, qKepala, pinggul, pinggang, bahu, leher, kepala, tungkai, lengan };
};
type Rangka = ReturnType<typeof rangka>;

/* ================================================================== */
/* Permukaan lentur: badan, lengan, kaki, dan kain mengikuti sendi      */
/* ================================================================== */

class Selubung {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  constructor(private cincin: number, private ruas: number, bahan: THREE.Material) {
    const g = new THREE.BufferGeometry();
    const n = cincin * (ruas + 1);
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i < cincin; i++)
      for (let j = 0; j <= ruas; j++) {
        const k = i * (ruas + 1) + j;
        uv[k * 2] = j / ruas;
        uv[k * 2 + 1] = i / (cincin - 1);
        if (i < cincin - 1 && j < ruas) {
          const a = k + ruas + 1;
          idx.push(k, k + 1, a, k + 1, a + 1, a);
        }
      }
    g.setAttribute("position", this.pos);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, bahan);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  atur(i: number, c: V3, X: V3, Z: V3, rx: number, rz: number, pangkat = 1) {
    for (let j = 0; j <= this.ruas; j++) {
      const a = (j / this.ruas) * 2 * PI - PI;
      const s = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** pangkat * rx;
      const k = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** pangkat * rz;
      this.pos.setXYZ(i * (this.ruas + 1) + j, c.x + X.x * s + Z.x * k, c.y + X.y * s + Z.y * k, c.z + X.z * s + Z.z * k);
    }
  }
  /** Dorong kain ke luar bila ada anggota badan yang akan menembusnya. */
  dorong(ruas: [V3, V3][], jarak: number) {
    const v = new V();
    const ab = new V();
    const dekat = new V();
    for (let i = 0; i < this.pos.count; i++) {
      v.fromBufferAttribute(this.pos, i);
      for (const [a, b] of ruas) {
        ab.copy(b).sub(a);
        const u = klem(dekat.copy(v).sub(a).dot(ab) / ab.lengthSq());
        dekat.copy(a).addScaledVector(ab, u);
        const d = v.distanceTo(dekat);
        if (d < jarak && d > 1e-4) v.sub(dekat).multiplyScalar(jarak / d).add(dekat);
      }
      this.pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  selesai() {
    const g = this.mesh.geometry;
    this.pos.needsUpdate = true;
    g.computeVertexNormals();
    // Rapikan sambungan di punggung agar tidak tampak garis.
    const n = g.attributes.normal as THREE.BufferAttribute;
    const v = new V();
    for (let i = 0; i < this.cincin; i++) {
      const a = i * (this.ruas + 1);
      const b = a + this.ruas;
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
    n.needsUpdate = true;
  }
}

/** Tabung melengkung pangkal -> sendi -> ujung, dengan tekukan membulat. */
const isiTabung = (
  s: Selubung, n: number, g: Anggota, tekuk: number,
  jari: (u: number) => number, awal = 0, akhir = 1,
) => {
  const p1 = g.b.clone().lerp(g.a, tekuk);
  const p2 = g.b.clone().lerp(g.c, tekuk);
  const titik = (u: number) => {
    const a = 0.5 - tekuk * 0.5;
    const b = 0.5 + tekuk * 0.5;
    if (u < a) return g.a.clone().lerp(p1, u / a);
    if (u > b) return p2.clone().lerp(g.c, (u - b) / (1 - b));
    const w = (u - a) / (b - a);
    return p1.clone().multiplyScalar((1 - w) ** 2).addScaledVector(g.b, 2 * w * (1 - w)).addScaledVector(p2, w * w);
  };
  let X = new V().crossVectors(g.c.clone().sub(g.a), g.kutub).normalize();
  for (let i = 0; i < n; i++) {
    const u = campur(awal, akhir, i / (n - 1));
    const T = titik(Math.min(1, u + 0.01)).sub(titik(Math.max(0, u - 0.01))).normalize();
    X = X.addScaledVector(T, -X.dot(T)).normalize();
    const Z = new V().crossVectors(X, T);
    const r = jari(u);
    s.atur(i, titik(u), X, Z, r, r);
  }
  s.selesai();
};

/** Interpolasi halus melalui daftar [u, nilai...]. */
const profil = (tabel: number[][], u: number, kolom: number) => {
  let i = 0;
  while (i < tabel.length - 2 && u > tabel[i + 1][0]) i++;
  const a = tabel[i];
  const b = tabel[i + 1];
  const w = klem((u - a[0]) / (b[0] - a[0]));
  return campur(a[kolom], b[kolom], w * w * (3 - 2 * w));
};

/* ================================================================== */
/* Tekstur kanvas                                                       */
/* ================================================================== */

const kanvas = (w: number, h: number, f: (c: CanvasRenderingContext2D) => void, ulang = false) => {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  f(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (ulang) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

const isi = (c: CanvasRenderingContext2D, warna: string) => {
  c.fillStyle = warna;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
};

const batik = (c: CanvasRenderingContext2D, dasar: string, motif: string, titik: string, s: number) => {
  isi(c, dasar);
  const { width: w, height: h } = c.canvas;
  for (let y = 0; y <= h; y += s)
    for (let x = 0; x <= w; x += s) {
      // Motif kawung: empat kelopak mengelilingi satu titik.
      for (let k = 0; k < 4; k++) {
        c.save();
        c.translate(x, y);
        c.rotate(PI / 4 + (k * PI) / 2);
        c.beginPath();
        c.ellipse(s * 0.35, 0, s * 0.27, s * 0.14, 0, 0, 2 * PI);
        c.fillStyle = motif;
        c.fill();
        c.beginPath();
        c.ellipse(s * 0.35, 0, s * 0.15, s * 0.045, 0, 0, 2 * PI);
        c.fillStyle = dasar;
        c.fill();
        c.restore();
      }
      c.beginPath();
      c.arc(x + s / 2, y + s / 2, s * 0.07, 0, 2 * PI);
      c.fillStyle = titik;
      c.fill();
    }
};

const bintang = (c: CanvasRenderingContext2D, x: number, y: number, r: number, warna: string) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5 - PI / 2;
    const q = i % 2 ? r * 0.48 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fillStyle = warna;
  c.fill();
};

/* ================================================================== */
/* Kepala dan wajah                                                     */
/* ================================================================== */

const KEP = { x: 0.158, y: 0.186, z: 0.165 };
const rahang = (dy: number) => (dy < 0 ? 1 - 0.2 * dy * dy : 1 - 0.03 * dy);

/** Titik di permukaan kepala untuk suatu arah satuan. */
const titikKepala = (d: V3, tebal = 0) => {
  const s = rahang(d.y);
  return new V(d.x * KEP.x * s, d.y * KEP.y, d.z * KEP.z * (0.5 + 0.5 * s)).multiplyScalar(1 + tebal);
};
const zWajah = (x: number, y: number) => {
  const dy = klem(y / KEP.y, -0.98, 0.98);
  const s = rahang(dy);
  const dx = x / (KEP.x * s);
  return KEP.z * (0.5 + 0.5 * s) * Math.sqrt(Math.max(0.01, 1 - dy * dy - dx * dx));
};

const bolaBentuk = (f: (d: V3) => V3, a = 72, b = 56) => {
  const g = new THREE.SphereGeometry(1, a, b);
  const p = g.attributes.position as THREE.BufferAttribute;
  const d = new V();
  for (let i = 0; i < p.count; i++) {
    const q = f(d.fromBufferAttribute(p, i).normalize());
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  return g;
};

/** Tambalan yang menempel di wajah (mulut, gigi, lidah). */
class Tambalan {
  readonly mesh: THREE.Mesh;
  private pos: THREE.BufferAttribute;
  constructor(bahan: THREE.Material, private n = 20, private m = 5) {
    const g = new THREE.PlaneGeometry(1, 1, n, m);
    this.pos = g.attributes.position as THREE.BufferAttribute;
    this.mesh = new THREE.Mesh(g, bahan);
    this.mesh.frustumCulled = false;
  }
  atur(lebar: number, atas: (u: number) => number, bawah: (u: number) => number, maju: number) {
    for (let j = 0; j <= this.m; j++)
      for (let i = 0; i <= this.n; i++) {
        const u = (i / this.n) * 2 - 1;
        const x = u * lebar;
        const y = campur(atas(u), bawah(u), j / this.m);
        this.pos.setXYZ(j * (this.n + 1) + i, x, y, zWajah(x, y) + maju);
      }
    this.pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

type Gaya = {
  kulit: string; bibir: string; iris: string; alis: string; rambut: string;
  celana: string; sepatu: string; aksen: string;
  baju: THREE.Texture; lengan: THREE.Texture;
};

const buatGaya = (): Gaya[] => [
  {
    kulit: "#e2a273", bibir: "#a4553f", iris: "#5a3214", alis: "#1c120e", rambut: "#20140f",
    celana: "#27325e", sepatu: "#d4d4de", aksen: "#ff3b4e",
    baju: kanvas(1024, 512, (c) => {
      isi(c, "#d9203a");
      // Kaus putih di antara dua sisi jaket.
      c.fillStyle = "#d9d4c8";
      c.beginPath();
      c.moveTo(400, 0); c.lineTo(624, 0); c.lineTo(566, 512); c.lineTo(458, 512);
      c.fill();
      bintang(c, 512, 215, 46, "#ffb31a");
      c.strokeStyle = "#ffd35c";
      c.lineWidth = 9;
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(512 + 112 * s, 0); c.lineTo(512 + 54 * s, 512); c.stroke();
      }
      c.fillStyle = "#1d2247";
      c.fillRect(0, 462, 452, 50); c.fillRect(572, 462, 452, 50);
    }),
    lengan: kanvas(256, 256, (c) => {
      isi(c, "#d9203a");
      c.fillStyle = "#fbf6ea"; c.fillRect(20, 0, 16, 256); c.fillRect(48, 0, 16, 256);
      c.fillStyle = "#1d2247"; c.fillRect(0, 0, 256, 24);
    }),
  },
  {
    kulit: "#f3c39c", bibir: "#c4535a", iris: "#4b2a12", alis: "#3a2216", rambut: "#f2c14e",
    celana: "#f3e6cf", sepatu: "#e9b949", aksen: "#ffd35c",
    baju: kanvas(1024, 768, (c) => batik(c, "#0a6f73", "#f0c561", "#fff1c9", 64)),
    lengan: kanvas(256, 256, (c) => {
      batik(c, "#0a6f73", "#f0c561", "#fff1c9", 64);
      c.fillStyle = "#f0c561"; c.fillRect(0, 0, 256, 22);
    }),
  },
  {
    kulit: "#cd8c5f", bibir: "#a83a4c", iris: "#3a2010", alis: "#150d0b", rambut: "#2a1512",
    celana: "#6a35c9", sepatu: "#ff5fa8", aksen: "#ff5fa8",
    baju: kanvas(1024, 512, (c) => {
      isi(c, "#ffc21c");
      for (let i = 0; i < 26; i++) bintang(c, sisa(i * 157, 1024), 60 + sisa(i * 211, 400), 15 + 9 * acak(i), i % 2 ? "#ff5fa8" : "#ffffff");
      c.fillStyle = "#ffc21c"; c.beginPath(); c.arc(512, 230, 105, 0, 2 * PI); c.fill();
      bintang(c, 512, 235, 92, "#ff5fa8");
      c.fillStyle = "#6a35c9"; c.fillRect(0, 468, 1024, 44);
    }),
    lengan: kanvas(256, 256, (c) => {
      isi(c, "#ffc21c");
      for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? "#ff5fa8" : "#6a35c9"; c.fillRect(0, i * 14, 256, 14); }
    }),
  },
];

const std = (warna: string, kasar = 0.7, lain: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color: warna, roughness: kasar, ...lain });

const jala = (g: THREE.BufferGeometry, m: THREE.Material, pos: Tiga = [0, 0, 0], rot: Tiga = [0, 0, 0], skala: Tiga = [1, 1, 1]) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(...pos);
  o.rotation.set(...rot);
  o.scale.set(...skala);
  o.castShadow = o.receiveShadow = true;
  return o;
};

const buatTangan = (kulit: THREE.Material, tanda: number) => {
  // +y = arah jari, +z = telapak, ibu jari ke arah tubuh.
  const grup = new THREE.Group();
  grup.add(jala(new THREE.SphereGeometry(1, 18, 14), kulit, [0, 0.042, 0], [0, 0, 0], [0.04, 0.05, 0.022]));
  const jari = [0, 1, 2, 3].map((i) => {
    const r = i === 3 ? 0.0098 : 0.0115;
    const l = [0.034, 0.038, 0.035, 0.027][i];
    const pangkal = new THREE.Group();
    pangkal.position.set(-tanda * (0.027 - i * 0.018), 0.076 - Math.abs(i - 1.2) * 0.004, 0);
    pangkal.rotation.z = tanda * (0.1 - i * 0.07);
    pangkal.add(jala(new THREE.CapsuleGeometry(r, l, 4, 8), kulit, [0, l / 2, 0]));
    const ujung = new THREE.Group();
    ujung.position.y = l;
    ujung.add(jala(new THREE.CapsuleGeometry(r * 0.92, l * 0.85, 4, 8), kulit, [0, l * 0.42, 0]));
    pangkal.add(ujung);
    grup.add(pangkal);
    return { pangkal, ujung };
  });
  const jempol = new THREE.Group();
  jempol.position.set(-tanda * 0.031, 0.03, 0.006);
  jempol.add(jala(new THREE.CapsuleGeometry(0.0135, 0.045, 4, 8), kulit, [0, 0.026, 0]));
  grup.add(jempol);
  return {
    grup,
    atur(genggam: number, tunjuk: number, acung: number) {
      jari.forEach(({ pangkal, ujung }, i) => {
        const g = i === 0 ? genggam * (1 - tunjuk) : genggam;
        pangkal.rotation.x = 0.1 + g * 1.5;
        ujung.rotation.x = 0.1 + g * 1.65;
      });
      jempol.rotation.set(campur(0.15 + genggam * 0.7, 0, acung), 0, tanda * campur(campur(0.75, 0.05, genggam), 1.45, acung));
    },
  };
};

const buatSepatu = (warna: string, aksen: string) => {
  const g = new THREE.Group();
  const bentuk = bolaBentuk((d) => {
    const depan = d.z > 0 ? 1 : 0;
    const y = Math.max(d.y, -0.45);
    return new V(d.x * (0.047 + 0.007 * depan), y * (0.07 - 0.024 * klem(d.z)), d.z * (0.085 + 0.045 * depan));
  }, 28, 20);
  g.add(jala(bentuk, std(warna, 0.45), [0, -0.028, 0.035]));
  const sol = bolaBentuk((d) => new V(d.x * 0.057, klem(d.y * 0.06, -0.013, 0.013), d.z * (d.z > 0 ? 0.138 : 0.095)), 28, 16);
  g.add(jala(sol, std("#c9c9d4", 0.6, { emissive: aksen, emissiveIntensity: 0.4 }), [0, -0.069, 0.035]));
  g.add(jala(new THREE.TorusGeometry(0.036, 0.011, 8, 20), std(aksen, 0.6), [0, 0.012, 0], [PI / 2, 0, 0]));
  return g;
};

const buatKepala = (siapa: number, gy: Gaya, kulit: THREE.Material) => {
  const grup = new THREE.Group();
  const isiKepala = new THREE.Group();
  isiKepala.scale.setScalar(1.13);
  grup.add(isiKepala);
  isiKepala.add(jala(bolaBentuk((d) => titikKepala(d)), kulit));

  // Hidung dan telinga
  isiKepala.add(jala(new THREE.SphereGeometry(1, 20, 16), kulit, [0, -0.034, zWajah(0, -0.034) + 0.004], [-0.25, 0, 0], [0.021, 0.018, 0.021]));
  if (siapa !== 1)
    for (const s of [-1, 1])
      isiKepala.add(jala(new THREE.SphereGeometry(1, 18, 14), kulit, [s * 0.157, -0.012, -0.004], [0, s * 0.35, s * -0.12], [0.016, 0.037, 0.026]));

  // Mata
  const teksturMata = kanvas(1024, 512, (c) => {
    isi(c, "#d3d3dc");
    const x = 256, y = 256;
    const g = c.createRadialGradient(x, y + 20, 10, x, y, 82);
    g.addColorStop(0, "#c98a4a"); g.addColorStop(0.75, gy.iris); g.addColorStop(1, "#140a06");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 82, 0, 2 * PI); c.fill();
    c.fillStyle = "#070405"; c.beginPath(); c.arc(x, y, 43, 0, 2 * PI); c.fill();
    c.fillStyle = "#ffffff"; c.beginPath(); c.arc(x + 27, y - 33, 19, 0, 2 * PI); c.fill();
    c.beginPath(); c.arc(x - 26, y + 30, 9, 0, 2 * PI); c.fill();
  });
  const bahanMata = new THREE.MeshStandardMaterial({ map: teksturMata, roughness: 0.25, emissive: "#ffffff", emissiveMap: teksturMata, emissiveIntensity: 0.05 });
  const gelap = std("#1a0f0d", 0.6);
  const R = 0.036;
  const mata = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.06, 0.014, zWajah(0.06, 0.014) - 0.0085);
    g.rotation.y = s * 0.3;
    g.scale.set(0.98, 1.2, 0.62);
    const bola = jala(new THREE.SphereGeometry(R, 32, 24), bahanMata);
    bola.castShadow = bola.receiveShadow = false;
    const atas = jala(new THREE.SphereGeometry(R * 1.05, 28, 12, 0, 2 * PI, 0, PI / 2), kulit);
    const bulu = jala(new THREE.TorusGeometry(R * 1.06, siapa === 0 ? 0.0021 : 0.0032, 6, 28, PI), gelap, [0, 0, 0], [PI / 2, 0, 0]);
    atas.add(bulu);
    const bawah = jala(new THREE.SphereGeometry(R * 1.04, 28, 12, 0, 2 * PI, PI / 2, PI / 2), kulit);
    g.add(bola, atas, bawah);
    isiKepala.add(g);
    return { bola, atas, bawah };
  });

  // Alis
  const alis = [-1, 1].map((s) => {
    const titik = [0.028, 0.055, 0.08, 0.096].map((x, i) => {
      const y = 0.069 + [0, 0.01, 0.009, 0][i];
      return new V(s * x, y, zWajah(x, y) + 0.003);
    });
    const m = jala(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(titik), 16, siapa === 0 ? 0.0062 : 0.0044, 8), std(gy.alis, 0.9));
    isiKepala.add(m);
    return m;
  });

  // Rona pipi
  const rona = kanvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, "rgba(255,90,90,0.5)"); g.addColorStop(1, "rgba(255,90,90,0)");
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.07, 0.055, 8, 8);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + s * 0.088;
      const y = p.getY(i) - 0.048;
      p.setXYZ(i, x, y, zWajah(x, y) + 0.0016);
    }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: rona, transparent: true, depthWrite: false, roughness: 0.8 }));
    isiKepala.add(m);
  }

  // Mulut
  const bibir = new Tambalan(std(gy.bibir, 0.45));
  const rongga = new Tambalan(std("#4a0f16", 0.8));
  const lidah = new Tambalan(std("#e8616b", 0.5));
  const gigi = new Tambalan(std("#e6e4e4", 0.35));
  isiKepala.add(bibir.mesh, rongga.mesh, lidah.mesh, gigi.mesh);

  // Rambut / kerudung: kulit luar kepala yang menipis di daerah wajah
  const kain = std(siapa === 1 ? gy.rambut : gy.rambut, siapa === 1 ? 0.75 : 0.5);
  if (siapa === 1) {
    isiKepala.add(jala(bolaBentuk((d) => {
      const e = (d.x / 0.8) ** 2 + ((d.y + 0.1) / 0.74) ** 2;
      const m = d.z > 0 ? halus(e, 0.86, 1.04) : 1;
      const lipat = 0.01 * Math.sin(Math.atan2(d.x, d.y) * 9 + d.z * 5) * halus(-d.z, -0.6, 0.3);
      return titikKepala(d, -0.09 + m * (0.18 + lipat));
    }, 112, 88), kain));
    // Bros bunga
    const bros = new THREE.Group();
    bros.position.set(0.128, 0.105, 0.098);
    bros.rotation.set(-0.5, 0.85, 0);
    for (let i = 0; i < 6; i++)
      bros.add(jala(new THREE.SphereGeometry(0.0135, 12, 10), std("#ff6f91", 0.5), [Math.cos((i * PI) / 3) * 0.02, Math.sin((i * PI) / 3) * 0.02, 0]));
    bros.add(jala(new THREE.SphereGeometry(0.012, 12, 10), std("#ffffff", 0.3, { emissive: "#fff2b0", emissiveIntensity: 0.7 }), [0, 0, 0.008]));
    isiKepala.add(bros);
  } else {
    isiKepala.add(jala(bolaBentuk((d) => {
      const garis = d.z > 0
        ? campur(-0.02, siapa === 0 ? 0.56 : 0.6, halus(d.z, 0.12, 0.62))
        : campur(-0.02, siapa === 0 ? -0.5 : -0.62, halus(-d.z, 0, 0.6));
      const poni = siapa === 2 ? 0.12 * Math.sin(d.x * 5 + 0.6) * klem(d.z) : 0.05 * Math.sin(d.x * 22) * klem(d.z);
      const m = halus(d.y - garis - poni, -0.05, 0.05);
      const helai = 0.009 * Math.sin(Math.atan2(d.x, d.z) * 34 + d.y * 6);
      const jambul = siapa === 0
        ? 0.24 * Math.exp(-(((d.x - 0.12) / 0.42) ** 2) - ((d.y - 0.8) / 0.28) ** 2 - ((d.z - 0.55) / 0.33) ** 2)
        : 0;
      return titikKepala(d, -0.07 + m * (0.17 + helai + jambul));
    }, 128, 96), kain));
  }

  if (siapa === 0) {
    // Topi pesta
    const topi = new THREE.Group();
    topi.position.set(-0.052, 0.175, -0.03);
    topi.rotation.set(-0.12, 0, 0.3);
    const garis = kanvas(256, 256, (c) => {
      isi(c, "#22b8e6");
      c.lineWidth = 26;
      c.strokeStyle = "#ffd93b";
      for (let i = -4; i < 9; i++) { c.beginPath(); c.moveTo(i * 64, 256); c.lineTo(i * 64 + 128, 0); c.stroke(); }
    });
    topi.add(jala(new THREE.ConeGeometry(0.078, 0.19, 32, 1, true), new THREE.MeshStandardMaterial({ map: garis, roughness: 0.5, side: THREE.DoubleSide }), [0, 0.095, 0]));
    topi.add(jala(new THREE.TorusGeometry(0.078, 0.009, 8, 32), std("#ff4d6d", 0.8), [0, 0.004, 0], [PI / 2, 0, 0]));
    topi.add(jala(new THREE.IcosahedronGeometry(0.03, 1), std("#ff4d6d", 0.9, { flatShading: true }), [0, 0.195, 0]));
    isiKepala.add(topi);
  }

  const pegas: THREE.Group[] = [];
  if (siapa === 2) {
    // Bando dengan dua bintang bergoyang
    isiKepala.add(jala(new THREE.TorusGeometry(0.176, 0.0085, 8, 40, PI), std("#ff5fa8", 0.4), [0, 0.012, 0.02], [0.06, 0, 0]));
    const bentuk = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 5 + PI / 2;
      const r = i % 2 ? 0.016 : 0.034;
      if (i) bentuk.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else bentuk.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const gb = new THREE.ExtrudeGeometry(bentuk, { depth: 0.008, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.075, 0.172, 0.03);
      g.add(jala(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 6), std("#ff5fa8"), [0, 0.04, 0]));
      g.add(jala(gb, std("#ffe15a", 0.4, { emissive: "#ffb700", emissiveIntensity: 0.9 }), [0, 0.108, -0.004]));
      isiKepala.add(g);
      pegas.push(g);
    }
    for (const s of [-1, 1]) isiKepala.add(jala(new THREE.SphereGeometry(0.0105, 12, 10), std("#ffe15a", 0.3, { emissive: "#ffb700", emissiveIntensity: 0.4 }), [s * 0.166, -0.056, 0.004]));
  }

  return {
    grup,
    atur(t: number, buka: number, girang: number) {
      // Kedipan tiap 2–4 detik; mata menyipit saat tertawa.
      const siklus = 2.7 + siapa * 0.5;
      const k = sisa(t + siapa * 1.3, siklus);
      const kedip = k < 0.2 ? Math.sin((PI * k) / 0.2) : 0;
      for (const [i, m] of mata.entries()) {
        const lirik = 0.12 * Math.sin(t * 0.9 + siapa);
        m.bola.rotation.set(0, lirik - (i ? 1 : -1) * 0.24, 0);
        m.atas.rotation.x = campur(campur(-0.86, -0.66, girang), 0.62, kedip);
        m.bawah.rotation.x = campur(campur(1.15, 0.86, girang), 0.62, kedip);
      }
      for (const [i, a] of alis.entries()) {
        a.position.y = 0.005 * girang + 0.005 * buka;
        a.rotation.z = (i ? 1 : -1) * -0.03 * girang;
      }
      const w = 0.054 + 0.008 * girang;
      const y = -0.078;
      const lekuk = (u: number) => 0.02 * u * u;
      const tepi = (u: number) => Math.sqrt(Math.max(0, 1 - u * u));
      const h = 0.012 + 0.04 * buka;
      const atas = (u: number) => y + lekuk(u) - 0.001 * tepi(u);
      const bawah = (u: number) => atas(u) - h * tepi(u) ** 0.9;
      bibir.atur(w + 0.006, (u) => atas(u) + 0.0055 * tepi(u), (u) => bawah(u) - 0.007 * tepi(u), 0.0015);
      rongga.atur(w, atas, bawah, 0.0028);
      gigi.atur(w * 0.88, (u) => atas(u * 0.88) - 0.0005, (u) => Math.max(bawah(u * 0.88), atas(u * 0.88) - 0.0125 * tepi(u) ** 0.5), 0.0042);
      const lb = w * 0.6;
      lidah.atur(lb, (u) => Math.min(atas(u * 0.6) - 0.013, bawah(u * 0.6) + h * 0.42 * tepi(u)), (u) => bawah(u * 0.6) + 0.0012, 0.0036);
      lidah.mesh.visible = buka > 0.3;
      pegas.forEach((g, i) => {
        g.rotation.set(0.22 * Math.sin(t * 4 * PI + i), 0, (i ? -1 : 1) * 0.2 + 0.16 * Math.sin(t * 2 * PI + i * 0.5));
      });
    },
  };
};

/* ================================================================== */
/* Penari                                                               */
/* ================================================================== */

const KAOS = [
  [0, 0.178, 0.142], [0.12, 0.172, 0.136], [0.34, 0.146, 0.114], [0.62, 0.17, 0.122], [0.8, 0.186, 0.114],
  [0.88, 0.172, 0.1], [0.95, 0.105, 0.08], [1, 0.062, 0.062],
];

const buatPenari = (siapa: number, gy: Gaya) => {
  const grup = new THREE.Group();
  const kulit = std(gy.kulit, 0.55);
  const bahanBaju = new THREE.MeshStandardMaterial({ map: gy.baju, roughness: 0.7 });
  const bahanLengan = new THREE.MeshStandardMaterial({ map: gy.lengan, roughness: 0.7 });
  const bahanCelana = std(gy.celana, 0.8);

  const baju = new Selubung(26, 40, bahanBaju);
  const celana = new Selubung(10, 32, bahanCelana);
  const leher = new Selubung(6, 20, kulit);
  const lengan = [0, 1].map(() => new Selubung(26, 18, bahanLengan));
  const pergelangan = [0, 1].map(() => new Selubung(4, 14, kulit));
  const tungkai = [0, 1].map(() => new Selubung(28, 20, bahanCelana));
  const betis = [0, 1].map(() => new Selubung(4, 14, kulit));
  // Bola sendi menutup celah pinggul-paha ketika kaki terbuka.
  const sendiPaha = [0, 1].map(() => jala(new THREE.SphereGeometry(0.098, 28, 20), bahanCelana));
  grup.add(...sendiPaha);
  const rok = siapa === 1 ? new Selubung(14, 48, new THREE.MeshStandardMaterial({ map: gy.baju, roughness: 0.7, side: THREE.DoubleSide })) : null;
  const kerudung = siapa === 1 ? new Selubung(16, 48, std(gy.rambut, 0.75, { side: THREE.DoubleSide })) : null;
  const ekor = siapa === 2 ? new Selubung(20, 18, std(gy.rambut, 0.5)) : null;
  for (const s of [baju, celana, leher, ...lengan, ...pergelangan, ...tungkai, ...betis, rok, kerudung, ekor]) if (s) grup.add(s.mesh);

  const kepala = buatKepala(siapa, gy, kulit);
  grup.add(kepala.grup);
  const ikat = jala(new THREE.TorusGeometry(0.036, 0.014, 10, 22), std("#ff5fa8", 0.6));
  if (siapa === 2) grup.add(ikat);
  const tangan = [buatTangan(kulit, 1), buatTangan(kulit, -1)];
  const sepatu = [buatSepatu(gy.sepatu, gy.aksen), buatSepatu(gy.sepatu, gy.aksen)];
  grup.add(tangan[0].grup, tangan[1].grup, ...sepatu);

  const arah = (q: THREE.Quaternion, x: number, y: number, z: number) => new V(x, y, z).applyQuaternion(q);

  const atur = (t: number, kamera: V3): Rangka => {
    const r = rangka(siapa, t, kamera);
    const { p } = r;

    /* Badan */
    const tulang = (h: number) => {
      const w = halus(h, 0.02, 0.3);
      const q = r.qPinggul.clone().slerp(r.qDada, w);
      const c = h < 0.15
        ? arah(r.qPinggul, 0, h, 0).add(r.pinggul)
        : arah(r.qDada, 0, h - 0.15, 0).add(r.pinggang);
      return { q, c };
    };
    for (let i = 0; i < 26; i++) {
      const u = i / 25;
      const { q, c } = tulang(campur(-0.03, 0.5, u));
      baju.atur(i, c, arah(q, 1, 0, 0), arah(q, 0, 0, 1), profil(KAOS, u, 1), profil(KAOS, u, 2));
    }
    baju.selesai();
    for (let i = 0; i < 10; i++) {
      const u = i / 9;
      const { q, c } = tulang(campur(-0.15, 0.06, u));
      const k = Math.sqrt(klem(u * 1.6 + 0.02));
      celana.atur(i, c, arah(q, 1, 0, 0), arah(q, 0, 0, 1), 0.162 * k, 0.122 * k);
    }
    celana.selesai();
    celana.mesh.visible = siapa !== 1; // tertutup tunik
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      const a = arah(r.qDada, 0, 0.02, 0).add(r.bahu);
      const b = arah(r.qKepala, 0, -0.12, -0.012).add(r.kepala);
      const q = r.qDada.clone().slerp(r.qKepala, u);
      leher.atur(i, a.lerp(b, u), arah(q, 1, 0, 0), arah(q, 0, 0, 1), campur(0.064, 0.054, u), campur(0.062, 0.054, u));
    }
    leher.selesai();

    /* Lengan dan tangan */
    r.lengan.forEach((g, i) => {
      const lebar = siapa === 0 ? 0.006 : 0;
      isiTabung(lengan[i], 26, g, 0.34, (u) => {
        const ujungAtas = Math.sqrt(klem(u * 14 + 0.05));
        return (campur(0.066, 0.046, halus(u, 0, 0.8)) + lebar + (u > 0.9 ? 0.004 : 0)) * ujungAtas;
      }, 0, 0.965);
      isiTabung(pergelangan[i], 4, g, 0.34, () => 0.027, 0.9, 1);
      const tanda = i ? -1 : 1;
      const jempol = i ? p.jempolKa : p.jempolKi;
      const naik = klem((i ? p.kaY : p.kiY) / 0.35);
      const Y = g.c.clone().sub(g.b).normalize().lerp(arah(r.qDada, 0, 0.1, 1), jempol * 0.8).normalize();
      const telapak = arah(r.qDada, -tanda * (1 - naik), 0, 0.25 + naik);
      const Z = telapak.addScaledVector(Y, -telapak.dot(Y)).normalize();
      const X = new V().crossVectors(Y, Z);
      const T = tangan[i].grup;
      T.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      T.position.copy(g.c).addScaledVector(Y, -0.006);
      T.scale.setScalar(1.12);
      tangan[i].atur(i ? p.genggamKa : p.genggamKi, i ? p.tunjukKa : p.tunjukKi, jempol);
    });

    /* Kaki dan sepatu */
    r.tungkai.forEach((g, i) => {
      sendiPaha[i].position.copy(g.a);
      isiTabung(tungkai[i], 28, g, 0.3, (u) => campur(0.092, siapa === 1 ? 0.062 : 0.054, halus(u, 0, 0.75)) + (siapa === 0 && u > 0.88 ? 0.006 : 0), 0, 0.93);
      isiTabung(betis[i], 4, g, 0.3, () => 0.036, 0.88, 1);
      const angkat = i ? p.fkaY : p.fkiY;
      const maju = i ? p.fkaZ : p.fkiZ;
      const jungkit = campur(klem(angkat * 4 + p.lompat * 2.2, 0, 0.75), -0.55, klem((maju - 0.3) * 4));
      sepatu[i].quaternion.copy(r.qAkar).multiply(eulerQ(jungkit, i ? -0.24 : 0.24, 0));
      sepatu[i].position.copy(g.c);
    });

    /* Kain yang menyusul gerak badan */
    if (rok) {
      const lutut = r.tungkai[0].b.clone().add(r.tungkai[1].b).multiplyScalar(0.5);
      const buka = r.tungkai[0].b.distanceTo(r.tungkai[1].b) / 2;
      const X0 = arah(r.qPinggul, 1, 0, 0);
      const X1 = r.tungkai[0].b.clone().sub(r.tungkai[1].b).normalize();
      for (let i = 0; i < 14; i++) {
        const u = 1 - i / 13; // 0 di pinggang, 1 di tepi bawah
        const c = arah(r.qPinggul, 0, 0.08, 0).add(r.pinggul).lerp(lutut.clone().add(new V(0, 0.02, 0)), u);
        const X = X0.clone().lerp(X1, u * 0.85).setY(X0.y * (1 - u)).normalize();
        const Z = new V().crossVectors(X, new V(0, 1, 0)).normalize();
        const kibas = 1 + 0.05 * u * Math.sin(t * 2 * PI + u * 3);
        const maju = Math.abs(r.tungkai[0].b.clone().sub(r.tungkai[1].b).dot(Z)) / 2;
        rok.atur(i, c, X, Z, campur(0.155, Math.max(0.19, buka + 0.115), halus(u, 0, 0.8)) * kibas, campur(0.122, 0.145 + maju, halus(u, 0, 0.45)) * kibas, campur(1, 0.72, halus(u)));
      }
      rok.dorong(r.tungkai.map((g) => [g.a, g.b]), 0.108);
      rok.selesai();
    }
    if (kerudung) {
      const TABEL = [[0, 0.155, 0.15], [0.3, 0.118, 0.12], [0.5, 0.13, 0.122], [0.72, 0.205, 0.14], [1, 0.232, 0.168]];
      for (let i = 0; i < 16; i++) {
        const u = 1 - i / 15;
        const w = halus(u, 0.1, 0.6);
        const q = r.qKepala.clone().slerp(r.qDada, w);
        const a = arah(r.qKepala, 0, -0.075, -0.012).add(r.kepala);
        const b = arah(r.qDada, 0, -0.105, 0.008).add(r.bahu);
        const lambai = 0.012 * u * Math.sin(t * 2 * PI - 1);
        kerudung.atur(i, a.lerp(b, u).add(arah(r.qDada, lambai, 0, 0)), arah(q, 1, 0, 0), arah(q, 0, 0, 1), profil(TABEL, u, 1), profil(TABEL, u, 2));
      }
      kerudung.dorong([[r.lengan[0].a, r.lengan[1].a]], 0.108);
      kerudung.dorong(r.lengan.map((g) => [g.a, g.b.clone().lerp(g.a, 0.4)]), 0.082);
      kerudung.selesai();
    }
    if (ekor) {
      // Kuncir memakai posisi kepala beberapa saat sebelumnya, jadi terayun wajar.
      const titik = [0, 1, 2, 3, 4].map((i) => {
        const q = i ? rangka(siapa, Math.max(0, t - i * 0.05), kamera) : r;
        const lokal = [[0, 0.15, -0.15], [0, 0.25, -0.22], [0, 0.17, -0.33], [0, 0.0, -0.34], [0, -0.16, -0.28]][i];
        return arah(q.qKepala, lokal[0], lokal[1], lokal[2]).add(q.kepala);
      });
      const kurva = new THREE.CatmullRomCurve3(titik);
      let X = arah(r.qKepala, 1, 0, 0);
      for (let i = 0; i < 20; i++) {
        const u = i / 19;
        const T = kurva.getTangent(u);
        X = X.addScaledVector(T, -X.dot(T)).normalize();
        const jari = profil([[0, 0.03], [0.35, 0.068], [0.7, 0.05], [1, 0.004]], u, 1);
        ekor.atur(i, kurva.getPoint(u), X, new V().crossVectors(X, T), jari, jari * 0.85);
      }
      ekor.selesai();
      ikat.position.copy(kurva.getPoint(0.03));
      ikat.quaternion.setFromUnitVectors(new V(0, 0, 1), kurva.getTangent(0.03));
    }

    kepala.grup.position.copy(r.kepala);
    kepala.grup.quaternion.copy(r.qKepala);
    const seru = Math.max(halus(t, 39.7, 40) * halus(t, 43.5, 42), halus(t, 54, 54.5));
    const nyanyi = 0.45 + 0.35 * Math.sin(t * 2 * PI + siapa * 1.7) * Math.sin(t * 0.8 + siapa * 2);
    // Meneriakkan angka tiap detik saat hitung mundur.
    const teriak = t > HITUNG && t < PUNCAK ? 0.95 * Math.exp(-sisa(t, 1) * 2.4) + 0.1 : 0;
    kepala.atur(t, klem(Math.max(nyanyi, seru * 0.95, teriak)), klem(0.45 + 0.4 * Math.sin(t * 0.7 + siapa * 2) + seru));
    return r;
  };
  return { grup, atur };
};

/* ================================================================== */
/* Kamera: 22 bidikan, dipotong mengikuti irama musik                   */
/* ================================================================== */

type Bidikan = { mulai: number; f: (u: number, t: number) => { pos: Tiga; ke: Tiga; fov: number; miring?: number } };
const antar = (a: Tiga, b: Tiga, u: number): Tiga => [campur(a[0], b[0], u), campur(a[1], b[1], u), campur(a[2], b[2], u)];
const kitar = (sudut: number, jarak: number, y: number, cx = 0, cz = 0.15): Tiga => [cx + Math.sin(sudut) * jarak, y, cz + Math.cos(sudut) * jarak];

const BIDIKAN: Bidikan[] = [
  // Pembuka: dari langit turun ke atap
  { mulai: 0, f: (u) => { const s = halus(u); return { pos: antar([2.6, 9.5, 14], [0.5, 1.7, 7.4], s), ke: antar([0, 11, -14], [0, 1.75, 0], s), fov: campur(50, 42, s) }; } },
  // Seluruh badan dari depan, mendekat perlahan
  { mulai: 4, f: (u) => ({ pos: [campur(-0.5, 0.3, u), 1.2, campur(6.7, 5.9, u)], ke: [0, 1.5, 0], fov: 42 }) },
  // Bergantian ketiga tokoh
  { mulai: 8, f: (u) => ({ pos: [campur(-2.0, -1.65, u), 0.95, 2.35], ke: [-0.84, 1.33, 0], fov: 42, miring: -0.05 }) },
  { mulai: 10, f: (u) => ({ pos: [campur(0.45, 0.1, u), 1.5, campur(2.7, 2.45, u)], ke: [0, 1.4, 0.42], fov: 42 }) },
  { mulai: 12, f: (u) => ({ pos: [campur(2.2, 1.75, u), 1.05, 2.25], ke: [0.85, 1.35, 0], fov: 42, miring: 0.05 }) },
  // Mengitari kelompok
  { mulai: 14, f: (u) => ({ pos: kitar(campur(-1.25, 0.95, u), 5.4, campur(0.8, 1.6, u)), ke: [0, 1.4, 0.1], fov: 45 }) },
  // Langkah kaki di lantai menyala
  { mulai: 18, f: (u) => ({ pos: [campur(-1.1, 1.1, u), 0.16, 3.1], ke: [campur(-0.85, 0.85, u), 0.3, 0.1], fov: 27, miring: 0.04 }) },
  // Dari atas
  { mulai: 20, f: (u) => { const a = campur(0.2, 1.5, u); return { pos: [Math.sin(a) * 0.9, campur(5.2, 6.6, u), 0.15 + Math.cos(a) * 0.9], ke: [0, 0.6, 0.15], fov: 48 }; } },
  // Sangat rendah, langit penuh kembang api
  { mulai: 24, f: (u) => ({ pos: [campur(0.9, -0.7, u), 0.22, 3.7], ke: [0, 1.75, 0], fov: 60 }) },
  // Dari belakang penari menghadap kota
  { mulai: 28, f: (u) => ({ pos: [campur(-1.4, 1.1, u), campur(1.5, 1.95, u), -4.3], ke: [0, 1.85, 1], fov: 54 }) },
  // Geser menyamping
  { mulai: 32, f: (u) => ({ pos: [campur(3.3, 1.2, u), 1.3, campur(4.4, 5.4, u)], ke: [campur(0.15, 0, u), 1.35, 0], fov: 45 }) },
  // Hitung mundur 5-4-3-2-1
  { mulai: 35, f: (u) => ({ pos: [0, 1.5, campur(5.9, 5.6, u)], ke: [0, 1.5, 0], fov: 42 }) },
  { mulai: 36, f: (u) => ({ pos: [-1.3, 1.25, campur(2.0, 1.85, u)], ke: [-0.86, 1.46, 0.05], fov: 40, miring: -0.05 }) },
  { mulai: 37, f: (u) => ({ pos: [1.3, 1.25, campur(2.0, 1.85, u)], ke: [0.86, 1.46, 0.05], fov: 40, miring: 0.05 }) },
  { mulai: 38, f: (u) => ({ pos: [0, 1.3, campur(2.25, 2.05, u)], ke: [0, 1.46, 0.45], fov: 42 }) },
  { mulai: 39, f: (u) => ({ pos: [0, 0.7, campur(5.0, 4.6, u)], ke: [0, 1.3, 0.1], fov: 48 }) },
  // Puncak: melesat mundur dan naik
  { mulai: 40, f: (u) => { const s = 1 - (1 - u) ** 2.2; return { pos: antar([0, 0.55, 4.6], [0.6, 2.5, 8.6], s), ke: antar([0, 1.7, 0], [0, 2.9, -2], s), fov: 50 }; } },
  { mulai: 44, f: (u) => ({ pos: [campur(-2.3, -1.7, u), 0.45, campur(3.7, 3.5, u)], ke: [-0.1, 1.55, 0.1], fov: 55, miring: -0.07 }) },
  { mulai: 46, f: (u) => ({ pos: [campur(1.5, 1.1, u), 1.6, 2.9], ke: [0.45, 1.4, 0.15], fov: 44, miring: 0.04 }) },
  // Putaran cepat 360 derajat
  { mulai: 48, f: (u) => ({ pos: kitar(campur(0.5, 0.5 + 2 * PI, halus(u) * 0.5 + u * 0.5), 4.9, 1.05 + 0.5 * Math.sin(u * PI)), ke: [0, 1.35, 0.15], fov: 50 }) },
  { mulai: 52, f: (u) => ({ pos: [campur(-0.9, 0.5, u), campur(3.6, 2.7, u), campur(3.4, 3.9, u)], ke: [0, 1.05, 0.1], fov: 46, miring: 0.05 }) },
  // Penutup: merangkul, lalu kamera menjauh memperlihatkan kota
  { mulai: 54, f: (u) => { const s = halus(u, 0.1, 0.8); return { pos: antar([0.25, 1.15, 4.4], [1.5, 4.8, 13], s), ke: antar([0, 1.4, 0], [0, 5.6, -8], s), fov: campur(44, 52, s) }; } },
];

const indeksBidikan = (t: number) => {
  let i = BIDIKAN.length - 1;
  while (i > 0 && t < BIDIKAN[i].mulai) i--;
  return i;
};

const aturKamera = (kamera: THREE.PerspectiveCamera, t: number, paksa?: number) => {
  const i = paksa ?? indeksBidikan(t);
  const akhir = BIDIKAN[i + 1]?.mulai ?? DURASI;
  const u = (t - BIDIKAN[i].mulai) / (akhir - BIDIKAN[i].mulai);
  const { pos, ke, fov, miring = 0 } = BIDIKAN[i].f(klem(u), t);
  // Goyangan tangan halus dan hentakan saat ledakan besar.
  const g = 0.012;
  const hentak = t >= PUNCAK ? 0.07 * Math.exp(-(t - PUNCAK) * 3.5) : 0;
  kamera.position.set(
    pos[0] + g * Math.sin(t * 1.7) + hentak * Math.sin(t * 61),
    pos[1] + g * Math.sin(t * 2.3 + 1) + hentak * Math.sin(t * 53),
    pos[2],
  );
  kamera.fov = fov;
  kamera.up.set(Math.sin(miring), Math.cos(miring), 0);
  kamera.lookAt(...ke);
  kamera.updateProjectionMatrix();
  kamera.updateMatrixWorld();
};

/* ================================================================== */
/* Kembang api                                                          */
/* ================================================================== */

const WARNA = ["#ff3d5a", "#ffb52e", "#35d0ff", "#b45cff", "#4dff9a", "#ff62c0", "#fff0c8"].map((w) => new THREE.Color(w));

const RESEP: Record<Jenis, { n: number; ekor: number; panjang: number; umur: number; cepat: number; hambat: number; gravitasi: number }> = {
  bola: { n: 190, ekor: 13, panjang: 0.26, umur: 2.1, cepat: 1, hambat: 2.1, gravitasi: 1.7 },
  emas: { n: 130, ekor: 46, panjang: 1.15, umur: 3.6, cepat: 0.95, hambat: 1.7, gravitasi: 3.0 },
  cincin: { n: 110, ekor: 13, panjang: 0.24, umur: 2.0, cepat: 1.05, hambat: 2.0, gravitasi: 1.4 },
  palem: { n: 34, ekor: 46, panjang: 0.95, umur: 2.7, cepat: 1.1, hambat: 1.7, gravitasi: 3.0 },
  kerlip: { n: 260, ekor: 5, panjang: 0.12, umur: 2.6, cepat: 0.95, hambat: 2.6, gravitasi: 1.1 },
};

const buatKembangApi = () => {
  const grup = new THREE.Group();
  const geo = {} as Record<Jenis, THREE.BufferGeometry>;
  (Object.keys(RESEP) as Jenis[]).forEach((j, ij) => {
    const { n, ekor } = RESEP[j];
    const arah: number[] = [];
    const data: number[] = [];
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n;
      const a = i * 2.39996;
      const q = Math.sqrt(1 - y * y);
      let d = new V(Math.cos(a) * q, y, Math.sin(a) * q);
      if (j === "cincin") {
        // Cincin luar dan inti bola kecil di tengah
        const b = (i / (n * 0.65)) * 2 * PI;
        d = i < n * 0.65 ? new V(Math.cos(b), Math.sin(b) * 0.35, Math.sin(b)) : d.multiplyScalar(0.38);
      }
      if (j === "palem") d.setY(d.y * 0.6 + 0.45);
      const s = acak(i + ij * 1000);
      d.multiplyScalar(j === "cincin" ? 1 : 0.86 + 0.2 * s);
      for (let k = 0; k < ekor; k++) {
        arah.push(d.x, d.y, d.z);
        data.push(s, k / ekor);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(arah, 3));
    g.setAttribute("data", new THREE.Float32BufferAttribute(data, 2));
    geo[j] = g;
  });

  const lembut = kanvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,0.42)");
    g.addColorStop(0.6, "rgba(255,255,255,0.09)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });

  const dasar = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uUmur: { value: 0 }, uHidup: { value: 1 }, uEkor: { value: 1 }, uCepat: { value: 1 }, uHambat: { value: 1 },
      uGrav: { value: 1 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uKerlip: { value: 0 },
      uTitik: { value: 0.3 }, uSkala: { value: 1000 }, uTerang: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 data;
      uniform float uUmur, uHidup, uEkor, uCepat, uHambat, uGrav, uKerlip, uTitik, uSkala;
      varying float vI; varying float vC;
      void main() {
        float hidup = uHidup * (0.75 + 0.25 * data.x);
        float t = uUmur - data.y * uEkor * min(1.0, uUmur / 0.6);
        float e = 1.0 - exp(-uHambat * max(t, 0.0));
        vec3 p = position * uCepat * e / uHambat;
        p.y -= uGrav * (max(t, 0.0) - e / uHambat);
        float padam = 1.0 - smoothstep(0.45, 1.0, uUmur / hidup);
        float kepala = 1.0 - data.y;
        float kelip = mix(1.0, step(0.35, fract(sin(floor(uUmur * 15.0) * 12.9 + data.x * 311.0) * 437.5)) * 1.7, uKerlip * smoothstep(0.35, 0.8, uUmur));
        vI = padam * kepala * kepala * kelip * step(0.0, t);
        vC = clamp(uUmur / hidup * 1.3 + data.y * 0.5, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uTitik * (0.45 + 0.55 * kepala) * uSkala / max(1.0, -mv.z);
        gl_Position = vI < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uA, uB; uniform float uTerang;
      varying float vI; varying float vC;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = max(0.0, 1.0 - d); a *= a;
        vec3 c = mix(uA, uB, vC) + vec3(0.35) * a * (1.0 - vC);
        gl_FragColor = vec4(c * a * vI * uTerang, 1.0);
      }`,
  });

  // Posisi dunia dihitung dari bidikan yang aktif saat ledakan terjadi,
  // sehingga kembang api selalu jatuh di bagian langit yang terlihat.
  const kam = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 500);
  const daftar = LEDAKAN.map((l, i) => {
    const lihat = Math.min(DURASI, l.t + 0.45);
    aturKamera(kam, lihat, indeksBidikan(l.t + 0.02));
    const v = new V(l.x, l.y, 0.5).unproject(kam).sub(kam.position).normalize();
    if (v.y < 0.1) v.set(l.x * 0.6, 0.45, -1).normalize();
    const pusat = kam.position.clone().addScaledVector(v, l.jarak);
    pusat.y = Math.max(pusat.y, 11);
    const r = RESEP[l.jenis];
    const m = dasar.clone();
    const u = m.uniforms;
    const besar = 7.5 + 7.5 * l.kuat;
    const kunciUtama = l.jenis === "emas" ? WARNA[1] : WARNA[l.warna];
    u.uHidup.value = r.umur;
    u.uEkor.value = r.panjang;
    u.uCepat.value = besar * r.hambat * r.cepat;
    u.uHambat.value = r.hambat;
    u.uGrav.value = r.gravitasi;
    u.uA.value.copy(kunciUtama).multiplyScalar(1.45);
    u.uB.value.copy(l.jenis === "emas" ? new THREE.Color("#ff7a1c") : WARNA[(l.warna + 2 + (i % 3)) % 7]).multiplyScalar(1.1);
    u.uKerlip.value = l.jenis === "kerlip" ? 1 : l.jenis === "emas" ? 0.55 : 0.12;
    u.uTitik.value = l.jenis === "palem" ? 0.62 : l.jenis === "kerlip" ? 0.5 : l.jenis === "emas" ? 0.55 : 0.48;
    u.uTerang.value = l.jenis === "emas" ? 1.0 : 1.35;
    const titik = new THREE.Points(geo[l.jenis], m);
    titik.position.copy(pusat);
    titik.rotation.set(l.jenis === "palem" ? 0 : acak(i) * 0.9 - 0.45, acak(i + 9) * 6, l.jenis === "palem" ? 0 : acak(i + 5) - 0.5);
    titik.frustumCulled = false;
    const kilat = new THREE.Sprite(new THREE.SpriteMaterial({ map: lembut, color: kunciUtama, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    kilat.position.copy(pusat);
    const roket = new THREE.Sprite(new THREE.SpriteMaterial({ map: lembut, color: "#ffd9a0", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    grup.add(titik, kilat, roket);
    return { l, r, pusat, warna: kunciUtama, besar, titik, kilat, roket, u };
  });

  /** Mengembalikan warna cahaya gabungan yang menyinari adegan. */
  /** Kepadatan ledakan pada saat t; dipakai meredupkan kilatan yang bertumpuk. */
  const ramaiSaat = (t: number) =>
    LEDAKAN.reduce((n, l) => (t >= l.t ? n + l.kuat * Math.exp(-(t - l.t) * 2.3) : n), 0);
  const atur = (t: number, tinggi: number, fov: number) => {
    const redup = 1 / (1 + 0.55 * Math.max(0, ramaiSaat(t) - 1));
    const cahaya = new THREE.Color(0, 0, 0);
    const asal = new V();
    let bobot = 0;
    for (const d of daftar) {
      const s = t - d.l.t;
      const aktif = s >= 0 && s < d.r.umur;
      d.titik.visible = aktif;
      d.kilat.visible = s >= 0 && s < 1.6;
      d.roket.visible = s > -0.9 && s < 0;
      if (d.roket.visible) {
        const u = (s + 0.9) / 0.9;
        d.roket.position.copy(d.pusat).add(new V(0.5 * Math.sin(u * 9) * (1 - u), -24 * (1 - u) ** 1.7, 0));
        d.roket.scale.set(0.55, 3.4 * (1 - u) + 0.5, 1);
        d.roket.material.opacity = 0.9 * halus(u, 0, 0.2);
      }
      if (aktif) {
        d.u.uUmur.value = s;
        d.u.uTerang.value = (d.l.jenis === "emas" ? 1 : 1.35) * (0.45 + 0.55 * redup);
        d.u.uSkala.value = tinggi / (2 * Math.tan((fov * PI) / 360));
      }
      if (d.kilat.visible) {
        const e = Math.exp(-s * 9) * 1.5 + 0.2 * Math.exp(-s * 1.7);
        d.kilat.material.opacity = Math.min(1, e) * redup;
        d.kilat.scale.setScalar(d.besar * (1.5 + 1.3 * (1 - Math.exp(-s * 3))));
        const w = d.l.kuat * Math.exp(-s * 2.3) * halus(s, 0, 0.04);
        cahaya.add(d.warna.clone().multiplyScalar(w));
        asal.addScaledVector(d.pusat, w);
        bobot += w;
      }
    }
    // Rentetan besar tidak boleh membuat gambar memutih.
    const puncak = Math.max(cahaya.r, cahaya.g, cahaya.b);
    if (puncak > 0.75) cahaya.multiplyScalar((0.75 + 0.35 * (1 - Math.exp(-(puncak - 0.75)))) / puncak);
    if (bobot > 0) asal.divideScalar(bobot);
    else asal.set(0, 20, -40);
    return { cahaya, asal };
  };
  return { grup, atur };
};

/* ================================================================== */
/* Panggung, kota, dan langit                                           */
/* ================================================================== */

const buatKota = () => {
  const grup = new THREE.Group();
  const uniforms = { uCahaya: { value: new THREE.Color() }, uT: { value: 0 } };
  const bahan = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 ukuran; attribute float benih;
      varying vec2 vUv2; varying float vB; varying vec3 vN; varying float vY; varying float vD;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0);
        vN = normal; vB = benih; vY = w.y;
        float lebar = abs(normal.x) > 0.5 ? ukuran.z : ukuran.x;
        vUv2 = vec2((abs(normal.x) > 0.5 ? position.z : position.x) * lebar, position.y * ukuran.y);
        vec4 mv = viewMatrix * modelMatrix * w; vD = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCahaya; uniform float uT;
      varying vec2 vUv2; varying float vB; varying vec3 vN; varying float vY; varying float vD;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vB * 57.0) * 43758.5453); }
      void main() {
        vec3 dasar = mix(vec3(0.012, 0.016, 0.05), vec3(0.03, 0.03, 0.085), vB);
        dasar += uCahaya * 0.02 * (0.4 + max(0.0, vN.y) + 0.5 * smoothstep(-10.0, 20.0, vY));
        vec3 c = dasar;
        if (abs(vN.y) < 0.5) {
          vec2 g = vUv2 / vec2(1.25, 1.55);
          vec2 id = floor(g); vec2 f = fract(g);
          float nyala = step(0.6 + 0.2 * vB, h(id));
          nyala *= step(0.06, fract(h(id + 7.0) + uT * 0.012));
          float kotak = smoothstep(0.14, 0.2, f.x) * smoothstep(0.86, 0.8, f.x) * smoothstep(0.2, 0.28, f.y) * smoothstep(0.82, 0.74, f.y);
          vec3 w = mix(vec3(1.0, 0.66, 0.3), vec3(0.55, 0.78, 1.0), step(0.72, h(id + 3.0)));
          c += w * nyala * kotak * (0.2 + 0.55 * h(id + 11.0));
        }
        float kabut = smoothstep(35.0, 135.0, vD) * 0.75;
        c = mix(c, vec3(0.05, 0.035, 0.13) + uCahaya * 0.03, kabut * smoothstep(18.0, -14.0, vY) + kabut * 0.25);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const N = 420;
  const g = new THREE.BoxGeometry(1, 1, 1);
  const ukuran = new Float32Array(N * 3);
  const benih = new Float32Array(N);
  const m = new THREE.InstancedMesh(g, bahan, N);
  const lampu: number[] = [];
  const o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const a = acak(i) * 2 * PI;
    const r = 34 + 95 * Math.sqrt(acak(i + 500));
    const w = 4 + 6 * acak(i + 1000);
    const d = 4 + 6 * acak(i + 1500);
    // Ada koridor terbuka di arah Monas.
    const arahMonas = Math.abs(sisa(a - MONAS_SUDUT + PI, 2 * PI) - PI) < 0.16 && r < 80;
    const atas = arahMonas ? -14 : -13 + 25 * acak(i + 2000) ** 2.1 + (r - 34) * 0.05;
    const h = atas + 45;
    ukuran.set([w, h, d], i * 3);
    benih[i] = acak(i + 2500);
    o.position.set(Math.sin(a) * r, atas - h / 2, Math.cos(a) * r);
    o.rotation.y = Math.floor(acak(i + 3000) * 4) * 0.2;
    o.scale.set(w, h, d);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (atas > 3) lampu.push(o.position.x, atas + 0.6, o.position.z);
  }
  g.setAttribute("ukuran", new THREE.InstancedBufferAttribute(ukuran, 3));
  g.setAttribute("benih", new THREE.InstancedBufferAttribute(benih, 1));
  m.frustumCulled = false;
  grup.add(m);

  const gl = new THREE.BufferGeometry();
  gl.setAttribute("position", new THREE.Float32BufferAttribute(lampu, 3));
  const merah = new THREE.PointsMaterial({ color: "#ff2a2a", size: 0.9, transparent: true });
  grup.add(new THREE.Points(gl, merah));

  // Monas
  const monas = new THREE.Group();
  const marmer = new THREE.MeshStandardMaterial({ color: "#e9e4da", roughness: 0.8, emissive: "#b9c6ff", emissiveIntensity: 0.2 });
  const emas = new THREE.MeshStandardMaterial({ color: "#ffc648", roughness: 0.35, emissive: "#ff9d1a", emissiveIntensity: 1.3 });
  monas.add(jala(new THREE.CylinderGeometry(5.4, 2.6, 3, 4), marmer, [0, 6, 0], [0, PI / 4, 0]));
  const tugu = new THREE.CylinderGeometry(0.62, 2.0, 27, 4);
  monas.add(jala(tugu, marmer, [0, 20, 0], [0, PI / 4, 0]));
  monas.add(jala(new THREE.CylinderGeometry(1.7, 0.9, 1.3, 4), marmer, [0, 34, 0], [0, PI / 4, 0]));
  monas.add(jala(bolaBentuk((d) => new V(d.x * 0.95 * (1 - 0.6 * klem(d.y)), d.y * (d.y > 0 ? 3.1 : 0.9), d.z * 0.95 * (1 - 0.6 * klem(d.y))), 20, 16), emas, [0, 35.5, 0]));
  monas.position.set(Math.sin(MONAS_SUDUT) * 58, -17, Math.cos(MONAS_SUDUT) * 58);
  monas.traverse((x) => { x.castShadow = false; });
  grup.add(monas);

  return {
    grup,
    atur(t: number, cahaya: THREE.Color) {
      uniforms.uT.value = t;
      uniforms.uCahaya.value.copy(cahaya);
      merah.opacity = 0.35 + 0.65 * halus(Math.sin(t * 2.4), 0, 0.7);
    },
  };
};
const MONAS_SUDUT = PI + 0.17; // sedikit di samping papan tahun

const buatLangit = () => {
  const uniforms = { uCahaya: { value: new THREE.Color() }, uAsal: { value: new V(0, 0.4, -1) }, uT: { value: 0 } };
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(230, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms,
      vertexShader: `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uCahaya, uAsal; uniform float uT;
        float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main() {
          vec3 d = normalize(vD);
          float y = d.y;
          vec3 c = mix(vec3(0.075, 0.045, 0.16), vec3(0.014, 0.018, 0.075), smoothstep(-0.05, 0.42, y));
          c = mix(c, vec3(0.004, 0.006, 0.028), smoothstep(0.35, 0.95, y));
          c += vec3(0.16, 0.06, 0.09) * exp(-abs(y + 0.02) * 9.0);
          vec3 g = d * 95.0; vec3 id = floor(g);
          float s = h(id);
          float b = step(0.9925, s) * smoothstep(0.42, 0.0, length(fract(g) - 0.5));
          c += b * vec3(0.8, 0.88, 1.0) * (0.55 + 0.45 * sin(uT * 3.0 + s * 900.0)) * smoothstep(0.05, 0.35, y);
          float dekat = max(0.0, dot(d, normalize(uAsal)));
          c += uCahaya * (0.022 + 0.085 * pow(dekat, 7.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  m.renderOrder = -10;
  m.frustumCulled = false;
  return { mesh: m, uniforms };
};

/** Lantai: ubin LED berirama, bayangan lembut, dan pantulan nyata. */
const buatLantai = () => {
  const bayang = Array.from({ length: 9 }, () => new THREE.Vector4());
  const lantai = new Reflector(new THREE.PlaneGeometry(22, 22), {
    textureWidth: 540, textureHeight: 960, clipBias: 0.001, multisample: 0,
    shader: {
      name: "LantaiPesta",
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
        uT: { value: 0 }, uBayang: { value: bayang }, uCahaya: { value: new THREE.Color() }, uPesta: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix; varying vec4 vUvP; varying vec3 vW;
        void main() {
          vUvP = textureMatrix * vec4(position, 1.0);
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform float uT, uPesta; uniform vec4 uBayang[9]; uniform vec3 uCahaya;
        varying vec4 vUvP; varying vec3 vW;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec3 pelangi(float x) { return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.36, 0.68))); }
        void main() {
          vec2 p = vW.xz;
          vec3 V = normalize(cameraPosition - vW);
          float fres = 0.10 + 0.75 * pow(1.0 - max(V.y, 0.0), 3.0);
          vec2 uv = vUvP.xy / vUvP.w;
          float led = step(abs(p.x), 3.5) * step(abs(p.y), 3.5);
          vec2 g = led > 0.5 ? p / 0.7 : p / 1.1;
          vec2 id = floor(g); vec2 f = abs(fract(g) - 0.5);
          float tepi = max(f.x, f.y);
          // Riak kecil pada pantulan seperti lantai kaca.
          uv += 0.0022 * vec2(sin(p.x * 41.0 + p.y * 13.0), cos(p.y * 37.0));
          vec3 pantul = vec3(0.0);
          for (int i = -1; i <= 1; i++) pantul += texture2D(tDiffuse, uv + vec2(0.0, float(i) * 0.0035)).rgb;
          pantul = min(pantul / 3.0, vec3(3.0));
          vec3 c;
          if (led > 0.5) {
            float b = uT * 2.0;
            float ketuk = floor(b); float u = fract(b);
            float pola = mod(floor(ketuk / 8.0), 4.0);
            float x = pola < 1.0 ? h(id + ketuk) : pola < 2.0 ? length(id + 0.5) * 0.13 - b * 0.12
                    : pola < 3.0 ? (id.x + id.y) * 0.09 + b * 0.12 : mod(id.x + id.y + ketuk, 2.0) * 0.45 + ketuk * 0.07;
            float nyala = pola < 1.0 ? step(0.42, h(id * 1.7 + ketuk)) : 0.75;
            float denyut = 0.45 + 0.55 * exp(-u * 3.2);
            float bentuk = smoothstep(0.485, 0.45, tepi) * (0.55 + 0.45 * smoothstep(0.6, 0.0, length(f)));
            c = vec3(0.012, 0.012, 0.03) + pelangi(x) * nyala * denyut * bentuk * (0.42 + 0.2 * uPesta);
          } else {
            c = vec3(0.022, 0.02, 0.05) * smoothstep(0.495, 0.47, tepi) + 0.004;
            // Cahaya ubin merembes ke lantai di sekitarnya.
            vec2 luar = max(abs(p) - 3.5, 0.0);
            c += pelangi(uT * 0.24) * 0.09 * exp(-length(luar) * 1.7);
          }
          float gelap = 1.0;
          for (int i = 0; i < 9; i++) {
            float d = length(p - uBayang[i].xy) / uBayang[i].z;
            gelap *= 1.0 - uBayang[i].w * exp(-d * d * 2.2);
          }
          c *= gelap;
          c += uCahaya * 0.02 * gelap;
          c += pantul * fres * mix(0.65, 1.0, led) * mix(gelap, 1.0, 0.5);
          gl_FragColor = vec4(c, 1.0);
        }`,
    },
  });
  lantai.rotation.x = -PI / 2;
  const u = (lantai.material as THREE.ShaderMaterial).uniforms;
  return { mesh: lantai, u };
};

const buatPanggung = () => {
  const grup = new THREE.Group();
  const besi = std("#3b3f63", 0.45);
  // Tubuh gedung dan pagar kaca
  grup.add(jala(new THREE.BoxGeometry(22, 30, 22), std("#15172e", 0.9), [0, -15.02, 0]));
  const kaca = new THREE.MeshStandardMaterial({ color: "#7fa8ff", transparent: true, opacity: 0.1, roughness: 0.2, depthWrite: false });
  const rel = std("#8f9ad8", 0.4, { emissive: "#3c5cff", emissiveIntensity: 0.5 });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.rotation.y = (i * PI) / 2;
    const k = jala(new THREE.PlaneGeometry(15.6, 0.85), kaca, [0, 0.45, -7.8]);
    k.castShadow = false;
    g.add(k, jala(new THREE.BoxGeometry(15.7, 0.06, 0.09), rel, [0, 0.92, -7.8]));
    for (let j = 0; j <= 8; j++) g.add(jala(new THREE.BoxGeometry(0.05, 0.92, 0.05), besi, [-7.8 + j * 1.95, 0.46, -7.8]));
    grup.add(g);
  }

  // Tiang dan untaian lampu
  const sudut: Tiga[] = [[-5.2, 4.3, -5.4], [5.2, 4.3, -5.4], [5.2, 4.3, 5.4], [-5.2, 4.3, 5.4]];
  for (const [x, , z] of sudut) grup.add(jala(new THREE.CylinderGeometry(0.045, 0.06, 4.4, 10), besi, [x, 2.2, z]));
  const bohlam: V3[] = [];
  const kabel = new THREE.LineBasicMaterial({ color: "#2b2d4d" });
  for (let i = 0; i < 4; i++) {
    const a = new V(...sudut[i]);
    const b = new V(...sudut[(i + 1) % 4]);
    const titik = Array.from({ length: 25 }, (_, k) => {
      const u = k / 24;
      const p = a.clone().lerp(b, u);
      p.y -= 0.75 * 4 * u * (1 - u);
      if (k % 2) bohlam.push(p.clone().add(new V(0, -0.07, 0)));
      return p;
    });
    grup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(titik), kabel));
  }
  const bahanBohlam = new THREE.MeshBasicMaterial();
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 12, 10), bahanBohlam, bohlam.length);
  const mat = new THREE.Matrix4();
  bohlam.forEach((p, i) => im.setMatrixAt(i, mat.makeTranslation(p.x, p.y, p.z)));
  im.frustumCulled = false;
  grup.add(im);

  // Papan angka tahun
  // tiap angka disusun dari tabung neon; [x, y] dalam kotak 0,9 x 1,5
  const GORES: Record<string, { lengkung: [number, number][]; lurus?: [number, number][]; tutup?: boolean }> = {
    "2": { lengkung: [[-0.4, 0.36], [-0.28, 0.66], [0.02, 0.75], [0.34, 0.6], [0.36, 0.26], [0.08, -0.16], [-0.4, -0.72]], lurus: [[-0.4, -0.72], [0.42, -0.72]] },
    "0": { lengkung: [[0, 0.75], [0.33, 0.52], [0.41, 0], [0.33, -0.52], [0, -0.75], [-0.33, -0.52], [-0.41, 0], [-0.33, 0.52]], tutup: true },
    "6": { lengkung: [[0.3, 0.72], [-0.12, 0.42], [-0.38, -0.08], [-0.34, -0.52], [0, -0.75], [0.34, -0.54], [0.36, -0.18], [0.04, 0.04], [-0.3, -0.16]] },
    "7": { lengkung: [[0.42, 0.72], [0.16, 0.2], [-0.02, -0.28], [-0.1, -0.74]], lurus: [[-0.42, 0.72], [0.42, 0.72]] },
  };
  const angka = (teks: string, warna: string) => {
    const o = new THREE.Group();
    const depan = std("#101020", 0.4, { emissive: warna, emissiveIntensity: 1 });
    const bingkai = std("#2a1458", 0.5, { emissive: "#6a22ff", emissiveIntensity: 0.35 });
    [...teks].forEach((h, i) => {
      const g = new THREE.Group();
      g.position.x = (i - 1.5) * 1.22;
      const { lengkung, lurus, tutup = false } = GORES[h];
      const jalan: THREE.Curve<V3>[] = [new THREE.CatmullRomCurve3(lengkung.map(([x, y]) => new V(x, y, 0)), tutup)];
      if (lurus) jalan.push(new THREE.LineCurve3(new V(...lurus[0], 0), new V(...lurus[1], 0)));
      for (const k of jalan) {
        g.add(new THREE.Mesh(new THREE.TubeGeometry(k, 60, 0.105, 14, tutup), depan));
        // Alas gelap yang lebih lebar memberi garis tepi pada angka.
        const alas = new THREE.Mesh(new THREE.TubeGeometry(k, 60, 0.17, 14, tutup), bingkai);
        alas.scale.z = 0.45;
        alas.position.z = -0.1;
        g.add(alas);
        if (!tutup)
          for (const u of [0, 1]) {
            g.add(jala(new THREE.SphereGeometry(0.105, 16, 12), depan, k.getPoint(u).toArray() as Tiga));
            const q = k.getPoint(u);
            g.add(jala(new THREE.SphereGeometry(0.17, 16, 12), bingkai, [q.x, q.y, -0.1], [0, 0, 0], [1, 1, 0.45]));
          }
      }
      o.add(g);
    });
    return { o, depan };
  };
  const lama = angka("2026", "#1286ff");
  const baru = angka("2027", "#ff8a0c");
  const papan = new THREE.Group();
  papan.position.set(0, 3.0, -5.6);
  papan.add(lama.o, baru.o);
  grup.add(papan);
  for (const x of [-1.7, 1.7]) grup.add(jala(new THREE.CylinderGeometry(0.05, 0.05, 2.3, 10), besi, [x, 1.15, -5.75]));
  grup.add(jala(new THREE.BoxGeometry(5.2, 0.09, 0.3), rel, [0, 2.2, -5.65]));

  // Pengeras suara
  const membran: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * 3.55, 0, -3.5);
    g.rotation.y = -s * 0.35;
    g.add(jala(new THREE.BoxGeometry(0.95, 1.95, 0.75), std("#1b1c30", 0.6), [0, 0.975, 0]));
    for (const [y, r] of [[0.52, 0.34], [1.25, 0.28], [1.7, 0.13]]) {
      g.add(jala(new THREE.TorusGeometry(r, 0.026, 10, 36), std("#ff3fa0", 0.4, { emissive: "#ff2d95", emissiveIntensity: 1.1 }), [0, y, 0.385]));
      const k = jala(bolaBentuk((d) => new V(d.x * r * 0.92, d.y * r * 0.92, d.z * 0.07), 28, 16), std("#34375c", 0.5), [0, y, 0.375]);
      membran.push(k);
      g.add(k);
    }
    grup.add(g);
  }

  // Balon di kedua sisi
  const balon: { g: THREE.Group; f: number }[] = [];
  const bentukBalon = bolaBentuk((d) => new V(d.x * 0.2 * (1 + 0.12 * d.y), d.y * 0.25, d.z * 0.2 * (1 + 0.12 * d.y)), 28, 20);
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1;
    const g = new THREE.Group();
    g.position.set(s * 3.9, 0, -1.6 + (i % 3) * 0.12);
    const w = ["#ff4d6d", "#ffd23b", "#37c8ff", "#b06bff", "#ffffff", "#5af09a"][Math.floor(i / 2)];
    const ujung: Tiga = [(acak(i) - 0.5) * 0.85, 1.9 + 0.17 * (i >> 1), (acak(i + 40) - 0.5) * 0.8];
    g.add(jala(bentukBalon, std(w, 0.25, { emissive: w, emissiveIntensity: 0.12 }), ujung));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(0, 0, 0), new V(ujung[0], ujung[1] - 0.25, ujung[2])]), kabel));
    grup.add(g);
    balon.push({ g, f: i });
  }

  const w = new THREE.Color();
  return {
    grup,
    atur(t: number) {
      const u = sisa(t * 2, 1);
      const irama = Math.exp(-u * 4);
      bohlam.forEach((_, i) => {
        const nyala = sisa(i + Math.floor(t * 4), 3) === 0 ? 2.6 : 1.1;
        im.setColorAt(i, w.set(["#ffb14a", "#ffd58a", "#ff8f5a"][i % 3]).multiplyScalar(nyala));
      });
      im.instanceColor!.needsUpdate = true;
      membran.forEach((m) => m.scale.set(1 + 0.05 * irama, 1 + 0.05 * irama, 1 + 1.1 * irama));
      balon.forEach(({ g, f }) => g.rotation.set(0.05 * Math.sin(t * 1.3 + f), 0, 0.06 * Math.sin(t * 1.1 + f * 1.7)));
      // Papan berbalik dari 2026 ke 2027 tepat saat tengah malam.
      const v = halus(t, PUNCAK - 0.08, PUNCAK + 0.3);
      lama.o.visible = v < 0.5;
      baru.o.visible = v >= 0.5;
      papan.rotation.x = v < 0.5 ? v * PI : (v - 1) * PI;
      const kilat = t > PUNCAK ? 2.2 * Math.exp(-(t - PUNCAK) * 1.6) : 0;
      lama.depan.emissiveIntensity = 1.5 + 0.8 * irama;
      baru.depan.emissiveIntensity = 1.15 + 0.5 * irama + kilat;
      const besar = 1 + (t > PUNCAK ? 0.22 * Math.exp(-(t - PUNCAK) * 2.5) * Math.cos((t - PUNCAK) * 9) : 0);
      papan.scale.setScalar(besar);
    },
  };
};

const buatKonfeti = () => {
  const N = 1500;
  const g = new THREE.InstancedBufferGeometry();
  const dasar = new THREE.PlaneGeometry(0.055, 0.032);
  g.index = dasar.index;
  g.setAttribute("position", dasar.attributes.position);
  const asal: number[] = [];
  const laju: number[] = [];
  const data: number[] = [];
  for (let i = 0; i < N; i++) {
    const s = i % 2 ? 1 : -1;
    asal.push(s * 3.4, 0.4, i % 4 < 2 ? -2.6 : 2.2);
    laju.push(-s * (0.5 + 5.5 * acak(i)), 9 + 8 * acak(i + 3000), (acak(i + 6000) - 0.5) * 7 + (i % 4 < 2 ? 1.5 : -1.5));
    // Tiga tembakan meriam: 40, 46, dan 53,5 detik
    data.push([PUNCAK, 46, 53.5][i % 3] + 0.15 * acak(i + 900), acak(i + 1200), Math.floor(acak(i + 1500) * 7));
  }
  g.setAttribute("asal", new THREE.InstancedBufferAttribute(new Float32Array(asal), 3));
  g.setAttribute("laju", new THREE.InstancedBufferAttribute(new Float32Array(laju), 3));
  g.setAttribute("data", new THREE.InstancedBufferAttribute(new Float32Array(data), 3));
  g.instanceCount = N;
  const uniforms = { uT: { value: 0 }, uWarna: { value: WARNA } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 asal, laju, data; uniform float uT; uniform vec3 uWarna[7]; varying vec3 vW;
      void main() {
        float t = uT - data.x; float k = 2.0; float e = (1.0 - exp(-k * max(t, 0.0))) / k;
        vec3 c = asal + laju * e;
        c.y -= (0.75 + 0.5 * data.y) * (max(t, 0.0) - e);
        c.x += 0.16 * sin(t * 3.0 + data.y * 40.0) * min(t, 1.0);
        float a = t * (5.0 + 7.0 * data.y) + data.y * 50.0;
        float b = data.y * 90.0 + t * 2.0;
        if (c.y < 0.012) { c.y = 0.012; a = 1.5708; b = data.y * 90.0; }
        vec3 p = position;
        p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz;
        p.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xz;
        vW = uWarna[int(data.z)] * (0.45 + 0.65 * abs(cos(a)));
        gl_Position = t < 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(c + p, 1.0);
      }`,
    fragmentShader: `varying vec3 vW; void main() { gl_FragColor = vec4(vW, 1.0); }`,
  }));
  m.frustumCulled = false;
  return { mesh: m, uniforms };
};

/* ================================================================== */
/* Adegan                                                               */
/* ================================================================== */

const buatDunia = () => {
  const adegan = new THREE.Group();
  const kota = buatKota();
  const langit = buatLangit();
  const lantai = buatLantai();
  const panggung = buatPanggung();
  const api = buatKembangApi();
  const konfeti = buatKonfeti();
  const penari = buatGaya().map((g, i) => buatPenari(i, g));
  adegan.add(langit.mesh, kota.grup, lantai.mesh, panggung.grup, api.grup, konfeti.mesh, ...penari.map((p) => p.grup));

  const langitLantai = new THREE.HemisphereLight("#8ea2ff", "#ff6ad0", 0.9);
  const utama = new THREE.DirectionalLight("#ffe2c0", 2.3);
  utama.castShadow = true;
  utama.shadow.mapSize.set(1536, 1536);
  utama.shadow.bias = -0.0006;
  utama.shadow.normalBias = 0.012;
  utama.shadow.radius = 4;
  Object.assign(utama.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16 });
  utama.target.position.set(0, 0.9, 0.2);
  const tepiKiri = new THREE.DirectionalLight("#3f7bff", 1.7);
  tepiKiri.position.set(-5, 3, -5);
  const tepiKanan = new THREE.DirectionalLight("#ff3f9e", 1.5);
  tepiKanan.position.set(5, 2.6, -4.5);
  const letusan = new THREE.DirectionalLight("#ffffff", 0);
  const isi = new THREE.DirectionalLight("#ffe9dc", 0.95);
  adegan.add(langitLantai, utama, utama.target, tepiKiri, tepiKanan, letusan, isi);

  const lantaiWarna = new THREE.Color();
  const atur = (t: number, kamera: THREE.PerspectiveCamera, tinggi: number) => {
    aturKamera(kamera, t);
    // Lampu utama mengikuti sisi kamera agar wajah selalu terbaca.
    const a = Math.atan2(kamera.position.x, kamera.position.z);
    const belakang = halus(Math.abs(a), 1.9, 2.8);
    utama.position.set(Math.sin(a * 0.6 + 0.55) * 5, 4.1, 0.2 + Math.cos(a * 0.6 + 0.55) * 5);
    isi.position.set(kamera.position.x, Math.max(1.5, kamera.position.y * 0.6), kamera.position.z);
    utama.intensity = campur(2.3, 1.7, belakang);

    const { cahaya, asal } = api.atur(t, tinggi, kamera.fov);
    letusan.position.copy(asal);
    letusan.color.copy(cahaya);
    letusan.intensity = 2.1;
    langitLantai.color.set("#8ea2ff").add(cahaya.clone().multiplyScalar(0.35));
    langitLantai.groundColor.copy(lantaiWarna.setHSL(sisa(t * 0.12, 1), 0.75, 0.55));
    langitLantai.intensity = 0.85 + 0.2 * Math.exp(-sisa(t * 2, 1) * 3);

    langit.mesh.position.copy(kamera.position);
    langit.uniforms.uCahaya.value.copy(cahaya);
    langit.uniforms.uAsal.value.copy(asal).sub(kamera.position);
    langit.uniforms.uT.value = t;
    kota.atur(t, cahaya);
    panggung.atur(t);
    konfeti.uniforms.uT.value = t;
    konfeti.mesh.visible = t > PUNCAK;

    const bayang = lantai.u.uBayang.value as THREE.Vector4[];
    penari.forEach((p, i) => {
      const r = p.atur(t, kamera.position);
      r.tungkai.forEach((g, k) => {
        const h = Math.max(0, g.c.y - MATA_KAKI);
        bayang[i * 3 + k].set(g.c.x, g.c.z + 0.03, 0.17 + h * 0.5, 0.8 * Math.exp(-h * 4));
      });
      bayang[i * 3 + 2].set(r.pinggul.x, r.pinggul.z, 0.5, 0.5);
    });
    lantai.u.uT.value = t;
    lantai.u.uCahaya.value.copy(cahaya);
    lantai.u.uPesta.value = halus(t, PUNCAK, PUNCAK + 0.2);
  };
  return { adegan, atur };
};

const Adegan: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const { gl, scene, camera, size } = useThree();
  const dunia = useMemo(buatDunia, []);
  const komposer = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(size.width, size.height, { type: THREE.HalfFloatType, samples: 4 });
    const k = new EffectComposer(gl, target);
    k.setPixelRatio(1);
    k.setSize(size.width, size.height);
    k.addPass(new RenderPass(scene, camera));
    k.addPass(new UnrealBloomPass(new THREE.Vector2(size.width / 2, size.height / 2), 0.5, 0.55, 1.0));
    k.addPass(new OutputPass());
    return k;
  }, [gl, scene, camera, size.width, size.height]);

  // Prioritas 1: komposer mengambil alih proses gambar dari React Three Fiber.
  useFrame(() => {
    dunia.atur(t, camera as THREE.PerspectiveCamera, size.height);
    komposer.render(0);
  }, 1);

  return <primitive object={dunia.adegan} />;
};

/* ================================================================== */
/* Teks                                                                 */
/* ================================================================== */

const Teks: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const muncul = (mulai: number) =>
    spring({ frame: frame - mulai * fps, fps, config: { damping: 11, stiffness: 150 } });
  const angka = 5 - Math.floor(t - HITUNG);
  const u = sisa(t, 1);

  return (
    <>
      {t < 4 && (
        <div className="teks pembuka" style={{ opacity: interpolate(t, [0.4, 0.8, 3.3, 3.8], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
          <div className="kecil">Pesta Akhir Tahun</div>
          <div className="emas" style={{ transform: `scale(${muncul(0.5)})` }}>31 Desember 2026</div>
        </div>
      )}
      {t >= HITUNG && t < PUNCAK && (
        <div
          className="teks hitung"
          style={{
            opacity: interpolate(u, [0, 0.06, 0.75, 1], [0, 1, 1, 0]),
            transform: `scale(${1 + 0.7 * Math.exp(-u * 11)})`,
          }}
        >
          {angka}
        </div>
      )}
      {t >= 56.5 && (
        <div className="teks penutup">
          <div style={{ transform: `scale(${muncul(56.5)})` }}>Selamat</div>
          <div style={{ transform: `scale(${muncul(56.75)})` }}>Tahun Baru</div>
          <div className="tahun emas" style={{ transform: `scale(${muncul(57)})` }}>2027</div>
        </div>
      )}
    </>
  );
};

export const AkhirTahun: React.FC = () => {
  const { width, height } = useVideoConfig();
  const t = useCurrentFrame() / FPS;
  const [tahan] = useState(() => delayRender("Memuat huruf Fredoka"));
  useEffect(() => {
    document.fonts.load('700 100px "Fredoka"').then(() => continueRender(tahan));
  }, [tahan]);

  const kilat = t >= PUNCAK ? 0.75 * Math.exp(-(t - PUNCAK) * 9) : 0;
  const gelap = Math.max(1 - halus(t, 0, 0.4), halus(t, 59.2, 59.95));
  return (
    <AbsoluteFill style={{ backgroundColor: "#04051a" }}>
      <ThreeCanvas width={width} height={height} dpr={1} shadows="percentage" gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }} camera={{ near: 0.1, far: 500, fov: 45 }}>
        <Adegan />
      </ThreeCanvas>
      <AbsoluteFill style={{ backgroundColor: "#fff6e0", opacity: kilat }} />
      <Teks />
      <AbsoluteFill style={{ backgroundColor: "#000000", opacity: gelap }} />
      <Html5Audio src={staticFile("akhir-tahun/musik.mp3")} />
    </AbsoluteFill>
  );
};

export const Root: React.FC = () => (
  <Composition id="002-akhir-tahun" component={AkhirTahun} durationInFrames={DURASI * FPS} fps={FPS} width={1080} height={1920} />
);
