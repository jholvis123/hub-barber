import type { MediaServicio } from "@bar/shared";
import { useEffect, useRef, useState } from "react";
import type { CambioMedia } from "../../core/consultas/servicios";
import { avisar } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";

const SEGUNDOS = 5;
const MB_FOTO = 10;
const MB_VIDEO = 80;

/** Elige la foto o el video de un servicio; en videos, el tramo de 5 s. */
export function SelectorMedia({ actual, cambio, alCambiar }: { actual: MediaServicio | null; cambio: CambioMedia; alCambiar: (c: CambioMedia) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const elegido = cambio && cambio !== "quitar" ? cambio : null;
  const muestra = cambio === "quitar" ? null : actual;

  const elegir = (archivo: File | undefined) => {
    if (!archivo) return;
    const video = archivo.type.startsWith("video/");
    if (!video && !archivo.type.startsWith("image/")) return avisar("Elige una foto o un video", "error");
    const mb = video ? MB_VIDEO : MB_FOTO;
    if (archivo.size > mb * 1024 * 1024) return avisar(`${video ? "El video" : "La foto"} pesa más de ${mb} MB`, "error");
    alCambiar({ archivo, inicio: 0 });
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">Foto o video</legend>
      <p className="-mt-1 text-xs text-tinta-suave">El cliente lo ve al elegir el servicio. Video: se usan 5 segundos, sin sonido.</p>
      {elegido ? (
        elegido.archivo.type.startsWith("video/") ? (
          <RecorteVideo key={elegido.archivo.name + elegido.archivo.size} archivo={elegido.archivo} inicio={elegido.inicio} alCambiar={(inicio) => alCambiar({ ...elegido, inicio })} />
        ) : (
          <VistaFoto archivo={elegido.archivo} />
        )
      ) : muestra ? (
        <div className="overflow-hidden rounded-lg border border-linea bg-papel">
          {muestra.tipo === "foto" ? (
            <img src={muestra.url} alt="" className="aspect-video w-full object-cover" />
          ) : (
            <video src={muestra.url} poster={muestra.portadaUrl ?? undefined} muted loop playsInline autoPlay className="aspect-video w-full object-cover" />
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => entrada.current?.click()}
          className="flex flex-col items-center gap-1 rounded-lg border-2 border-dashed border-linea px-4 py-6 text-center text-sm text-tinta-suave hover:border-acento"
        >
          <span className="font-semibold text-tinta">Subir foto o video</span>
          <span className="text-xs">Foto hasta {MB_FOTO} MB · video hasta {MB_VIDEO} MB</span>
        </button>
      )}
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
        className="hidden"
        onChange={(e) => {
          elegir(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {(elegido || muestra) && (
        <div className="flex gap-2">
          <Boton pequeno variante="secundario" onClick={() => entrada.current?.click()}>
            Cambiar
          </Boton>
          <Boton pequeno variante="fantasma" onClick={() => alCambiar(elegido && actual ? null : actual ? "quitar" : null)}>
            {elegido && actual ? "Deshacer" : "Quitar"}
          </Boton>
        </div>
      )}
    </fieldset>
  );
}

function useUrlLocal(archivo: File) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const nueva = URL.createObjectURL(archivo);
    setUrl(nueva);
    return () => URL.revokeObjectURL(nueva);
  }, [archivo]);
  return url;
}

function VistaFoto({ archivo }: { archivo: File }) {
  const url = useUrlLocal(archivo);
  return <img src={url} alt="" className="aspect-video w-full rounded-lg border border-linea object-cover" />;
}

/** Vista previa en bucle del tramo elegido. */
function RecorteVideo({ archivo, inicio, alCambiar }: { archivo: File; inicio: number; alCambiar: (inicio: number) => void }) {
  const url = useUrlLocal(archivo);
  const video = useRef<HTMLVideoElement>(null);
  const [duracion, setDuracion] = useState<number | null>(null);
  const [sinVista, setSinVista] = useState(false);
  const maximo = Math.max(0, (duracion ?? 0) - SEGUNDOS);
  const corto = duracion !== null && duracion < SEGUNDOS;

  useEffect(() => {
    const v = video.current;
    if (v && Math.abs(v.currentTime - inicio) > 0.05) v.currentTime = inicio;
  }, [inicio]);

  return (
    <div className="flex flex-col gap-2">
      <video
        ref={video}
        src={url}
        muted
        playsInline
        autoPlay
        className="aspect-video w-full rounded-lg border border-linea bg-tinta object-contain"
        onLoadedMetadata={(e) => setDuracion(e.currentTarget.duration)}
        onError={() => setSinVista(true)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.currentTime >= inicio + SEGUNDOS || v.currentTime < inicio - 0.2) v.currentTime = inicio;
        }}
        onEnded={(e) => {
          e.currentTarget.currentTime = inicio;
          void e.currentTarget.play();
        }}
      />
      {sinVista ? (
        <p className="text-xs text-tinta-suave">Este navegador no puede mostrar el video, pero se puede subir: se usarán sus primeros {SEGUNDOS} s.</p>
      ) : corto ? (
        <p className="text-xs text-peligro">El video dura {duracion!.toFixed(1)} s: necesita al menos {SEGUNDOS} s.</p>
      ) : (
        <label className="flex flex-col gap-1 text-xs text-tinta-suave">
          <span className="flex justify-between tabular-nums">
            <span>Tramo de {SEGUNDOS} s que verá el cliente</span>
            <span className="font-semibold text-tinta">
              {reloj(inicio)} – {reloj(inicio + SEGUNDOS)}
            </span>
          </span>
          <input
            type="range"
            min={0}
            max={maximo}
            step={0.1}
            value={Math.min(inicio, maximo)}
            disabled={duracion === null || maximo === 0}
            onChange={(e) => alCambiar(Number(e.target.value))}
            className="w-full accent-acento"
            aria-label="Inicio del tramo"
          />
        </label>
      )}
    </div>
  );
}

function reloj(seg: number) {
  const s = Math.round(seg * 10) / 10;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}
