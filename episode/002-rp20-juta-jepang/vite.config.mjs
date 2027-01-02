import path from "node:path";
import { fileURLToPath } from "node:url";
import { buatPelayan } from "../../alat/ekspor.mjs";

const sini = path.dirname(fileURLToPath(import.meta.url));

export default {
  root: sini,
  base: "./",
  publicDir: path.join(sini, "../../public"),
  plugins: [
    {
      name: "ekspor-mp4-lokal",
      configureServer(s) { s.middlewares.use(buatPelayan()); },
      configurePreviewServer(s) { s.middlewares.use(buatPelayan()); },
    },
  ],
  build: { chunkSizeWarningLimit: 4000 },
  server: { port: 5202 },
};
