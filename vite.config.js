import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // the game server runs separately: npm run dev:server
  server: { port: 5190, strictPort: true, proxy: { "/api": { target: "http://localhost:8790", ws: true } } },
});
