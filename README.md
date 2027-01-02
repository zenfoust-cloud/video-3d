# video-3d

Video 3D low-poly 15 detik (1080x1920, 30 fps) yang dibuat dengan Remotion dan Three.js.

## Render di GitHub Actions

Buka tab **Actions**, pilih **Render video**, lalu **Run workflow**. Setelah selesai, unduh artifact `video` yang berisi `video.mp4`.

## Pengembangan lokal

```bash
npm install
npm run studio     # pratinjau di browser
npm run typecheck  # periksa TypeScript
npm run render     # render ke out/video.mp4
```

Seluruh adegan ada di `src/Video3D.tsx`. Semua objek dibuat dari geometri Three.js dan animasinya memakai `useCurrentFrame`.

## Episode

| Episode | Kode | Render |
| --- | --- | --- |
| 1. Deret angka | `episode/001-deret-angka` | `npm run render:001` |
| 2. Rp20 juta di Jepang | `episode/002-rp20-juta-jepang` | `npm run render:002` |

Hasilnya ada di `out/`, yang tidak ikut disimpan ke Git. Pratinjau: `npm run studio:001`.
Klip karakter untuk pembuka dan penutup ditaruh di `public/lala` (lihat README di sana).
Jika Remotion tidak bisa mengunduh browsernya, tambahkan `-- --browser-executable=/lokasi/chrome-headless-shell`.

### Episode 2: Rp20 juta di Jepang

Animasi semi-3D 9:16 (1080x1920, 30 fps, 3 menit 15 detik) dengan narasi asli di `public/rp20juta/narasi.wav`. Butuh Node.js 22+, Google Chrome, dan FFmpeg.

```bash
npm install
npm run studio:002   # halaman penyunting di http://localhost:5202
npm run render:002   # langsung render ke out/002-rp20-juta-jepang.mp4
```

- Di halaman penyunting: ganti atau unggah narasi (MP3/WAV, boleh banyak), ubah urutan, geser batas bagian, atur kamera tiap bidikan, tambah musik dan efek suara sendiri, lalu Render MP4 dan Ekspor.
- Waktu adegan dipasang dari transkripsi narasi bawaan. Kalau audionya diganti, batas bagian digeser sendiri; tidak ada pencocokan makna otomatis.
- Gerak mulut mengikuti keras-lembut suara, bukan pengenalan kata.
- `npm run render:002 -- --dari 56 --sampai 78 --skala 0.5` merender sebagian saja (tanpa suara bila tidak mulai dari 0). `--pekerja` mengatur jumlah halaman yang merender bersamaan.
- Tokoh dan warga dibuat oleh `alat/buat-manusia.mjs` dari data MakeHuman berlisensi CC0: `node alat/buat-manusia.mjs <folder data MakeHuman> public/rp20juta`.
