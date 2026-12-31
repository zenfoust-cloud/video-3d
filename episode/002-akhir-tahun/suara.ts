/* Musik dan efek suara disintesis dari nol (bebas hak cipta).              */
/* Bagian penutup memakai melodi tradisional "Auld Lang Syne" (domain publik). */
/* Jalankan: npm run suara:002                                               */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { DURASI, HITUNG, LEDAKAN, PUNCAK } from "./jadwal.ts";

const SR = 44100;
const N = SR * DURASI;
const TAU = Math.PI * 2;
const musik = [new Float32Array(N), new Float32Array(N)];
const drum = [new Float32Array(N), new Float32Array(N)];
const efek = [new Float32Array(N), new Float32Array(N)];
type Bus = Float32Array[];

let benih = 7;
const rnd = () => {
  benih = (benih * 1664525 + 1013904223) >>> 0;
  return benih / 4294967296;
};
const noise = () => rnd() * 2 - 1;
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const tulis = (
  bus: Bus,
  t: number,
  dur: number,
  pan: number,
  f: (s: number) => number,
) => {
  const a = Math.round(t * SR);
  const l = Math.cos(((pan + 1) * Math.PI) / 4);
  const r = Math.sin(((pan + 1) * Math.PI) / 4);
  const n = Math.round(dur * SR);
  for (let i = 0; i < n; i++) {
    const k = a + i;
    if (k < 0 || k >= N) continue;
    // 4 ms memudar di ujung mencegah bunyi klik.
    const v = f(i / SR) * Math.min(1, (n - i) / 180);
    bus[0][k] += v * l;
    bus[1][k] += v * r;
  }
};

/* ---------------------------- instrumen ---------------------------- */
const kick = (t: number, v = 1) => {
  let p = 0;
  tulis(drum, t, 0.36, 0, (s) => {
    p += (TAU * (46 + 130 * Math.exp(-s * 34))) / SR;
    return v * 0.95 * (Math.sin(p) * Math.exp(-s * 8.5) + 0.25 * noise() * Math.exp(-s * 320));
  });
};
const clap = (t: number, v = 1) => {
  let lp = 0;
  let hp = 0;
  tulis(drum, t, 0.24, 0.05, (s) => {
    const e =
      s < 0.03 ? Math.exp(-(s % 0.01) * 260) : Math.exp(-(s - 0.03) * 19);
    lp += 0.38 * (noise() - lp);
    hp += 0.09 * (lp - hp);
    return v * 0.85 * (lp - hp) * e;
  });
};
const hat = (t: number, v: number, buka = false) => {
  let prev = 0;
  tulis(drum, t, buka ? 0.2 : 0.06, 0.25, (s) => {
    const n = noise();
    const h = n - prev;
    prev = n;
    return v * 0.16 * h * Math.exp(-s * (buka ? 17 : 75));
  });
};
/** Kendang: nada membal turun, memberi rasa koplo untuk berjoget. */
const kendang = (t: number, f: number, v: number, pan: number) => {
  let p = 0;
  tulis(drum, t, 0.2, pan, (s) => {
    p += (TAU * f * (1 + 0.55 * Math.exp(-s * 28))) / SR;
    return v * 0.42 * (Math.sin(p) + 0.3 * Math.sin(2.2 * p)) * Math.exp(-s * 19);
  });
};
const snare = (t: number, v: number) => {
  let p = 0;
  tulis(drum, t, 0.16, 0, (s) => {
    p += (TAU * 190) / SR;
    return v * (0.3 * noise() + 0.3 * Math.sin(p)) * Math.exp(-s * 24);
  });
};
const gergaji = (p: number) => 2 * (p - Math.floor(p + 0.5));

const bass = (t: number, midi: number, dur: number) => {
  let lp = 0;
  const f = hz(midi);
  tulis(musik, t, dur, 0, (s) => {
    const x = 0.6 * gergaji(f * s) + 0.7 * Math.sin(TAU * f * s);
    lp += (0.05 + 0.13 * Math.exp(-s * 13)) * (x - lp);
    return 0.5 * lp * Math.min(1, s * 250) * Math.exp(-s * 2.5);
  });
};
const akor = (t: number, nada: number[], dur: number, v: number, terang: number, pad = false) => {
  nada.forEach((m, i) => {
    for (const d of [-0.08, 0.07]) {
      let lp = 0;
      let lp2 = 0;
      const f = hz(m + d);
      const fase = rnd();
      tulis(musik, t, dur, (i - 1) * 0.35 + d * 6, (s) => {
        const e = pad
          ? Math.min(1, s * 3) * Math.min(1, (dur - s) * 5)
          : Math.min(1, s * 300) * Math.exp(-s * 7);
        const c = terang * (pad ? 1 : 0.35 + 0.65 * Math.exp(-s * 9));
        lp += c * (gergaji(f * s + fase) - lp);
        lp2 += c * (lp - lp2);
        return v * 0.13 * lp2 * e;
      });
    }
  });
};
const lead = (t: number, midi: number, dur: number, v: number) => {
  for (const [d, o, k, pan] of [[0, 0, 0.5, 0], [0.07, 0, 0.35, 0.5], [-0.07, 0, 0.35, -0.5], [0, 12, 0.16, 0]]) {
    let lp = 0;
    const f = hz(midi + d + o);
    let p = rnd();
    for (const [tunda, g] of [[0, 1], [0.25, 0.26], [0.5, 0.1]]) {
      lp = 0;
      tulis(musik, t + tunda, dur + 0.12, tunda ? -pan : pan, (s) => {
        p += (f * (1 + 0.004 * Math.sin(TAU * 5.5 * s) * Math.min(1, s * 3))) / SR;
        lp += 0.33 * (gergaji(p) + 0.5 * Math.sign(Math.sin(TAU * p)) - lp);
        const e = Math.min(1, s * 120) * (0.62 + 0.38 * Math.exp(-s * 9)) *
          (s > dur ? Math.exp(-(s - dur) * 40) : 1);
        return v * g * k * 0.2 * lp * e;
      });
    }
  }
};
const petik = (t: number, midi: number, v: number, pan: number) =>
  tulis(musik, t, 0.4, pan, (s) =>
    v * 0.16 * (Math.sin(TAU * hz(midi) * s) + 0.4 * Math.sin(TAU * 2 * hz(midi) * s) * Math.exp(-s * 12)) *
    Math.min(1, s * 400) * Math.exp(-s * 9));

/* ------------------------------ aransemen ------------------------------ */
const F = [65, 69, 72], C = [64, 67, 72], Dm = [65, 69, 74], Bb = [65, 70, 74];
const AWAL = [F, C, Dm, Bb];
const DASAR = new Map([[F, 41], [C, 36], [Dm, 38], [Bb, 34]]);
const PENUTUP = [F, C, F, Bb, F, C, Bb, F]; // mengiringi Auld Lang Syne

// Kait melodi: [ketukan, nada, panjang]
const KAIT: [number, number, number][][] = [
  [[0, 72, 0.5], [0.75, 72, 0.5], [1.5, 69, 0.4], [2, 72, 0.9], [3, 74, 0.4], [3.5, 72, 0.4]],
  [[0, 67, 0.5], [0.75, 67, 0.5], [1.5, 64, 0.4], [2, 67, 0.9], [3, 69, 0.4], [3.5, 67, 0.4]],
  [[0, 69, 0.5], [0.75, 69, 0.5], [1.5, 65, 0.4], [2, 69, 0.9], [3, 72, 0.4], [3.5, 74, 0.4]],
  [[0, 77, 0.7], [1, 74, 0.7], [2, 72, 0.4], [2.5, 70, 0.4], [3, 69, 0.4], [3.5, 67, 0.4]],
];
const AULD: [number, number, number][] = [
  [-1, 60, 0.9], [0, 65, 1.4], [1.5, 65, 0.4], [2, 65, 0.9], [3, 69, 0.9],
  [4, 67, 1.4], [5.5, 65, 0.4], [6, 67, 0.9], [7, 69, 0.9],
  [8, 65, 1.4], [9.5, 65, 0.4], [10, 69, 0.9], [11, 72, 0.9], [12, 74, 2.8],
  [15, 74, 0.9], [16, 72, 1.4], [17.5, 69, 0.4], [18, 69, 0.9], [19, 65, 0.9],
  [20, 67, 1.4], [21.5, 65, 0.4], [22, 67, 0.9], [23, 69, 0.9],
  [24, 65, 1.4], [25.5, 62, 0.4], [26, 62, 0.9], [27, 60, 0.9], [28, 65, 3.4],
];

for (let bar = 0; bar < 30; bar++) {
  const t0 = bar * 2;
  const intro = bar < 2;
  const jeda = bar >= 10 && bar < 12; // bidikan dari atas: irama menipis
  const naik = bar >= 16 && bar < 20;
  const puncak = bar >= 20;
  const ch = bar >= 22 ? PENUTUP[bar - 22] : AWAL[bar % 4];
  const root = DASAR.get(ch)!;

  akor(t0, ch, 2, intro || jeda ? 0.75 : 0.42, intro ? 0.06 + bar * 0.05 : 0.14, true);
  for (let k = 0; k < 16; k++) {
    const t = t0 + k * 0.125;
    if (t >= PUNCAK - 0.5 && t < PUNCAK) continue; // hening sesaat sebelum puncak
    const n = ch[[0, 1, 2, 1][k % 4]] + (k % 8 > 3 ? 24 : 12);
    if (intro || jeda || naik || k % 2) petik(t, n, intro || jeda ? 0.9 : 0.42, k % 2 ? 0.6 : -0.6);
    if (intro && k % 4 === 0 && bar === 1) kick(t, 0.6);
    if (intro) continue;
    if (k % 4 === 0 && !jeda && !naik) kick(t);
    if (naik && bar < 18 && k % 4 === 0) kick(t, 0.8);
    if (jeda && k % 8 === 0) kick(t, 0.8);
    if (k % 8 === 4 && !naik) clap(t, jeda ? 0.6 : 1);
    if (k % 4 === 2 && !jeda) hat(t, 1, true);
    if (!jeda) hat(t, k % 2 ? 0.45 : 0.7);
    if (!naik) {
      const pola = [0, 0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 2, 0, 2, 1, 1][k];
      if (pola) kendang(t, pola === 1 ? 250 : 155, jeda ? 1 : 0.75, pola === 1 ? 0.35 : -0.35);
      if (!jeda && k % 4) bass(t, root + (k % 4 === 3 ? 12 : 0), 0.13);
      if (!jeda && [0, 3, 6, 10, 12].includes(k)) akor(t, ch.map((m) => m + 12), 0.3, puncak ? 1.1 : 0.85, puncak ? 0.5 : 0.36);
    }
    if (naik) {
      const rapat = bar < 18 ? 4 : bar < 19 ? 2 : 1;
      if (k % rapat === 0) snare(t, 0.25 + 0.5 * ((t - 32) / 8));
    }
  }
  const kaitAktif = (bar >= 4 && bar < 8) || (bar >= 12 && bar < 16) || bar === 20 || bar === 21;
  if (kaitAktif) for (const [b, m, d] of KAIT[bar % 4]) lead(t0 + b / 2, m + (puncak ? 12 : 0), d / 2, puncak ? 0.85 : 0.7);
}
for (const [b, m, d] of AULD) lead(44 + b / 2, m + 12, d / 2, 0.95);

// Desis naik menuju puncak, dan bip hitung mundur.
{
  let lp = 0, p = 0;
  tulis(efek, 32, 7.5, 0, (s) => {
    const u = s / 7.5;
    const n = noise();
    lp += (0.03 + 0.5 * u * u) * (n - lp);
    p += (180 + 1100 * u * u) / SR;
    return u * u * (0.22 * lp + 0.05 * gergaji(p));
  });
}
for (let i = 0; i < 5; i++) {
  const f = 660 * (1 + i * 0.06);
  tulis(efek, HITUNG + i, 0.3, 0, (s) => 0.3 * (Math.sin(TAU * f * s) + 0.4 * Math.sin(TAU * 2 * f * s)) * Math.exp(-s * 11));
}

/* ----------------------- kembang api dan sorak ----------------------- */
for (const l of LEDAKAN) {
  const pan = Math.max(-0.9, Math.min(0.9, l.x));
  const v = 0.2 + 0.55 * l.kuat * l.kuat;
  let lp = 0, lp2 = 0, p = 0;
  tulis(efek, l.t, 1.5, pan * 0.7, (s) => {
    const n = noise();
    lp += (0.02 + 0.45 * Math.exp(-s * 26)) * (n - lp);
    lp2 += 0.35 * (lp - lp2);
    p += (TAU * (38 + 60 * Math.exp(-s * 18))) / SR;
    return v * (1.7 * lp2 * Math.exp(-s * 3.6) + 0.55 * Math.sin(p) * Math.exp(-s * 6));
  });
  if (l.jenis === "kerlip" || l.jenis === "emas") {
    for (let i = 0; i < 38; i++) {
      const t = l.t + 0.35 + rnd() * 1.1;
      const g = (0.05 + 0.11 * rnd()) * l.kuat;
      tulis(efek, t, 0.02, pan + noise() * 0.1, (s) => g * noise() * Math.exp(-s * 260));
    }
  }
  if (rnd() < 0.45) {
    let q = 0;
    tulis(efek, l.t - 0.9, 0.85, pan, (s) => {
      q += (TAU * (900 + 1500 * s + 40 * Math.sin(s * 60))) / SR;
      return 0.022 * Math.sin(q) * Math.sin((Math.PI * s) / 0.85);
    });
  }
}
const sorak = (t: number, dur: number, v: number, orang: number) => {
  for (let i = 0; i < orang; i++) {
    const mulai = t + rnd() * 0.5;
    const d = dur * (0.45 + 0.55 * rnd());
    const f0 = 230 + 330 * rnd();
    const naikNada = 0.25 + 0.5 * rnd();
    const vib = 4 + 3 * rnd();
    let p = rnd(), b1 = 0, b2 = 0;
    const w = (TAU * (650 + 650 * rnd())) / SR;
    tulis(efek, mulai, d, noise() * 0.9, (s) => {
      const u = s / d;
      p += (f0 * (1 + naikNada * Math.sin(Math.PI * Math.min(1, u * 1.3)) + 0.015 * Math.sin(TAU * vib * s))) / SR;
      const x = gergaji(p) + 0.5 * noise();
      // Satu resonansi vokal ("wuuu / heee").
      b1 += w * b2;
      b2 += w * (x - b1 - 0.28 * b2);
      return v * 0.03 * b2 * Math.sin(Math.PI * Math.sqrt(u));
    });
  }
};
sorak(3.6, 1.8, 0.5, 14);
sorak(PUNCAK - 0.1, 5, 1, 44);
sorak(47.6, 2, 0.5, 18);
sorak(54, 5.5, 0.75, 34);

/* ------------------------------- campur ------------------------------- */
const pcm = new Int16Array(N * 2);
const campur = [new Float32Array(N), new Float32Array(N)];
let puncakNilai = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  const iramaPenuh = (t >= 4 && t < 20) || (t >= 24 && t < 36) || t >= PUNCAK;
  const pompa = iramaPenuh ? 0.45 + 0.55 * Math.min(1, ((t % 0.5) / 0.26) ** 1.2) : 1;
  const tutup = t > 58.6 ? Math.cos((Math.min(1, (t - 58.6) / 1.4) * Math.PI) / 2) : 1;
  for (let c = 0; c < 2; c++) {
    const x = 1.15 * musik[c][i] * pompa + 0.72 * drum[c][i] + 0.75 * efek[c][i];
    campur[c][i] = Math.tanh(x * 1.05) * tutup;
    puncakNilai = Math.max(puncakNilai, Math.abs(campur[c][i]));
  }
}
for (let i = 0; i < N; i++)
  for (let c = 0; c < 2; c++) pcm[i * 2 + c] = (campur[c][i] / puncakNilai) * 0.89 * 32767;

const kepala = Buffer.alloc(44);
kepala.write("RIFF", 0);
kepala.writeUInt32LE(36 + pcm.byteLength, 4);
kepala.write("WAVEfmt ", 8);
kepala.writeUInt32LE(16, 16);
kepala.writeUInt16LE(1, 20);
kepala.writeUInt16LE(2, 22);
kepala.writeUInt32LE(SR, 24);
kepala.writeUInt32LE(SR * 4, 28);
kepala.writeUInt16LE(4, 32);
kepala.writeUInt16LE(16, 34);
kepala.write("data", 36);
kepala.writeUInt32LE(pcm.byteLength, 40);

mkdirSync("out", { recursive: true });
mkdirSync("public/akhir-tahun", { recursive: true });
writeFileSync("out/musik.wav", Buffer.concat([kepala, Buffer.from(pcm.buffer)]));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", "out/musik.wav", "-b:a", "192k", "public/akhir-tahun/musik.mp3"]);
rmSync("out/musik.wav");
