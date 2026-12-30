import { Config } from "@remotion/cli/config";

Config.setEntryPoint("src/index.ts");
Config.setOverwriteOutput(true);
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);

// "swangle" = ANGLE di atas SwiftShader: WebGL dihitung oleh CPU, sehingga
// tetap berjalan di mesin tanpa GPU seperti runner GitHub Actions.
Config.setChromiumOpenGlRenderer("swangle");

// Render lewat CPU lebih lambat, jadi beri waktu lebih untuk tiap frame.
Config.setDelayRenderTimeoutInMilliseconds(120_000);
