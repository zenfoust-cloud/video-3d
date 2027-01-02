/**
 * Ekspor MP4 untuk episode 002.
 *  - buatPelayan(): API lokal yang menerima frame + audio dari halaman editor lalu menyerahkannya ke FFmpeg.
 *  - dijalankan langsung: membangun halaman, membuka beberapa Chromium, dan merender film penuh.
 *
 *   node alat/ekspor.mjs [--dari 0] [--sampai 195.05] [--skala 1] [--pekerja 4] [--bisu] [--keluar out/nama.mp4]
 *
 * Semua berjalan di komputer ini. Tidak ada layanan luar, dan narasi dipakai dari berkas aslinya.
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { cpus, tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EPISODE = path.join(AKAR, "episode/002-rp20-juta-jepang");
const FFMPEG = process.env.FFMPEG || "ffmpeg";

const jalankan = (arg) => new Promise((ok, gagal) => {
  const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...arg], { stdio: ["ignore", "ignore", "pipe"] }); let e = "";
  p.stderr.on("data", (d) => (e += d)); p.on("error", () => gagal(new Error("FFmpeg tidak ditemukan. Pasang FFmpeg, atau isi variabel FFMPEG dengan lokasinya."))); p.on("close", (c) => (c ? gagal(new Error(e.slice(-800) || `FFmpeg berhenti (${c})`)) : ok()));
});

/** Gabungkan narasi sesuai urutan, lalu campur musik/efek bila ada. Semua diambil dari berkas asli.
 *  Mono disalin utuh ke kiri dan kanan; konversi bawaan FFmpeg menurunkannya 3 dB. */
const saringAudio = (audio, durasi) => {
  const n = audio.filter((a) => a.peran === "narasi").sort((a, b) => a.urut - b.urut), lain = audio.filter((a) => a.peran !== "narasi"), urut = [...n, ...lain], f = [], RATA = (a) => `aresample=48000,${a.kanal === 1 ? "pan=stereo|c0=c0|c1=c0" : "aformat=channel_layouts=stereo"},aformat=sample_fmts=fltp:channel_layouts=stereo`;
  n.forEach((a, i) => f.push(`[${i + 1}:a]${RATA(a)}[n${i}]`)); f.push(`${n.map((_, i) => `[n${i}]`).join("")}concat=n=${n.length}:v=0:a=1,volume=${n[0]?.vol ?? 1}[nar]`);
  lain.forEach((a, j) => f.push(a.peran === "musik" ? `[${n.length + j + 1}:a]${RATA(a)},aloop=loop=-1:size=2000000000,atrim=0:${durasi},volume=${a.vol},afade=t=out:st=${Math.max(0, durasi - 1.5)}:d=1.5[l${j}]` : `[${n.length + j + 1}:a]${RATA(a)},volume=${a.vol},adelay=${Math.round(a.mulai * 1000)}:all=1[l${j}]`));
  f.push(lain.length ? `[nar]${lain.map((_, j) => `[l${j}]`).join("")}amix=inputs=${lain.length + 1}:normalize=0:duration=first,alimiter=limit=0.97:level=disabled,apad[a]` : "[nar]apad[a]");
  return { masukan: urut.flatMap((a) => ["-i", a.berkas]), saring: f.join(";") };
};

export const buatPelayan = ({ keluaran = path.join(AKAR, "out/002-rp20-juta-jepang.mp4") } = {}) => {
  const sesi = new Map(); let no = 0;
  const jawab = (r, kode, isi) => { r.writeHead(kode, { "content-type": "application/json" }); r.end(JSON.stringify(isi)); };
  const baca = async (q) => { const b = []; for await (const c of q) b.push(c); return Buffer.concat(b); };
  const segmen = (s, k) => {
    if (s.seg.has(k)) return s.seg.get(k);
    const berkas = path.join(s.dir, `seg${String(k).padStart(4, "0")}.mp4`);
    const p = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(s.fps), "-i", "-", "-vf", "scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-profile:v", "high", "-level:v", "4.1", "-preset", "fast", "-crf", "20", "-maxrate", "9M", "-bufsize", "18M", "-g", String(s.fps * 2), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-video_track_timescale", "90000", berkas], { stdio: ["pipe", "ignore", "pipe"] });
    const o = { p, berkas, galat: "", n: 0, selesai: new Promise((ok) => p.on("close", ok)) }; p.stderr.on("data", (d) => (o.galat += d)); p.on("error", (e) => (o.galat += e.code === "ENOENT" ? "FFmpeg tidak ditemukan. Pasang FFmpeg, atau isi variabel FFMPEG dengan lokasinya." : e.message)); p.stdin.on("error", () => {}); s.seg.set(k, o); return o;
  };
  const buang = (s) => { for (const o of s.seg.values()) if (o.p.exitCode === null) o.p.kill(); rmSync(s.dir, { recursive: true, force: true }); };
  const layani = async (q, r, lanjut) => {
    const u = new URL(q.url, "http://x"), m = u.pathname.match(/^\/api\/ekspor\/(mulai|\d+)(?:\/(\w+))?(?:\/(\d+))?$/); if (!m) return lanjut ? lanjut() : jawab(r, 404, { galat: "Tidak ada" });
    try {
      if (m[1] === "mulai") { const o = JSON.parse(await baca(q)), id = String(++no); sesi.set(id, { dir: mkdtempSync(path.join(tmpdir(), "rp20-")), fps: +o.fps || 30, audio: [], seg: new Map(), hasil: null }); return jawab(r, 200, { id }); }
      const s = sesi.get(m[1]); if (!s) return jawab(r, 404, { galat: "Sesi ekspor tidak ditemukan" });
      if (q.method === "DELETE") { buang(s); sesi.delete(m[1]); return jawab(r, 200, { ok: true }); }
      if (m[2] === "frame") { const o = segmen(s, +m[3]), d = await baca(q); if (o.galat || o.p.exitCode !== null) throw new Error(o.galat || "FFmpeg berhenti"); if (!o.p.stdin.write(d)) await Promise.race([once(o.p.stdin, "drain"), o.selesai]); o.n++; s.terima?.(); return jawab(r, 200, { n: o.n }); }
      if (m[2] === "tutup") { const o = segmen(s, +m[3]); o.p.stdin.end(); const c = await o.selesai; if (c) throw new Error(o.galat || "FFmpeg gagal menyusun video"); return jawab(r, 200, { n: o.n }); }
      if (m[2] === "audio") { const a = { peran: u.searchParams.get("peran"), urut: +u.searchParams.get("urut"), kanal: +u.searchParams.get("kanal"), vol: +u.searchParams.get("vol"), mulai: +u.searchParams.get("mulai") || 0, berkas: path.join(s.dir, `audio${s.audio.length}`) }; s.audio.push(a); await pipeline(q, createWriteStream(a.berkas)); return jawab(r, 200, { ok: true }); }
      if (m[2] === "selesai") {
        const { durasi } = JSON.parse(await baca(q)), daftar = path.join(s.dir, "daftar.txt"); writeFileSync(daftar, [...s.seg].sort((a, b) => a[0] - b[0]).map(([, o]) => `file '${o.berkas}'`).join("\n"));
        mkdirSync(path.dirname(keluaran), { recursive: true }); const A = s.audio.length ? saringAudio(s.audio, durasi) : null, tmp = path.join(s.dir, "jadi.mp4");
        await jalankan(["-f", "concat", "-safe", "0", "-i", daftar, ...(A ? [...A.masukan, "-filter_complex", A.saring, "-map", "0:v", "-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-shortest"] : []), "-c:v", "copy", "-movflags", "+faststart", tmp]);
        await pipeline(createReadStream(tmp), createWriteStream(keluaran)); s.hasil = keluaran; buang(s); return jawab(r, 200, { berkas: path.relative(AKAR, keluaran), ukuran: statSync(keluaran).size });
      }
      if (m[2] === "unduh" && s.hasil) { r.writeHead(200, { "content-type": "video/mp4", "content-length": statSync(s.hasil).size, "content-disposition": `attachment; filename="${path.basename(s.hasil)}"` }); return createReadStream(s.hasil).pipe(r); }
      jawab(r, 404, { galat: "Tidak ada" });
    } catch (e) { jawab(r, 500, { galat: e.message }); }
  };
  layani.sesi = sesi; return layani;
};

/* ------------------------------------------------------------------ */
const TIPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".wav": "audio/wav" };
const ekspor = async () => {
  const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : process.argv[i + 1]; };
  const keluaran = path.resolve(arg("keluar", "out/002-rp20-juta-jepang.mp4")), pekerja = +arg("pekerja", Math.max(1, Math.min(4, cpus().length))), skala = +arg("skala", 1), dari = +arg("dari", 0), loncat = +arg("loncat", 1), FPS = 30;
  const { build } = await import("vite"), { chromium } = await import("playwright-core"), bangun = mkdtempSync(path.join(tmpdir(), "rp20-web-"));
  await build({ configFile: path.join(EPISODE, "vite.config.mjs"), logLevel: "error", build: { outDir: bangun, emptyOutDir: true } });
  const api = buatPelayan({ keluaran }), srv = http.createServer((q, r) => { if (q.url.startsWith("/api/")) return api(q, r); const f = path.join(bangun, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html")); if (!f.startsWith(bangun) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TIPE[path.extname(f)] ?? "application/octet-stream" }); createReadStream(f).pipe(r); });
  srv.listen(0, "127.0.0.1"); await once(srv, "listening"); const url = `http://127.0.0.1:${srv.address().port}/`;
  const biner = process.env.CHROME || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
  // satu peramban per pekerja: proses GPU tidak dipakai bersama, jadi semua inti CPU terpakai
  const peramban = []; const buka = async () => { const b = await chromium.launch({ ...(biner ? { executablePath: biner } : { channel: "chrome" }), args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"] }); peramban.push(b); return b; };
  try {
    const halaman = await Promise.all(Array.from({ length: pekerja }, async () => { const h = await (await buka()).newPage(); h.on("pageerror", (e) => console.error("Halaman:", e.message)); await h.goto(url + "?ekspor"); await h.waitForFunction(() => window.rp20, null, { timeout: 60000 }); await h.evaluate((s) => window.rp20.siap(1080 * s, 1920 * s), skala); return h; }));
    const total = await halaman[0].evaluate(() => window.rp20.durasi), sampai = Math.min(total, +arg("sampai", total)), f0 = Math.round(dari * FPS), f1 = Math.ceil(sampai * FPS - 1e-6), N = Math.ceil((f1 - f0) / loncat), { id } = await (await fetch(url + "api/ekspor/mulai", { method: "POST", body: JSON.stringify({ fps: FPS / loncat }) })).json();
    // potongan pendek dibagi bergiliran supaya semua pekerja selesai bersamaan
    const PJ = 60, antre = Array.from({ length: Math.ceil(N / PJ) }, (_, i) => i), t0 = Date.now(); let jadi = 0, lapor = 0;
    api.sesi.get(id).terima = () => { jadi++; if (Date.now() - lapor > 5000 || jadi === N) { lapor = Date.now(); const d = (lapor - t0) / 1000; console.log(`${jadi}/${N} frame, ${(d / jadi).toFixed(2)} dtk/frame, sisa ${Math.round(((N - jadi) * d) / jadi / 60)} menit`); } };
    await Promise.all(halaman.map(async (h) => { while (antre.length) { const k = antre.shift(); await h.evaluate(([id, k, a, n, lo]) => window.rp20.segmen(id, k, a, n, lo), [id, k, f0 + k * PJ * loncat, Math.min(PJ, N - k * PJ), loncat]); } }));
    if (dari === 0 && !process.argv.includes("--bisu")) await halaman[0].evaluate((id) => window.rp20.kirimAudio(id), id);
    const h = await (await fetch(`${url}api/ekspor/${id}/selesai`, { method: "POST", body: JSON.stringify({ durasi: sampai - dari }) })).json(); if (h.galat) throw new Error(h.galat);
    console.log(`Selesai: ${keluaran} (${(h.ukuran / 1e6).toFixed(1)} MB)`);
  } finally { await Promise.all(peramban.map((b) => b.close())); srv.close(); rmSync(bangun, { recursive: true, force: true }); }
};
// vite.config.mjs memuat berkas ini lagi saat membangun; penanda ini mencegah ekspor memanggil dirinya sendiri
if (!globalThis.RP20_EKSPOR && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { globalThis.RP20_EKSPOR = true; ekspor().catch((e) => { console.error(e.message); process.exit(1); }); }
