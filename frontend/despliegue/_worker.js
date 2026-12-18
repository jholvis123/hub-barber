/** Cloudflare Pages: reenvía /api/* y /archivos/* al backend (Railway). */
export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/") || pathname.startsWith("/archivos/")) {
      return reenviarAlBackend(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};

function errorJson(status, mensaje) {
  return new Response(JSON.stringify({ error: { mensaje } }), { status, headers: { "content-type": "application/json" } });
}

/** Acepta "https://x.up.railway.app", "x.up.railway.app" o con "/" al final: solo importa el origen. */
function origenBackend(valor) {
  const limpio = valor.trim();
  try {
    return new URL(/^https?:\/\//i.test(limpio) ? limpio : `https://${limpio}`).origin;
  } catch {
    return null;
  }
}

async function reenviarAlBackend(request, env) {
  if (!env.BACKEND_URL) return errorJson(500, "Falta configurar BACKEND_URL en Cloudflare Pages");
  const backend = origenBackend(env.BACKEND_URL);
  if (!backend) return errorJson(500, "BACKEND_URL no es una dirección válida (ej. https://backend-production.up.railway.app)");

  const origen = new URL(request.url);
  const destino = new URL(origen.pathname + origen.search, backend);

  const cabeceras = new Headers(request.headers);
  // IP real del visitante (límite de intentos de inicio de sesión y auditoría del panel).
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) cabeceras.set("x-forwarded-for", ip);
  cabeceras.set("x-forwarded-host", origen.host);
  cabeceras.set("x-forwarded-proto", "https");
  cabeceras.delete("host");

  try {
    return await fetch(destino.toString(), {
      method: request.method,
      headers: cabeceras,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });
  } catch {
    return errorJson(502, "No se pudo contactar al servidor. Intenta de nuevo en un momento.");
  }
}
