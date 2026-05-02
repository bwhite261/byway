import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite is the dev/build tool. Tauri loads the dev server at port 5173
// during `tauri dev`, and bundles the `dist/` folder for production.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  // Tauri uses Chromium on Win/Linux and WebKit on macOS — target accordingly.
  build: {
    target: ["es2021", "chrome100", "safari13"],
    minify: !process.env.TAURI_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_DEBUG,
  },
});
