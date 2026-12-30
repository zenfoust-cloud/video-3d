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
