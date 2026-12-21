import type { SeguimientoPrivacidad } from "@bar/shared";

const estados: Record<SeguimientoPrivacidad["estado"], string> = {
  pendiente: "Pendiente", en_revision: "En revisión", verificada: "Verificada", resuelta: "Resuelta", rechazada: "Rechazada",
};

function formulario<T>(id: string, mostrar: (datos: T, form: HTMLFormElement) => string) {
  const form = document.querySelector<HTMLFormElement>(`#${id}`);
  const resultado = document.querySelector<HTMLParagraphElement>(`#resultado-${id}`);
  const boton = form?.querySelector<HTMLButtonElement>("button[type=submit]");
  if (!form || !resultado || !boton) return;
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    boton.disabled = true;
    if (id === "buzon") document.querySelector("#respuestas")?.replaceChildren();
    try {
      const respuesta = await fetch(form.action, {
        method: "POST", credentials: "omit", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.error?.mensaje ?? "No se pudo procesar la solicitud.");
      resultado.textContent = mostrar(datos as T, form);
    } catch (error) {
      resultado.textContent = error instanceof Error && !/fetch|JSON/i.test(error.message)
        ? error.message : "No se pudo conectar con BarberHub. Vuelve a intentar.";
    } finally {
      boton.disabled = false;
      resultado.focus();
    }
  });
}

formulario<{ codigo: string }>("alta", ({ codigo }, form) => {
  form.reset();
  return `Solicitud registrada. Guarda este código en un lugar privado: ${codigo}`;
});

formulario<SeguimientoPrivacidad>("buzon", (datos, form) => {
  const campo = form.querySelector<HTMLTextAreaElement>("#mensaje");
  if (campo) campo.value = "";
  const respuestas = datos.mensajes.map(({ texto, fecha }) => {
    const item = document.createElement("li");
    item.textContent = `${new Date(fecha).toLocaleString("es")}: ${texto}`;
    return item;
  });
  document.querySelector("#respuestas")?.replaceChildren(...respuestas);
  return `Estado: ${estados[datos.estado]}. ${respuestas.length ? "Respuestas del equipo a continuación." : "Todavía no hay respuestas del equipo."}`;
});

const entrada = document.querySelector<HTMLInputElement>("#barberia");
const opciones = document.querySelector("#opciones-barberia");
let ultimaBusqueda: AbortController | undefined;
let espera: number | undefined;
entrada?.addEventListener("input", () => {
  clearTimeout(espera);
  ultimaBusqueda?.abort();
  opciones?.replaceChildren();
  const termino = entrada.value.trim();
  if (termino.length < 2) return;
  espera = window.setTimeout(async () => {
    const control = new AbortController();
    ultimaBusqueda = control;
    try {
      const r = await fetch(`/api/privacidad/barberias?q=${encodeURIComponent(termino)}`, { signal: control.signal, credentials: "omit" });
      if (!r.ok) return;
      const barberias: { nombre: string; slug: string }[] = await r.json();
      if (control.signal.aborted) return;
      opciones?.replaceChildren(...barberias.map(({ slug, nombre }) => new Option(nombre, slug)));
    } catch { /* El identificador de la barbería también se puede escribir. */ }
  }, 350);
});
