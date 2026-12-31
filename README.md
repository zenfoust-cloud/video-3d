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
| 2. Pesta akhir tahun 2026 | `episode/002-akhir-tahun` | `npm run render:002` |

Hasilnya ada di `out/`, yang tidak ikut disimpan ke Git. Pratinjau: `npm run studio:001`.
Musik episode 2 disintesis dari kode: `npm run suara:002` (perlu ffmpeg). Jadwal ledakan di `jadwal.ts` dipakai bersama oleh gambar dan suara, jadi jalankan ulang bila jadwal diubah.
Klip karakter untuk pembuka dan penutup ditaruh di `public/lala` (lihat README di sana).
Jika Remotion tidak bisa mengunduh browsernya, tambahkan `-- --browser-executable=/lokasi/chrome-headless-shell`.
