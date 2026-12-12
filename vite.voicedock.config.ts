// Budowa narzędzia VoiceDock (ozipz-cli): jeden plik Node z logiką aplikacji, bez interfejsu.
//   npx vite build --config vite.voicedock.config.ts  →  dist-voicedock/ozipz-cli.mjs
import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: {
    ssr: "scripts/voicedock/cli.ts",
    outDir: "dist-voicedock",
    emptyOutDir: true,
    target: "node22",
    minify: false,
    rollupOptions: { output: { entryFileNames: "ozipz-cli.mjs", format: "es", inlineDynamicImports: true } },
  },
  ssr: { noExternal: true, external: ["node:sqlite"] },
});
