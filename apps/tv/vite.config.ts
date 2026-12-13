import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  base: "./",
  build: {
    target: "chrome94",
    lib: {
      entry: resolve(import.meta.dirname, "src/main.ts"),
      name: "Ambient",
      formats: ["iife"],
      fileName: () => "tv.js",
      cssFileName: "tv",
    },
  },
});
