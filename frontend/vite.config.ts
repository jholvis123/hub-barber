import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const fecha = loadEnv(mode, process.cwd(), "VITE_").VITE_FECHA_PUBLICACION_LEGAL;
  const valida = fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) && !Number.isNaN(Date.parse(fecha))
    && new Date(fecha).toISOString().slice(0, 10) === fecha;
  if (fecha && !valida) throw new Error("VITE_FECHA_PUBLICACION_LEGAL debe ser una fecha válida AAAA-MM-DD.");
  return {
    plugins: [react(), tailwindcss(), {
      name: "fecha-documentos-legales",
      transformIndexHtml(html) {
        return html.replace("<!-- fecha-legal -->", valida
          ? `<p>Vigencia y actualización: <time datetime="${fecha}">${fecha}</time>.</p>`
          : "<p>Versión de revisión previa a la publicación.</p>");
      },
    }],
    build: {
      rolldownOptions: {
        input: ["index.html", "privacidad.html", "terminos.html", "eliminacion-de-datos.html", "solicitudes-privacidad.html"],
      },
    },
    server: {
      port: 5173,
      // En desarrollo, /api y /archivos (fotos) van al backend: no hace falta configurar CORS ni URLs.
      proxy: { "/api": "http://localhost:3000", "/archivos": "http://localhost:3000" },
    },
  };
});
