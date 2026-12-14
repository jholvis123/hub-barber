import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // En desarrollo, /api y /archivos (fotos) van al backend: no hace falta configurar CORS ni URLs.
    proxy: { "/api": "http://localhost:3000", "/archivos": "http://localhost:3000" },
  },
});
