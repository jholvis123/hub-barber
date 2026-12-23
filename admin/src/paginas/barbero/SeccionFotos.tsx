import type { BarberoAdmin, TipoFotoBarbero } from "@bar/shared";
import { useRef } from "react";
import { useFotoBarbero } from "../../core/consultas/barberos";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const MB_MAX = 10;

const ESPACIOS: { tipo: TipoFotoBarbero; titulo: string; ayuda: string; proporcion: string; encuadre: string }[] = [
  { tipo: "retrato", titulo: "Retrato", ayuda: "Cara y hombros. Se usa en la mayoría de temas.", proporcion: "aspect-square", encuadre: "object-cover object-top" },
  { tipo: "cuerpo", titulo: "Cuerpo entero", ayuda: "De pie, idealmente con fondo limpio. La usan los temas Nocturno y Salón.", proporcion: "aspect-[2/3]", encuadre: "object-contain object-bottom" },
];

export function SeccionFotos({ barberiaId, barbero }: { barberiaId: string; barbero: BarberoAdmin }) {
  return (
    <Tarjeta titulo="Fotos" descripcion={`JPG, PNG o WebP de hasta ${MB_MAX} MB. Se optimizan solas al subirlas.`}>
      <div className="grid gap-5 sm:grid-cols-2">
        {ESPACIOS.map((e) => (
          <EspacioFoto key={e.tipo} barberiaId={barberiaId} barbero={barbero} {...e} url={e.tipo === "retrato" ? barbero.fotoUrl : barbero.fotoCuerpoUrl} />
        ))}
      </div>
    </Tarjeta>
  );
}

function EspacioFoto({
  barberiaId,
  barbero,
  tipo,
  titulo,
  ayuda,
  proporcion,
  encuadre,
  url,
}: (typeof ESPACIOS)[number] & { barberiaId: string; barbero: BarberoAdmin; url: string | null }) {
  const { subir, quitar } = useFotoBarbero(barberiaId, barbero.id);
  const entrada = useRef<HTMLInputElement>(null);
  const ocupado = (subir.isPending && subir.variables?.tipo === tipo) || (quitar.isPending && quitar.variables === tipo);

  const elegir = (archivo: File | undefined) => {
    if (!archivo) return;
    if (!archivo.type.startsWith("image/")) return avisar("Elige una imagen (JPG, PNG o WebP)", "error");
    if (archivo.size > MB_MAX * 1024 * 1024) return avisar(`La imagen pesa más de ${MB_MAX} MB`, "error");
    subir.mutate({ tipo, archivo }, { onSuccess: () => avisar(`${titulo} actualizado`), onError: avisarError });
  };

  return (
    <div className="flex gap-4">
      <div className={`relative w-32 shrink-0 self-start overflow-hidden rounded-lg border border-linea bg-gradient-to-b from-papel to-linea ${proporcion}`}>
        {url ? (
          <img src={url} alt={`${titulo} de ${barbero.nombre}`} className={`absolute inset-0 size-full ${encuadre}`} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-xs text-tinta-tenue">Sin foto</span>
        )}
        {ocupado && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70">
            <span className="size-5 animate-spin rounded-full border-2 border-acento border-r-transparent" />
          </span>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">{titulo}</p>
        <p className="text-xs text-tinta-tenue">{ayuda}</p>
        <input
          ref={entrada}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            elegir(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="mt-auto flex gap-2">
          <Boton pequeno variante="secundario" onClick={() => entrada.current?.click()} disabled={ocupado}>
            {url ? "Cambiar" : "Subir"}
          </Boton>
          {url && (
            <Boton pequeno variante="fantasma" onClick={() => quitar.mutate(tipo, { onSuccess: () => avisar(`${titulo} quitado`), onError: avisarError })} disabled={ocupado}>
              Quitar
            </Boton>
          )}
        </div>
      </div>
    </div>
  );
}
