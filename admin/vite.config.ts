import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    // En desarrollo, la API y las fotos van al backend por el mismo origen: la cookie de sesión funciona sin CORS.
    proxy: { "/api": "http://localhost:3000", "/archivos": "http://localhost:3000" },
  },
});
