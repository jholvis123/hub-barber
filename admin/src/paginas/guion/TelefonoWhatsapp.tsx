import type { ReactNode } from "react";
import type { MensajeVista } from "../../core/api/guion-bot";

/** Cómo se ve el mensaje en WhatsApp: burbuja, foto, botones y lista, con los límites de Meta. */
export function TelefonoWhatsapp({ cliente, mensaje, nombre = "Barbería", vacio }: {
  cliente?: string | null;
  mensaje: MensajeVista | null;
  nombre?: string;
  vacio?: string;
}) {
  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[2rem] border-[6px] border-neutral-900 bg-neutral-900 shadow-xl" aria-label="Vista previa en WhatsApp">
      <div className="flex items-center gap-2 bg-[#075e54] px-3 py-2.5 text-white">
        <span className="grid size-8 place-items-center rounded-full bg-white/20 text-sm font-bold">{nombre.slice(0, 1)}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{nombre}</p>
          <p className="text-[11px] opacity-80">en línea</p>
        </div>
      </div>
      <div className="flex min-h-[420px] flex-col gap-2 bg-[#efe7de] p-3 text-[13px] leading-snug text-neutral-900">
        {cliente && (
          <div className="ml-auto max-w-[85%] rounded-lg rounded-tr-none bg-[#d9fdd3] px-2.5 py-1.5 shadow-sm">
            <p className="whitespace-pre-wrap break-words">{cliente}</p>
            <p className="mt-0.5 text-right text-[10px] text-neutral-500">15:02 ✓✓</p>
          </div>
        )}
        {mensaje ? <Burbuja m={mensaje} /> : (
          <p className="mx-auto mt-6 rounded-md bg-white/70 px-3 py-1.5 text-center text-xs text-neutral-600">{vacio ?? "El bot no responde (se queda en silencio)."}</p>
        )}
      </div>
    </div>
  );
}

function Formato({ texto }: { texto: string }) {
  // *negrita* y _cursiva_ como en WhatsApp.
  const partes = texto.split(/(\*[^*\n]+\*|_[^_\n]+_)/g);
  return <>{partes.map((p, i) => p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <strong key={i}>{p.slice(1, -1)}</strong>
    : p.startsWith("_") && p.endsWith("_") && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : <span key={i}>{p}</span>)}</>;
}

function Burbuja({ m }: { m: MensajeVista }) {
  if (m.tipo === "plantilla") return <Globo><p className="italic text-neutral-500">Plantilla «{m.nombre}»</p></Globo>;
  const cuerpo = m.tipo === "texto" ? m.texto : m.cuerpo;
  const pie = m.tipo === "texto" ? undefined : m.pie;
  const imagen = m.tipo === "botones" || m.tipo === "enlace" ? m.imagenUrl : undefined;
  return (
    <div className="max-w-[88%]">
      <Globo>
        {imagen && <img src={imagen} alt="" className="-mx-1 -mt-0.5 mb-1.5 aspect-[1.91/1] w-[calc(100%+0.5rem)] rounded-md object-cover" />}
        <p className="whitespace-pre-wrap break-words"><Formato texto={cuerpo} /></p>
        {pie && <p className="mt-1 text-[11px] text-neutral-500">{pie}</p>}
        <p className="mt-0.5 text-right text-[10px] text-neutral-500">15:02</p>
      </Globo>
      {m.tipo === "botones" && m.botones.map((b) => (
        <Accion key={b.id} texto={b.titulo} largo={[...b.titulo].length > 20} />
      ))}
      {m.tipo === "enlace" && <Accion texto={`↗ ${m.textoBoton}`} largo={[...m.textoBoton].length > 20} />}
      {m.tipo === "lista" && (
        <>
          <Accion texto={`☰ ${m.textoBoton}`} />
          <div className="mt-1 rounded-lg bg-white p-2 shadow-sm">
            {m.secciones.map((s) => (
              <div key={s.titulo} className="mb-1">
                <p className="text-[11px] font-semibold uppercase text-[#008069]">{s.titulo}</p>
                {s.filas.map((f) => (
                  <div key={f.id} className="border-b border-neutral-100 py-1 last:border-0">
                    <p className={[...f.titulo].length > 24 ? "text-red-600" : ""}>{f.titulo}</p>
                    {f.descripcion && <p className="text-[11px] text-neutral-500">{f.descripcion}</p>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Globo({ children }: { children: ReactNode }) {
  return <div className="rounded-lg rounded-tl-none bg-white px-2.5 py-1.5 shadow-sm">{children}</div>;
}

function Accion({ texto, largo }: { texto: string; largo?: boolean }) {
  return (
    <div className={`mt-0.5 rounded-lg bg-white py-2 text-center text-[13px] font-medium shadow-sm ${largo ? "text-red-600" : "text-[#008069]"}`}
      title={largo ? "Pasa de 20 letras: WhatsApp lo corta" : undefined}>
      {texto}
    </div>
  );
}
