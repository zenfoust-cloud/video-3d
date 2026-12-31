/* Jadwal bersama: dipakai adegan (AkhirTahun.tsx) dan musik (suara.ts),     */
/* sehingga setiap ledakan yang terlihat juga terdengar pada saat yang sama. */

export const DURASI = 60; // detik
export const BPM = 120; // 1 ketukan = 0,5 detik = 15 frame
export const HITUNG = 35; // hitung mundur 5..1 dimulai
export const PUNCAK = 40; // pergantian tahun

export type Jenis = "bola" | "emas" | "cincin" | "palem" | "kerlip";

export type Ledakan = {
  t: number;
  kuat: number; // 0..1, ukuran sekaligus volume
  jenis: Jenis;
  warna: number;
  x: number; // posisi di layar, -1..1
  y: number;
  jarak: number;
};

const acak = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

const buatJadwal = (): Ledakan[] => {
  const hasil: Ledakan[] = [];
  const jenis: Jenis[] = ["bola", "emas", "cincin", "kerlip", "palem", "bola"];
  let n = 0;
  const tambah = (t: number, kuat: number, paksa?: Jenis) => {
    n += 1;
    // Sisi kiri dan kanan bergantian agar langit terisi merata.
    const sisi = n % 2 ? 1 : -1;
    hasil.push({
      t,
      kuat,
      jenis: paksa ?? jenis[Math.floor(acak(n) * jenis.length)],
      warna: (n * 3 + Math.floor(acak(n + 50) * 3)) % 7,
      x: sisi * (0.12 + 0.62 * acak(n + 100)),
      y: 0.4 + 0.45 * acak(n + 200),
      jarak: 46 + 22 * acak(n + 300),
    });
  };

  tambah(0.5, 0.9, "bola");
  tambah(1.5, 0.8, "emas");
  tambah(2, 0.6, "kerlip");
  tambah(3, 0.8, "cincin");
  for (let t = 4; t < 32; t += 1) {
    tambah(t, t % 4 === 0 ? 0.85 : 0.55);
    if (t % 2 === 1) tambah(t + 0.5, 0.4);
  }
  for (let t = 32; t < 39; t += 1) tambah(t + 0.5, 0.35);
  // Pergantian tahun: rentetan besar.
  for (let i = 0; i < 6; i++) tambah(PUNCAK + i * 0.125, 1);
  for (let t = PUNCAK + 1; t < 54; t += 0.5) {
    tambah(t, t % 2 === 0 ? 0.9 : 0.6);
  }
  for (let t = 54; t < 59.2; t += 0.25) {
    tambah(t, t % 1 === 0 ? 1 : 0.65, t % 1 === 0 ? "emas" : undefined);
  }
  return hasil;
};

export const LEDAKAN = buatJadwal();
